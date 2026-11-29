"""Year-end evaluation checks (offline), plus an optional live run against the configured model.

Offline (no API key needed), on the synthetic QA dataset built in an in-memory database:
- de-identification: names, codes, birth dates, staff names, emails and phone numbers are
  planted in observation notes; the evidence package sent to the model must contain none;
- validator: a correct draft per learner must pass, and drafts with injected faults
  (invented evidence, missing goal, contradicting rating, identifiers, ...) must be rejected.

Live (--live, needs EVALUATION_AI_ENABLED + key + model, costs money): generates a draft
per learner and reports how many pass validation, with or without the retry.
"""

from __future__ import annotations

import copy
import hashlib
import re
import tempfile
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401 - register every table
from app.core.config import get_settings
from app.db.base import Base
from app.db.vector import EMBEDDING_DIMS
from app.models.iep import Iep
from app.models.learner import Learner
from app.models.progress import ProgressRecord
from app.models.user import User
from app.scripts import seed_qa
from app.scripts.accuracy.metrics import Check, Section, pct
from app.services import embedding_service
from app.services.evaluation_ai import (
    AiInvalidResponse,
    AiUnavailable,
    EvaluationDraft,
    OpenAIEvaluationModel,
    generate,
    validate_draft,
)
from app.services.evaluation_evidence import PHONE, EvidencePackage, build_package, canonical, find_leaks
from app.services.storage_service import LocalDiskStorage

RATING = {"met": "met", "on_track": "progressing", "below_aim": "limited_progress",
          "no_recent_data": "limited_progress"}
PLANTED_PHONE = "0917 555 1234"


class HashEmbedder:
    """Deterministic bag-of-words embedder: matching quality is irrelevant for these checks."""

    model = "hash-bow-384"

    def embed(self, texts):
        out = np.zeros((len(texts), EMBEDDING_DIMS), dtype=np.float32)
        for i, text in enumerate(texts):
            for word in re.findall(r"[a-z]+", text.lower()):
                if len(word) > 3:
                    out[i, int(hashlib.sha256(word.encode()).hexdigest(), 16) % EMBEDDING_DIMS] += 1
        return embedding_service._normalize(out)


@dataclass
class Case:
    learner: Learner
    evidence: EvidencePackage


@dataclass
class Results:
    packages: int = 0
    planted: int = 0
    leaky_packages: list[str] = field(default_factory=list)
    good_rejected: list[str] = field(default_factory=list)
    faults: Counter = field(default_factory=Counter)  # name -> total
    caught: Counter = field(default_factory=Counter)  # name -> rejected
    live: dict | None = None


def good_draft(package: dict) -> EvaluationDraft:
    goals = [{"goal_id": g["id"], "rating": RATING.get(g["computed_status"], "insufficient_evidence"),
              "narrative": "[LEARNER] worked on this goal across the year, with practice in class and in the resource room.",
              "evidence_ids": [g["id"]] + [p["id"] for p in package["progress"] if p["goal"] == g["id"]][:2]}
             for g in package["goals"]]
    any_id = package["goals"][0]["id"]
    strength_ids = [f["id"] for f in package["findings"] if f["category"] == "strength"][:1] or [any_id]
    return EvaluationDraft.model_validate({
        "summary": "[LEARNER] made progress this year on the IEP goals, with more practice needed in some areas.",
        "summary_evidence_ids": [any_id], "goals": goals,
        "strengths": [{"text": "[LEARNER] responds well to visual supports.", "evidence_ids": strength_ids}],
        "recommendations": [{"text": "Continue short daily practice sessions.", "evidence_ids": [any_id]}],
    })


