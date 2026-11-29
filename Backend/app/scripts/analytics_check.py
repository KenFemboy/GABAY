"""Compare the Analytics numbers with the hand-written SQL in docs/analytics_sql_checks.sql.

    python -m app.scripts.analytics_check --school-year 2025-2026
    python -m app.scripts.analytics_check --school-year 2025-2026 --grade 3 --section Rosal

Prints PASS/FAIL per metric (Coordinator scope = all learners). Read-only.
"""

import argparse
import re
import sys
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models.user import Role, User
from app.services import analytics_service as svc

SQL_FILE = Path(__file__).resolve().parents[3] / "docs" / "analytics_sql_checks.sql"


def load_queries(path: Path = SQL_FILE, dialect: str = "postgresql") -> dict[str, str]:
    """Split the file on '-- name: key' lines. On SQLite, to_char(x, 'YYYY-MM') -> strftime."""
    queries: dict[str, str] = {}
    current, lines = None, []
    for line in path.read_text(encoding="utf-8").splitlines():
        match = re.match(r"--\s*name:\s*(\w+)", line)
        if match:
            if current:
                queries[current] = "\n".join(lines).strip().rstrip(";")
            current, lines = match.group(1), []
        elif current:
            lines.append(line)
    if current:
        queries[current] = "\n".join(lines).strip().rstrip(";")
    if dialect == "sqlite":
        queries = {k: re.sub(r"to_char\(([\w.]+), 'YYYY-MM'\)", r"strftime('%Y-%m', \1)", v) for k, v in queries.items()}
    return queries


@dataclass
class Check:
    metric: str
    sql_value: object
    app_value: object

    @property
    def ok(self) -> bool:
        return self.sql_value == self.app_value


def run_checks(db: Session, user: User, f: svc.Filters, today: date | None = None) -> list[Check]:
    today = today or date.today()
    start, end = svc.activity_range(f)
    params = {"school_year": f.school_year, "grade": f.grade, "section": f.section, "today": today,
              "today_plus_30": today + timedelta(days=30), "date_from": start, "date_to": end}
    queries = load_queries(dialect=db.get_bind().dialect.name)

    def scalar(name):
        return db.execute(text(queries[name]), params).scalar()

    def rows(name):
        return {r[0]: r[1] for r in db.execute(text(queries[name]), params)}

    c = svc.caseload(db, user, f, today)
    g = svc.goal_progress(db, user, f, today)
    a = svc.activity(db, user, f)
    app_months = lambda series: {m: n for m, n in zip(a.months, series, strict=True) if n}  # noqa: E731
    return [
        Check("active_learners", scalar("active_learners"), c.active_learners),
        Check("learners_by_grade", rows("learners_by_grade"), dict(c.learners_by_grade)),
        Check("iep_finalized", scalar("iep_finalized"), c.iep_finalized),
        Check("iep_draft_only", scalar("iep_draft_only"), c.iep_draft_only),
        Check("iep_none", scalar("iep_none"), c.iep_none),
        Check("reviews_due_30d", scalar("reviews_due_30d"), c.reviews_due_30d),
        Check("goals_total", scalar("goals_total"), g.goals_total),
        Check("goals_by_domain", rows("goals_by_domain"), {d["domain"]: d["total"] for d in g.goals_by_domain_status}),
        Check("ilaw_per_month", rows("ilaw_per_month"), app_months(a.ilaw_per_month)),
        Check("progress_per_month", rows("progress_per_month"), app_months(a.progress_per_month)),
        Check("ilaw_linked", scalar("ilaw_linked"), a.ilaw_linked),
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--school-year", required=True)
    parser.add_argument("--grade")
    parser.add_argument("--section")
    args = parser.parse_args()

    from app.db.session import SessionLocal

    with SessionLocal() as db:
        coordinator = db.scalar(select(User).where(User.role == Role.SNED_COORDINATOR.value).limit(1))
        if coordinator is None:
            sys.exit("No SNED Coordinator account found; create one first.")
        checks = run_checks(db, coordinator, svc.Filters(args.school_year, args.grade, args.section))
    width = max(len(c.metric) for c in checks)
    for c in checks:
        print(f"{'PASS' if c.ok else 'FAIL'}  {c.metric:<{width}}  sql={c.sql_value}  app={c.app_value}")
    failed = [c for c in checks if not c.ok]
    print(f"\n{len(checks) - len(failed)}/{len(checks)} metrics match.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
