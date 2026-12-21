"""Import goals into the goal bank from a CSV file (standard library only).

Each row holds a goal in four parts (condition, behavior, criterion, time frame), joined into one
sentence exactly as the goal form joins them. Rows are checked first and shown as a preview; the
import itself parses the file again and keeps only the good rows. Imported goals always wait for
review (draft): nobody can use them in an IEP until a Coordinator activates them.
"""

import csv
import io
import re
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import APIError, conflict
from app.models.goal import Goal, GoalDomain, GoalSkill, GoalVersion, GradeBand, MeasurementMethod, TargetUnit
from app.models.user import User
from app.services.goal_service import DOMAIN_PREFIX, DRAFT

MAX_ROWS = 500
MAX_BYTES = 1_000_000
COLUMNS = ("area", "skill", "condition", "behavior", "criterion", "time_frame", "measured_by", "target", "unit", "grades")
PARTS = ("condition", "behavior", "criterion", "time_frame")
PART_NAMES = {"condition": "condition", "behavior": "behavior", "criterion": "criterion", "time_frame": "time frame"}

METHOD_NAMES = {
    "percent_accuracy": "Percent accuracy", "trials": "Trials", "frequency": "Frequency", "duration": "Duration",
    "rate": "Rate", "rubric": "Rubric level", "checklist": "Checklist",
}
UNIT_NAMES = {"percent": "%", "trials": "trials", "count": "times", "minutes": "minutes", "wpm": "words per minute",
              "level": "rubric level"}
GRADE_NAMES = {"K-3": "K-3", "4-6": "4-6", "7-10": "7-10", "11-12": "11-12", "any": "any"}

METHOD_WORDS = {
    **{m.value: m.value for m in MeasurementMethod},
    **{name.lower(): value for value, name in METHOD_NAMES.items()},
    "percent accuracy": "percent_accuracy", "accuracy": "percent_accuracy", "count": "frequency",
    "frequency count": "frequency", "rubric": "rubric",
}
UNIT_WORDS = {
    **{u.value: u.value for u in TargetUnit},
    **{name.lower(): value for value, name in UNIT_NAMES.items()},
    "percent": "percent", "times": "count", "words/minute": "wpm",
}
GRADE_WORDS = {**{g.value.lower(): g.value for g in GradeBand}, "": GradeBand.ANY.value, "any grade": GradeBand.ANY.value,
               "all": GradeBand.ANY.value}


@dataclass
class Row:
    line: int
    values: dict
    statement: str | None = None
    domain: GoalDomain | None = None
    skill: GoalSkill | None = None
    measurement_method: str | None = None
    target_value: float | None = None
    target_unit: str | None = None
    grade_band: str | None = None
    errors: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors


# --- The goal sentence (same rules as Frontend/src/features/goals/writeGoal.js) ------------


def _tidy(text: str) -> str:
    return re.sub(r"[\s.,;:]+$", "", re.sub(r"\s+", " ", text.strip()))


def _without_lead(text: str) -> str:
    return re.sub(r"^(the learner|the student|the child|he|she|they)\s+will(\s+|$)", "", _tidy(text), flags=re.IGNORECASE)


def compose(parts: dict) -> str:
    condition = _tidy(parts["condition"])
    condition = condition[:1].upper() + condition[1:]
    return (f"{condition}, the learner will {_without_lead(parts['behavior'])}, "
            f"{_tidy(parts['criterion'])}, {_tidy(parts['time_frame'])}.")


def _key(statement: str) -> str:
    """Two goals are the same when they differ only in case, spacing or the final full stop."""
    return re.sub(r"\s+", " ", statement).strip().rstrip(".").casefold()


def _word(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"\(.*?\)", "", text.replace("–", "-").replace("—", "-"))).strip().casefold()


# --- Reading the file ---------------------------------------------------------------------


def _bad_file(code: str, message: str) -> APIError:
    return APIError(422, code, message)


def _column(name: str) -> str:
    return re.sub(r"[\s-]+", "_", name.strip().lstrip("\ufeff").casefold())


