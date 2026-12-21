"""Importing goals from a CSV file: preview, checks per row, import of the good rows only."""

import csv
import io

import pytest
from sqlalchemy import func, select
from test_goals import coord_headers, taxonomy  # noqa: F401

from app.models.audit import AuditLog
from app.models.goal import Goal, GoalSkill
from app.models.user import Role
from app.services import goal_import_service

HEADER = "area,skill,condition,behavior,criterion,time_frame,measured_by,target,unit,grades"
GOOD = ("Mathematics,Addition and subtraction,given 10 subtraction facts and counters,the learner will write the answers,"
        "with 80% accuracy,in 3 of 4 weekly checks by March.,Percent accuracy,80,%,K-3")


def csv_file(*rows: str, header: str = HEADER) -> bytes:
    return ("\n".join([header, *rows]) + "\n").encode("utf-8")


def upload(content: bytes, name: str = "goals.csv") -> dict:
    return {"file": (name, content, "text/csv")}


def test_preview_joins_the_sentence_and_explains_each_bad_row(client, coord_headers, taxonomy, db_session):
    existing = client.post("/api/goals/import", headers=coord_headers, files=upload(csv_file(GOOD)))
    assert existing.status_code == 201, existing.text

    content = csv_file(
        "reading,decoding,during small-group reading,read 20 CVC words aloud,with 90% accuracy,by the end of the quarter,"
        "accuracy,90,percent,any",
        GOOD.replace("80% accuracy", "80 percent accuracy"),
        "Science,Plants,a,b,c,d,Percent accuracy,1,%,any",
        "Reading,Fluency,during reading,read aloud,at 60 words per minute,by June,Rate,60,wpm,4-6",
        "Reading,Comprehension,,answer questions,,by June,Checklist,5,level,any",
        "Reading,Comprehension,after a story,retell it,with 3 details,by June,Checklist,many,level,any",
        "Reading,Comprehension,after a story,retell it,with 3 details,by June,Guessing,3,pages,Grade 2",
        "Reading,Comprehension,after a story,retell it,with 3 details,by June,Percent accuracy,120,%,any",
        GOOD,
        "READING,phonics and decoding,During small-group reading,read 20 CVC words aloud,with 90% accuracy,"
        "by the end of the quarter,Percent accuracy,90,%,any",
        "",
    )
    r = client.post("/api/goals/import/preview", headers=coord_headers, files=upload(content))
    assert r.status_code == 200, r.text
    body = r.json()
    rows = {row["row"]: row for row in body["rows"]}
    assert (body["ready"], body["with_problems"], body["limit"]) == (2, 8, 500)

    first = rows[2]
    assert first["errors"] == []
    assert first["statement"] == ("During small-group reading, the learner will read 20 CVC words aloud, "
                                  "with 90% accuracy, by the end of the quarter.")
    assert (first["area"], first["skill"], first["measurement_method"], first["target_value"], first["target_unit"],
            first["grade_band"]) == ("Reading", "Phonics and decoding", "percent_accuracy", 90, "percent", "any")
    assert rows[3]["errors"] == []  # "80 percent" differs from the goal already in the bank
    assert rows[4]["errors"] == ["Unknown area “Science”."]
    assert rows[5]["errors"] == ["Unknown skill “Fluency” in Reading."]
    assert rows[6]["errors"] == ["Missing: condition, criterion."]
    assert rows[7]["errors"] == ["The target must be a number."]
    assert rows[8]["errors"] == [
        "“Measured by” must be one of: Percent accuracy, Trials, Frequency, Duration, Rate, Rubric level, Checklist.",
        "“Unit” must be one of: %, trials, times, minutes, words per minute, rubric level.",
        "“Grades” must be one of: K-3, 4-6, 7-10, 11-12, any.",
    ]
    assert rows[9]["errors"] == ["A percent target can't be over 100."]
    assert rows[10]["errors"] == [f"Already in the goal bank ({existing.json()['codes'][0]})."]
    assert rows[11]["errors"] == ["Same goal as row 2."]

    # The preview changes nothing.
    assert db_session.scalar(select(func.count()).select_from(Goal)) == 1