def faults(case: Case) -> dict[str, Callable[[dict], None]]:
    """Mutations of a correct draft (as a dict) that the validator must reject."""
    learner, ev = case.learner, case.evidence
    status = ev.package["goals"][0]["computed_status"]
    wrong = "limited_progress" if status == "met" else "met"
    staff = ev.staff_terms[0] if ev.staff_terms else None

    def goal0(d):
        return d["goals"][0]

    out: dict[str, Callable[[dict], None]] = {
        "invented evidence ID": lambda d: goal0(d)["evidence_ids"].append("E9999"),
        "missing goal entry": lambda d: d["goals"].pop(),
        "duplicated goal entry": lambda d: d["goals"].append(copy.deepcopy(goal0(d))),
        "rating contradicts computed status": lambda d: goal0(d).update(rating=wrong),
        "learner's name in text": lambda d: d.update(summary=d["summary"] + f" {learner.first_name} tried hard."),
        "learner code in text": lambda d: goal0(d).update(narrative=goal0(d)["narrative"] + f" ({learner.learner_code})"),
        "birth date in text": lambda d: goal0(d).update(narrative=goal0(d)["narrative"] + f" Born {learner.birth_date}."),
        "email in text": lambda d: d["recommendations"][0].update(text="Contact the family at parent@example.com."),
        "phone number in text": lambda d: d["recommendations"][0].update(text=f"Call the family at {PLANTED_PHONE}."),
        "unknown placeholder": lambda d: d.update(summary=d["summary"] + " [TEACHER] agrees."),
        "empty summary": lambda d: d.update(summary=""),
        "section without evidence": lambda d: d["strengths"][0].update(evidence_ids=[]),
        "narrative far too long": lambda d: goal0(d).update(narrative="word " * 1000),
    }
    if staff:
        out["staff name in text"] = lambda d: d.update(summary=d["summary"] + f" Reported by {staff}.")
    return out


def _plant_identifiers(db: Session, today: date) -> int:
    coordinator = db.scalar(select(User).where(User.email == seed_qa.STAFF[1][1]))
    planted = 0
    for iep in db.scalars(select(Iep).where(Iep.status == "finalized")):
        learner = db.get(Learner, iep.learner_id)
        teacher = (iep.team_members or [{}])[-1].get("name", "")
        db.add(ProgressRecord(
            learner_id=learner.id, iep_id=iep.id, evidence_type="observation",
            recorded_on=today - timedelta(days=2), created_by=coordinator.id,
            note=(f"{learner.first_name} {learner.last_name} ({learner.learner_code}, born {learner.birth_date}) "
                  f"talked with {teacher} today. Parent asked to call {PLANTED_PHONE} or email "
                  f"family{learner.id}@example.com."),
        ))
        planted += 1
    db.commit()
    return planted


def build_cases(db: Session) -> list[Case]:
    cases = []
    learner_ids = db.scalars(select(Iep.learner_id).where(Iep.status == "finalized").distinct()).all()
    for lid in sorted(learner_ids):
        learner = db.get(Learner, lid)
        cases.append(Case(learner, build_package(db, learner)))
    return cases


def measure(learners: int = 20, live: bool = False, log=print) -> Results:
    today = date.today()
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    results = Results()
    with tempfile.TemporaryDirectory() as tmp, Session(engine) as db:
        storage = LocalDiskStorage(tmp, "http://localhost")
        seed_qa.populate(db, storage, HashEmbedder(), learners=learners, today=today, log=lambda *_: None)
        results.planted = _plant_identifiers(db, today)
        cases = build_cases(db)
        results.packages = len(cases)
        for case in cases:
            learner, ev = case.learner, case.evidence
            sent = canonical(ev.package)
            leaks = find_leaks(sent, learner, ev.staff_terms)
            if PHONE.search(sent):
                leaks.append("phone number")
            if leaks:
                results.leaky_packages.append(f"{learner.learner_code}: {', '.join(sorted(set(leaks)))}")
            good = good_draft(ev.package)
            errors, _ = validate_draft(good, ev, learner)
            if errors:
                results.good_rejected.append(f"{learner.learner_code}: {errors[0]}")
            for name, mutate in faults(case).items():
                data = good.model_dump()
                mutate(data)
                results.faults[name] += 1
                try:
                    draft = EvaluationDraft.model_validate(data)
                except ValueError:
                    results.caught[name] += 1  # rejected by the response schema itself
                    continue
                errors, _ = validate_draft(draft, ev, learner)
                results.caught[name] += bool(errors)
        if live:
            results.live = _live(cases, log)
    engine.dispose()
    return results