def read_rows(data: bytes) -> list[Row]:
    if len(data) > MAX_BYTES:
        raise _bad_file("file_too_large", "The file is larger than 1 MB. Split it into smaller files.")
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("cp1252", errors="replace")  # "CSV (Comma delimited)" from Excel on Windows
    if not text.strip():
        raise _bad_file("no_rows", "The file is empty.")
    first = text.splitlines()[0]
    delimiter = ";" if first.count(";") > first.count(",") else ","
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
    try:
        header = [_column(h) for h in next(reader)]
        missing = [c for c in COLUMNS if c not in header]
        if missing:
            raise _bad_file("missing_columns", "The file needs these columns: " + ", ".join(missing)
                            + ". Start from the template.")
        position = {c: header.index(c) for c in COLUMNS}
        rows = []
        for cells in reader:
            if not any(cell.strip() for cell in cells):
                continue
            values = {c: (cells[i].strip() if i < len(cells) else "") for c, i in position.items()}
            rows.append(Row(line=reader.line_num, values=values))
            if len(rows) > MAX_ROWS:
                raise _bad_file("too_many_rows", f"Import at most {MAX_ROWS} goals at a time. Split the file.")
    except csv.Error as exc:
        raise _bad_file("invalid_csv", f"The file could not be read as CSV ({exc}).") from exc
    if not rows:
        raise _bad_file("no_rows", "The file has no goals under the column names.")
    return rows


# --- Checking each row --------------------------------------------------------------------


def _number(text: str) -> float | None:
    try:
        return float(text.replace("%", "").replace(",", "").strip())
    except ValueError:
        return None


def check(db: Session, rows: list[Row]) -> list[Row]:
    domains = list(db.scalars(select(GoalDomain)))
    skills = list(db.scalars(select(GoalSkill)))
    by_area = {}
    for d in domains:
        by_area[_word(d.code)] = by_area[_word(d.code.replace("_", " "))] = by_area[_word(d.name)] = d
    existing = {
        _key(statement): code
        for statement, code in db.execute(
            select(GoalVersion.statement, Goal.code).join(Goal, Goal.current_version_id == GoalVersion.id)
        )
    }
    seen: dict[str, int] = {}

    for row in rows:
        v = row.values
        domain = by_area.get(_word(v["area"])) if v["area"] else None
        if not v["area"]:
            row.errors.append("Missing: area.")
        elif domain is None:
            row.errors.append(f"Unknown area “{v['area']}”.")
        elif not domain.is_active:
            row.errors.append(f"The area “{domain.name}” is switched off in the goal bank.")
        else:
            row.domain = domain
            skill = next((s for s in skills if s.domain_id == domain.id
                          and _word(v["skill"]) in {_word(s.code), _word(s.code.replace("_", " ")), _word(s.name)}), None)
            if not v["skill"]:
                row.errors.append("Missing: skill.")
            elif skill is None:
                row.errors.append(f"Unknown skill “{v['skill']}” in {domain.name}.")
            elif not skill.is_active:
                row.errors.append(f"The skill “{skill.name}” is switched off in the goal bank.")
            else:
                row.skill = skill

        missing = [PART_NAMES[p] for p in PARTS if not (_without_lead(v[p]) if p == "behavior" else _tidy(v[p]))]
        if missing:
            row.errors.append("Missing: " + ", ".join(missing) + ".")
        else:
            row.statement = compose(v)
            if len(row.statement) > 2000:
                row.errors.append("The goal is longer than 2,000 characters.")

        row.measurement_method = METHOD_WORDS.get(_word(v["measured_by"]))
        if row.measurement_method is None:
            row.errors.append(f"“Measured by” must be one of: {', '.join(METHOD_NAMES.values())}." if v["measured_by"]
                              else "Missing: measured by.")
        row.target_unit = UNIT_WORDS.get(_word(v["unit"]))
        if row.target_unit is None:
            row.errors.append(f"“Unit” must be one of: {', '.join(UNIT_NAMES.values())}." if v["unit"] else "Missing: unit.")
        row.target_value = _number(v["target"]) if v["target"] else None
        if row.target_value is None or not 0 <= row.target_value <= 100000:
            row.errors.append("The target must be a number." if v["target"] else "Missing: target.")
            row.target_value = None
        elif row.target_unit == "percent" and row.target_value > 100:
            row.errors.append("A percent target can't be over 100.")
        row.grade_band = GRADE_WORDS.get(_word(v["grades"]).replace(" ", ""), GRADE_WORDS.get(_word(v["grades"])))
        if row.grade_band is None:
            row.errors.append(f"“Grades” must be one of: {', '.join(GRADE_NAMES.values())}.")

        if row.statement:
            key = _key(row.statement)
            if key in existing:
                row.errors.append(f"Already in the goal bank ({existing[key]}).")
            elif key in seen:
                row.errors.append(f"Same goal as row {seen[key]}.")
            elif row.ok:  # only a row that will be imported makes later copies duplicates
                seen[key] = row.line
    return rows


