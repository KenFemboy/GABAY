"""Build the synthetic QA / UAT database (Stage 15). Never touches the main database.

    python -m app.scripts.seed_qa --reset              # drop + recreate gabay_qa, then seed
    python -m app.scripts.seed_qa --reset --learners 20

Target: QA_DATABASE_URL if set, otherwise DATABASE_URL with the database name ``gabay_qa``.
Documents go to Backend/storage_qa (local storage). Everything is created through the real
API (in-process), so validation, workflows and audit logging are exactly as in normal use.

All people and records are fictional. Statuses are computed "as of today", so re-run with
--reset shortly before a UAT session.
"""

from __future__ import annotations

import argparse
import os
import random
import shutil
import sys
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import get_db
from app.main import app
from app.models.goal import Goal
from app.models.user import Role, User, UserStatus
from app.scripts import _db_admin
from app.scripts.make_ocr_samples import FORMAL_REPORT_PAGES, REPORT_PAGES, text_layer_pdf
from app.scripts.seed_goal_bank import seed as seed_goal_bank
from app.services.embedding_service import Embedder, get_embedder
from app.services.storage_service import LocalDiskStorage, StorageBackend, get_storage
from app.workers.ocr_worker import process_one

PASSWORD = "qa-only-password-2026"  # noqa: S105 - fixed, printed, synthetic QA accounts only
BACKEND_DIR = Path(__file__).resolve().parents[2]

STAFF = [
    ("QA Administrator", "qa.admin@example.test", Role.SYSTEM_ADMIN),
    ("QA Coordinator Reyes", "qa.coordinator@example.test", Role.SNED_COORDINATOR),
    ("QA Teacher Santos", "qa.teacher1@example.test", Role.TEACHER),
    ("QA Teacher Bautista", "qa.teacher2@example.test", Role.TEACHER),
    ("QA School Head Garcia", "qa.head@example.test", Role.SCHOOL_HEAD),
    # A second Coordinator, to activate the goals the first one writes (second-person review).
    ("QA Coordinator Lim", "qa.coordinator2@example.test", Role.SNED_COORDINATOR),
]
FIRST = ["Andres", "Bea", "Carlo", "Dina", "Elias", "Fe", "Gabriel", "Hanna", "Ivan", "Joy", "Kiko", "Lea",
         "Miguel", "Nina", "Oscar", "Pia", "Quino", "Rina", "Sergio", "Tess"]
LAST = ["Abad", "Bernal", "Castro", "Dizon", "Estrada", "Flores", "Gomez", "Hernandez", "Ilagan", "Jimenez"]
GRADES = ["K", "1", "2", "3", "4", "5", "6", "7"]
SECTIONS = ["Rosal", "Sampaguita", "Ilang-Ilang", "Narra"]

# One profile per learner, cycled. "final_*" = finalized IEP whose first goal shows that status.
PROFILES = [
    "final_on_track", "final_below_aim", "final_met", "final_no_recent_data", "final_no_data",
    "final_eval_draft", "final_eval_final", "draft_iep", "matched", "approved",
    "uploaded", "new", "final_on_track", "final_below_aim", "inactive",
    "final_met", "transferred", "final_eval_final", "draft_iep", "new",
]
STATUS_ROTATION = ["on_track", "below_aim", "met", "no_recent_data", "no_data"]
BASELINE, TARGET = 30.0, 80.0

ILAW_ACTIVITIES = [
    ("Subtraction with counters", "Practised two-digit subtraction using counters and a number line."),
    ("Pencil grip and tracing", "Traced letters and shapes with a tripod grip using a pencil grip aid."),
    ("Phonics with decodable text", "Read a decodable text and practised blending CVC words aloud."),
    ("Turn-taking game", "Played a board game in a small group, practising waiting and taking turns."),
    ("Visual schedule check-in", "Used the picture schedule to move between activities with fewer prompts."),
]


class SeedError(RuntimeError):
    pass


def school_year_for(day: date) -> str:
    return f"{day.year}-{day.year + 1}" if day.month >= 6 else f"{day.year - 1}-{day.year}"


class _NoOcr:
    """The seed only uploads text-layer PDFs, which never need OCR."""

    def recognize(self, image):  # pragma: no cover - must not be called
        raise RuntimeError("OCR is not used by the QA seed")


@dataclass
class Api:
    client: TestClient
    tokens: dict[str, dict[str, str]] = field(default_factory=dict)

    def login(self, who: str, email: str) -> None:
        r = self.client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
        if r.status_code != 200:
            raise SeedError(f"login {email}: {r.status_code} {r.text[:200]}")
        self.tokens[who] = {"Authorization": f"Bearer {r.json()['access_token']}"}

    def __call__(self, who: str, method: str, path: str, ok=(200, 201, 202, 204), **kwargs):
        r = self.client.request(method, path, headers=self.tokens[who], **kwargs)
        if r.status_code not in ok:
            raise SeedError(f"{method} {path} as {who}: {r.status_code} {r.text[:400]}")
        return r.json() if r.content and r.headers.get("content-type", "").startswith("application/json") else None