def test_import_adds_good_rows_waiting_for_review_with_one_audit_entry(client, coord_headers, taxonomy, db_session):
    content = csv_file(
        GOOD,
        "Reading,Comprehension,after a story,retell it,with 3 details,by June,Checklist,3,level,any",
        "Science,Plants,a,b,c,d,Percent accuracy,1,%,any",
    )
    r = client.post("/api/goals/import", headers=coord_headers, files=upload(content))
    assert r.status_code == 201, r.text
    assert r.json() == {"imported": 2, "skipped": 1, "codes": ["MA-001", "RD-001"]}

    goals = db_session.scalars(select(Goal).order_by(Goal.code)).all()
    assert [(g.code, g.status) for g in goals] == [("MA-001", "draft"), ("RD-001", "draft")]
    math = goals[0].current_version
    assert math.statement == ("Given 10 subtraction facts and counters, the learner will write the answers, "
                              "with 80% accuracy, in 3 of 4 weekly checks by March.")
    assert (math.measurement_method, math.target_value, math.target_unit, math.grade_band) == ("percent_accuracy", 80, "percent", "K-3")
    assert math.criterion is None and math.change_note == "Imported from a spreadsheet"

    entries = db_session.scalars(select(AuditLog).where(AuditLog.action == "goal.import")).all()
    assert len(entries) == 1
    assert entries[0].details == {"rows": 2, "skipped": 1}
    assert db_session.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action == "goal.create")) == 0

    # Importing the same file again finds nothing new.
    again = client.post("/api/goals/import", headers=coord_headers, files=upload(content))
    assert again.status_code == 422 and again.json()["error"]["code"] == "nothing_to_import"


def test_whole_file_problems(client, coord_headers, taxonomy):
    def code(content: bytes) -> str:
        r = client.post("/api/goals/import/preview", headers=coord_headers, files=upload(content))
        assert r.status_code == 422, r.text
        return r.json()["error"]["code"], r.json()["error"]["message"]

    assert code(b"") == ("no_rows", "The file is empty.")
    assert code(csv_file())[0] == "no_rows"
    assert code(csv_file(GOOD, header="area,skill,goal"))[1] == (
        "The file needs these columns: condition, behavior, criterion, time_frame, measured_by, target, unit, grades. "
        "Start from the template.")
    assert code(csv_file(*[GOOD.replace("10 subtraction", f"{n} subtraction") for n in range(501)]))[0] == "too_many_rows"
    assert code(b"x" * (goal_import_service.MAX_BYTES + 1))[0] == "file_too_large"


def test_excel_files_with_bom_semicolons_or_windows_text(client, coord_headers, taxonomy):
    semicolons = csv_file(GOOD.replace(",", ";"), header=HEADER.replace(",", ";").replace("time_frame", "Time frame"))
    r = client.post("/api/goals/import/preview", headers=coord_headers, files=upload(b"\xef\xbb\xbf" + semicolons))
    assert r.json()["ready"] == 1, r.text
    windows = csv_file(GOOD.replace("counters", "counters – blocks")).decode().encode("cp1252")
    r = client.post("/api/goals/import/preview", headers=coord_headers, files=upload(windows))
    assert r.json()["rows"][0]["statement"].startswith("Given 10 subtraction facts and counters – blocks,")


def test_template_has_the_columns_and_two_rows_that_import(client, coord_headers, taxonomy):
    r = client.get("/api/goals/import/template", headers=coord_headers)
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    assert 'filename="gabay-goals-template.csv"' in r.headers["content-disposition"]
    rows = list(csv.reader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert rows[0] == HEADER.split(",") and len(rows) == 3
    assert rows[1][:2] == ["Mathematics", "Addition and subtraction"]
    preview = client.post("/api/goals/import/preview", headers=coord_headers, files=upload(r.content)).json()
    assert preview["ready"] == 2, preview


@pytest.mark.parametrize("role", [Role.TEACHER, Role.SCHOOL_HEAD, Role.SYSTEM_ADMIN])
def test_only_the_coordinator_imports(client, make_user, login, taxonomy, role):
    headers = login(make_user(role))
    assert client.get("/api/goals/import/template", headers=headers).status_code == 403
    assert client.post("/api/goals/import/preview", headers=headers, files=upload(csv_file(GOOD))).status_code == 403
    assert client.post("/api/goals/import", headers=headers, files=upload(csv_file(GOOD))).status_code == 403


def test_switched_off_skill_is_refused(client, coord_headers, taxonomy, db_session):
    skill = db_session.get(GoalSkill, taxonomy["subtraction"].id)
    skill.is_active = False
    db_session.commit()
    r = client.post("/api/goals/import/preview", headers=coord_headers, files=upload(csv_file(GOOD)))
    assert r.json()["rows"][0]["errors"] == ["The skill “Addition and subtraction” is switched off in the goal bank."]