def preview(db: Session, data: bytes) -> list[Row]:
    return check(db, read_rows(data))


# --- Importing ----------------------------------------------------------------------------


def import_goals(db: Session, user: User, data: bytes) -> tuple[list[Goal], list[Row]]:
    """Adds every good row as a goal waiting for review. Returns (goals, rows with problems). Does not commit."""
    rows = preview(db, data)
    good = [r for r in rows if r.ok]
    if not good:
        raise _bad_file("nothing_to_import", "No row is ready to import. Fix the rows with problems and try again.")
    numbers: dict[str, int] = {}
    goals = []
    for row in good:
        prefix = DOMAIN_PREFIX.get(row.domain.code, row.domain.code[:2].upper())
        if prefix not in numbers:
            codes = db.scalars(select(Goal.code).where(Goal.code.like(f"{prefix}-%"))).all()
            numbers[prefix] = max((int(m.group(1)) for c in codes if (m := re.fullmatch(rf"{prefix}-(\d+)", c))), default=0)
        numbers[prefix] += 1
        goal = Goal(code=f"{prefix}-{numbers[prefix]:03d}", status=DRAFT, created_by=user.id)
        goal.versions.append(GoalVersion(
            version_number=1, created_by=user.id, change_note="Imported from a spreadsheet",
            domain_id=row.domain.id, skill_id=row.skill.id, statement=row.statement,
            measurement_method=row.measurement_method, target_value=row.target_value,
            target_unit=row.target_unit, criterion=None, grade_band=row.grade_band,
        ))
        db.add(goal)
        goals.append(goal)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise conflict("duplicate_code", "Someone added goals at the same time. Try the import again.") from exc
    for goal in goals:
        goal.current_version = goal.versions[0]
    db.flush()
    return goals, [r for r in rows if not r.ok]


# --- Template -----------------------------------------------------------------------------

EXAMPLES = (
    ("mathematics", {"condition": "Given 10 single-digit addition problems and counters", "behavior": "write the correct sums",
                     "criterion": "with 80% accuracy", "time_frame": "in 3 of 4 weekly checks by the end of the second quarter",
                     "measured_by": "Percent accuracy", "target": "80", "unit": "%", "grades": "K-3"}),
    ("behavior_social", {"condition": "During morning circle", "behavior": "greet a classmate by name",
                         "criterion": "on 4 of 5 days", "time_frame": "for 4 weeks in a row by the end of the school year",
                         "measured_by": "Frequency", "target": "4", "unit": "times", "grades": "any"}),
)


def template(db: Session) -> bytes:
    """The column names and two example rows, with areas and skills from this school's goal bank."""
    domains = [d for d in db.scalars(select(GoalDomain).order_by(GoalDomain.sort_order, GoalDomain.id)) if d.is_active]
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\r\n")
    writer.writerow(COLUMNS)
    used: set[int] = set()
    for code, example in EXAMPLES:
        domain = next((d for d in domains if d.code == code), None) or next((d for d in domains if d.id not in used), None)
        used.add(domain.id if domain else 0)
        skill = next((s for s in domain.skills if s.is_active), None) if domain else None
        writer.writerow([domain.name if domain else "", skill.name if skill else "",
                         *(example[c] for c in COLUMNS[2:])])
    return ("\ufeff" + out.getvalue()).encode("utf-8")  # the BOM lets Excel open it as UTF-8