def _aim(day: date, start: date, end: date) -> float:
    fraction = min(max((day - start).days / max((end - start).days, 1), 0), 1)
    return BASELINE + (TARGET - BASELINE) * fraction


def progress_points(kind: str, start: date, end: date, today: date) -> list[tuple[date, float]]:
    """Probe values that make the goal-status rules (progress_analysis) land on ``kind``."""
    def at(days_ago: int, offset: float) -> tuple[date, float]:
        day = today - timedelta(days=days_ago)
        return day, round(min(max(_aim(day, start, end) + offset, 0), TARGET - 1), 1)

    if kind == "no_data":
        return []
    if kind == "no_recent_data" and (today - timedelta(days=75)) >= start:
        return [at(75, 2), at(60, 3), at(45, 4)]
    if kind == "met":
        return [at(20, 5), at(10, 8), (today - timedelta(days=3), TARGET + 5)]
    if kind == "below_aim":
        return [at(21, -15), at(14, -14), at(7, -13)]
    # on_track (also the fallback when the school year is too young for "no recent data")
    return [at(21, 6), at(14, 8), at(7, 9)]


def populate(db: Session, storage: StorageBackend, embedder: Embedder, *, learners: int = 40,
             today: date | None = None, log=print) -> dict:
    """Fill an EMPTY, migrated database with the QA dataset. Returns a summary."""
    today = today or date.today()
    year = school_year_for(today)
    sy_start = date(int(year[:4]), 6, 1)
    sy_end = date(int(year[:4]) + 1, 5, 31)
    rng = random.Random(15)
    if db.scalar(select(func.count()).select_from(User)):
        raise SeedError("The target database already has users. Use --reset to start from an empty database.")

    db.add(User(name=STAFF[0][0], email=STAFF[0][1], password_hash=hash_password(PASSWORD),
                role=STAFF[0][2].value, status=UserStatus.ACTIVE.value, token_version=0))
    db.commit()

    session_factory = sessionmaker(bind=db.get_bind(), autoflush=False)
    overrides = {get_db: lambda: db, get_storage: lambda: storage, get_embedder: lambda: embedder}
    saved = dict(app.dependency_overrides)
    app.dependency_overrides.update(overrides)
    summary: Counter = Counter()
    try:
        with TestClient(app) as client:
            api = Api(client)
            api.login("admin", STAFF[0][1])
            ids: dict[str, int] = {}
            for name, email, role in STAFF[1:]:
                user = api("admin", "POST", "/api/users", json={"name": name, "email": email, "role": role.value,
                                                                "password": PASSWORD})
                ids[email] = user["id"]
            api.login("coord", STAFF[1][1])
            api.login("teacher1", STAFF[2][1])
            api.login("teacher2", STAFF[3][1])
            api.login("head", STAFF[4][1])
            teachers = [ids[STAFF[2][1]], ids[STAFF[3][1]]]

            # Goal bank: starter seed, activated and indexed.
            seed_goal_bank(db)
            for goal_id in db.scalars(select(Goal.id).order_by(Goal.id)).all():
                api("coord", "POST", f"/api/goals/{goal_id}/activate")
            api("coord", "POST", "/api/goals/reindex")
            log(f"goal bank: {summary.setdefault('goals', db.scalar(select(func.count()).select_from(Goal)))} goals")

            for i in range(learners):
                profile = PROFILES[i % len(PROFILES)]
                _learner(api, i, profile, year, sy_start, sy_end, today, rng, teachers, session_factory, storage, summary)
                summary[f"profile:{profile}"] += 1
                log(f"  learner {i + 1}/{learners}: {profile}")

            # A few reads by the School Head, so the audit log shows sensitive views too.
            first_ids = [x["id"] for x in api("head", "GET", "/api/learners?limit=3")["items"]]
            for lid in first_ids:
                api("head", "GET", f"/api/learners/{lid}/summary")
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(saved)
    summary["learners"] = learners
    summary["school_year"] = year
    return dict(summary)


