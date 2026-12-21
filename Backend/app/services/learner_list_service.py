"""The learner list: one page of learners with their step, next action and advisers.

The rules for the steps are the ones of the learner page (``journey_service``). Every page takes a
fixed number of queries, however many learners it shows.
"""

from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.learner import Learner, LearnerAssignment
from app.models.user import User
from app.services import journey_service, learner_service

NAME_ORDER = (Learner.last_name, Learner.first_name, Learner.id)
ALL_DONE = "done"


def page(db: Session, user: User, *, sort: str = "name", step: str | None = None, offset: int = 0, limit: int = 25,
         **filters) -> dict:
    """{"rows": [(learner, journey, advisers)], "total", "needs_action"}.

    "needs_action" (how many of the filtered learners need this user) is None for the plain list by
    name, which only looks at the learners of the page.
    """
    if sort == "name" and step is None:
        learners, total = learner_service.list_learners(db, user, offset=offset, limit=limit, **filters)
        found = journey_service.journeys(db, learners)
        actions = {lr.id: journey_service.next_action(lr, found[lr.id], user.role) for lr in learners}
        needs_action = None
    else:
        # The step is computed, not stored, so sorting and filtering by it happens here, before paging.
        query = learner_service.filtered_learners_query(user, **filters).order_by(*NAME_ORDER)
        learners = list(db.scalars(query))
        found = journey_service.journeys(db, learners)
        if step is not None:
            # "tracking" also takes learners with every step done: the list shows them on step 5 too.
            wanted = {step, ALL_DONE} if step == "tracking" else {step}
            learners = [lr for lr in learners if (found[lr.id]["current"] or ALL_DONE) in wanted]
        actions = {lr.id: journey_service.next_action(lr, found[lr.id], user.role) for lr in learners}
        if sort == "needs_action":
            last = len(journey_service.ACTION_ORDER)
            learners.sort(key=lambda lr: journey_service.ACTION_ORDER[actions[lr.id]["key"]] if actions[lr.id] else last)
        total, needs_action = len(learners), sum(a is not None for a in actions.values())
        learners = learners[offset:offset + limit]

    names = _advisers(db, learners)
    rows = [(lr, _journey(found[lr.id], actions[lr.id]), names[lr.id]) for lr in learners]
    return {"rows": rows, "total": total, "needs_action": needs_action}


def _journey(found: dict, action: dict | None) -> dict:
    return {
        "current": found["current"], "state": journey_service.current_state(found), "next_action": action,
        "steps": [{"key": s["key"], "state": s["state"]} for s in found["steps"]],
    }


def _advisers(db: Session, learners: list[Learner]) -> dict[int, list[str]]:
    """Teachers assigned to each learner for the learner's current school year."""
    names: dict[int, list[str]] = defaultdict(list)
    if learners:
        for learner_id, name in db.execute(
            select(LearnerAssignment.learner_id, User.name).join(User, User.id == LearnerAssignment.user_id)
            .join(Learner, Learner.id == LearnerAssignment.learner_id)
            .where(LearnerAssignment.learner_id.in_([lr.id for lr in learners]),
                   LearnerAssignment.school_year == Learner.school_year)
            .order_by(User.name, User.id)):
            names[learner_id].append(name)
    return names


def adviser_options(db: Session, user: User) -> list[dict]:
    """The advisers of the learners this user may see, for the filter."""
    visible = learner_service.visible_learners_query(user).with_only_columns(Learner.id)
    rows = db.execute(
        select(User.id, User.name).join(LearnerAssignment, LearnerAssignment.user_id == User.id)
        .join(Learner, Learner.id == LearnerAssignment.learner_id)
        .where(Learner.id.in_(visible), LearnerAssignment.school_year == Learner.school_year)
        .distinct().order_by(User.name, User.id))
    return [{"id": i, "name": n} for i, n in rows]