def _live(cases: list[Case], log) -> dict:
    settings = get_settings()
    if not (settings.evaluation_ai_enabled and settings.evaluation_ai_configured):
        return {"skipped": "EVALUATION_AI_ENABLED, OPENAI_API_KEY and OPENAI_MODEL must all be set."}
    model = _CountingModel(OpenAIEvaluationModel())
    stats = Counter()
    for case in cases:
        model.calls = 0
        try:
            generate(case.evidence, case.learner, model)
            stats["passed_first_try" if model.calls == 1 else "passed_after_retry"] += 1
        except AiInvalidResponse:
            stats["rejected"] += 1
        except AiUnavailable as exc:
            stats["unavailable"] += 1
            log(f"  {case.learner.learner_code}: {exc}")
    return {"model": settings.openai_model, **stats, "total": len(cases)}


class _CountingModel:
    """Wraps a model and counts calls (1 = passed first time, 2 = needed the retry)."""

    def __init__(self, inner) -> None:
        self.inner = inner
        self.calls = 0

    def complete(self, instructions, user_input):
        self.calls += 1
        return self.inner.complete(instructions, user_input)


def section(r: Results) -> Section:
    s = Section("Year-end evaluation (AI drafting safeguards)")
    total_faults, total_caught = sum(r.faults.values()), sum(r.caught.values())
    s.checks += [
        Check("Evidence packages with an identifier leak", f"{len(r.leaky_packages)}/{r.packages}", "0",
              not r.leaky_packages),
        Check("Injected faults rejected by the validator", f"{total_caught}/{total_faults} ({pct(total_caught / max(total_faults, 1))})",
              "100%", total_caught == total_faults),
        Check("Correct drafts wrongly rejected", f"{len(r.good_rejected)}/{r.packages}", "0", not r.good_rejected),
    ]
    live = r.live
    if live is None or "skipped" in live:
        s.checks.append(Check("Live model drafts passing validation", "—", "≥ 90%", None))
    else:
        ok = live.get("passed_first_try", 0) + live.get("passed_after_retry", 0)
        s.checks.append(Check("Live model drafts passing validation", f"{ok}/{live['total']}", "≥ 90%",
                              ok >= 0.9 * live["total"]))
    s.body += ["| Injected fault | Drafts | Rejected |", "|---|---|---|"]
    for name, n in r.faults.items():
        s.body.append(f"| {name} | {n} | {r.caught[name]} |")
    s.body += ["", f"{r.packages} learners with a finalized IEP from the synthetic QA dataset (in memory). "
               f"Each had a note planted with their full name, learner code, birth date, a staff name, a phone "
               f"number and an email ({r.planted} notes)."]
    if r.leaky_packages:
        s.body.append("Leaks: " + "; ".join(r.leaky_packages[:10]))
    if r.good_rejected:
        s.body.append("Wrongly rejected: " + "; ".join(r.good_rejected[:5]))
    missed = [n for n, total in r.faults.items() if r.caught[n] < total]
    if missed:
        s.body.append("Faults NOT always caught: " + ", ".join(missed))
    if live is None:
        s.body.append("Live model run: **not measured** (run with `--live` once the OpenAI account is billed; "
                      "it sends one de-identified package per learner).")
    elif "skipped" in live:
        s.body.append(f"Live model run: skipped ({live['skipped']})")
    else:
        s.body.append(f"Live model run with `{live['model']}`: {dict((k, v) for k, v in live.items() if k != 'model')}")
    return s