def _learner(api: Api, i: int, profile: str, year: str, sy_start: date, sy_end: date, today: date,
             rng: random.Random, teachers: list[int], session_factory, storage, summary: Counter) -> None:
    grade = GRADES[i % len(GRADES)]
    age = 5 + (0 if grade == "K" else int(grade))
    first, last = FIRST[i % len(FIRST)], LAST[(i * 3) % len(LAST)]
    learner = api("coord", "POST", "/api/learners", json={
        "learner_code": f"QA-{i + 1:04d}", "first_name": first, "last_name": last,
        "birth_date": date(today.year - age - 1, 1 + (i % 12), 1 + (i % 27)).isoformat(),
        "sex": "female" if i % 2 else "male", "grade_level": grade, "section": SECTIONS[i % len(SECTIONS)],
        "school_year": year,
    })
    lid = learner["id"]
    teacher_key = None
    if i % 10 != 9:  # every tenth learner has no assigned teacher
        idx = i % 2
        api("coord", "POST", f"/api/learners/{lid}/assignments", json={"user_id": teachers[idx]})
        teacher_key = f"teacher{idx + 1}"

    if profile in ("inactive", "transferred"):
        api("coord", "PATCH", f"/api/learners/{lid}", json={"status": profile})
        return
    if profile == "new":
        return

    # Assessment with a text-layer report (formal for even learners) and OCR via the worker.
    formal = i % 2 == 0
    pages = [[line.replace("Sample Learner A", f"{first} {last}").replace("Sample Learner B", f"{first} {last}")
              for line in page] for page in (FORMAL_REPORT_PAGES if formal else REPORT_PAGES)]
    aid = api("coord", "POST", "/api/assessments", json={
        "learner_id": lid, "assessment_type": "formal" if formal else "informal",
        "assessment_date": max(sy_start, today - timedelta(days=100 - i)).isoformat(),
        "assessor": "Licensed Psychologist (sample)" if formal else "Section Adviser (sample)"})["id"]
    api("coord", "POST", f"/api/assessments/{aid}/document",
        files={"file": (f"report-QA-{i + 1:04d}.pdf", text_layer_pdf(pages), "application/pdf")})
    api("coord", "POST", f"/api/assessments/{aid}/process")
    process_one(session_factory, storage, _NoOcr())
    summary["assessments"] += 1
    if profile == "uploaded":
        return

    api("coord", "PATCH", f"/api/assessments/{aid}/status", json={"status": "finalized"})
    # Reading the report normally creates the findings draft already (AUTO_EXTRACT_AFTER_READING).
    versions = api("coord", "GET", f"/api/assessments/{aid}/extractions")["items"]
    version = next((v for v in versions if v["status"] == "draft"), None)
    if version is None:
        version = api("coord", "POST", f"/api/assessments/{aid}/extractions")
    api("coord", "POST", f"/api/extractions/{version['id']}/approve")
    if profile == "approved":
        return

    run = api("coord", "POST", f"/api/learners/{lid}/matching-runs", json={"min_score": 0})
    accepted = 0
    for n, need in enumerate(run["needs"][:3]):
        if need["suggestions"]:
            rec = need["suggestions"][(i + n) % len(need["suggestions"])]
            api("coord", "POST", f"/api/recommendations/{rec['id']}/accept", json={})
            accepted += 1
    summary["accepted_goals"] += accepted
    if profile == "matched" or not accepted:
        return

    iep = api("coord", "POST", f"/api/learners/{lid}/ieps")["iep"]
    api("coord", "PATCH", f"/api/ieps/{iep['id']}", json={
        "start_date": sy_start.isoformat(), "end_date": sy_end.isoformat(),
        "annual_review_date": (sy_end - timedelta(days=14)).isoformat(),
        "accommodations": "Extra time on written tasks; visual schedule; seat near the teacher.",
        "services": "SNED resource room support three times a week.",
        "team_members": [{"name": STAFF[1][0], "role": "SNED Coordinator"},
                         {"name": STAFF[2 + i % 2][0], "role": "Adviser"}],
    })
    iep = api("coord", "GET", f"/api/ieps/{iep['id']}")
    for goal in iep["goals"]:
        api("coord", "PATCH", f"/api/ieps/{iep['id']}/goals/{goal['id']}", json={
            "measurement_method": "percent_accuracy", "target_unit": "percent",
            "baseline": f"About {int(BASELINE)}% accuracy at the start of the school year.",
            "baseline_value": BASELINE, "target_value": TARGET, "criterion": "across 3 consecutive sessions",
            "responsible_staff": STAFF[2 + i % 2][0], "start_date": sy_start.isoformat(),
            "target_date": sy_end.isoformat()})
    iep = api("coord", "GET", f"/api/ieps/{iep['id']}")
    if iep["validation"]:
        raise SeedError(f"IEP for QA-{i + 1:04d} does not validate: {iep['validation']}")
    summary["ieps"] += 1
    if profile == "draft_iep":
        return
    api("coord", "POST", f"/api/ieps/{iep['id']}/finalize")
    summary["finalized_ieps"] += 1

    # Daily activities, entered by the assigned teacher (or the Coordinator).
    writer = teacher_key or "coord"
    for n in range(3):
        day = max(sy_start, today - timedelta(days=6 + 9 * n + rng.randint(0, 3)))
        title, description = ILAW_ACTIVITIES[(i + n) % len(ILAW_ACTIVITIES)]
        entry = api(writer, "POST", f"/api/learners/{lid}/ilaw", json={
            "activity_date": day.isoformat(), "title": title, "description": description,
            "learner_response": "Completed with some prompting.", "duration_minutes": 30})
        summary["ilaw_entries"] += 1
        if entry["alignments"] and n < 2:
            api(writer, "POST", f"/api/ilaw-links/{entry['alignments'][0]['id']}/confirm")

    # Progress series: the first goal follows the profile, the others rotate through the statuses.
    want = profile.removeprefix("final_") if profile.removeprefix("final_") in STATUS_ROTATION else "on_track"
    for n, goal in enumerate(iep["goals"]):
        kind = want if n == 0 else STATUS_ROTATION[(i + n) % len(STATUS_ROTATION)]
        for day, value in progress_points(kind, sy_start, sy_end, today):
            api(writer, "POST", f"/api/learners/{lid}/progress", json={
                "evidence_type": "probe", "iep_goal_id": goal["id"], "value": value,
                "unit": "percent", "recorded_on": day.isoformat()})
            summary["progress_records"] += 1
    api(writer, "POST", f"/api/learners/{lid}/progress", json={
        "evidence_type": "observation", "recorded_on": (today - timedelta(days=5)).isoformat(),
        "note": "Worked well with a partner during group work."})

    if profile in ("final_eval_draft", "final_eval_final"):
        evaluation = api("coord", "POST", f"/api/learners/{lid}/evaluations/manual")
        content = evaluation["content"]
        for goal in content.get("goals", []):
            # Replace the "[Describe ...]" placeholder the way staff would.
            goal["narrative"] = (goal.get("narrative") or "").replace(
                "[Describe the learner's progress here.]",
                "Worked on this goal through the year with steady practice and growing independence.")
            goal["rating"] = goal.get("rating") or "progressing"
        content["summary"] = content.get("summary") or "A year of steady effort across the IEP goals."
        api("coord", "PATCH", f"/api/evaluations/{evaluation['id']}", json=content)
        summary["evaluations"] += 1
        if profile == "final_eval_final":
            api("coord", "POST", f"/api/evaluations/{evaluation['id']}/finalize")
            summary["finalized_evaluations"] += 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reset", action="store_true", help="drop and recreate the QA database first")
    parser.add_argument("--learners", type=int, default=40)
    parser.add_argument("--database", default="gabay_qa", help="database name (ignored if QA_DATABASE_URL is set)")
    parser.add_argument("--storage-dir", default=str(BACKEND_DIR / "storage_qa"))
    args = parser.parse_args(argv)

    from sqlalchemy.engine import make_url

    target = make_url(os.environ["QA_DATABASE_URL"]) if os.environ.get("QA_DATABASE_URL") else _db_admin.derive_url(args.database)
    try:
        _db_admin.ensure_safe(target)
    except _db_admin.UnsafeTarget as exc:
        print(exc, file=sys.stderr)
        return 1
    print(f"QA database: {_db_admin.safe_display(target)}")
    storage_dir = Path(args.storage_dir)
    if args.reset:
        _db_admin.reset_database(target)
        shutil.rmtree(storage_dir, ignore_errors=True)
    elif not _db_admin.exists(target):
        _db_admin.create_database(target)
    _db_admin.migrate(target)

    engine = create_engine(target)
    storage = LocalDiskStorage(storage_dir, get_settings().public_api_url)
    try:
        with Session(engine) as db:
            summary = populate(db, storage, get_embedder(), learners=args.learners)
    except SeedError as exc:
        print(f"Seeding failed: {exc}", file=sys.stderr)
        return 1
    finally:
        engine.dispose()

    print("\nSeeded:", ", ".join(f"{k}={v}" for k, v in sorted(summary.items())))
    print(f"\nAccounts (password for all: {PASSWORD}):")
    for name, email, role in STAFF:
        print(f"  {role.value:17} {email:32} {name}")
    print("\nRun the API against it (PowerShell, from Backend):")
    print(f'  $env:DATABASE_URL="{_db_admin.safe_display(target)}"  # put the real password in place of ***')
    print('  $env:STORAGE_BACKEND="local"; $env:STORAGE_LOCAL_DIR="storage_qa"')
    print("  python -m uvicorn app.main:app --reload")
    return 0


if __name__ == "__main__":
    sys.exit(main())
