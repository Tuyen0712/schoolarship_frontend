"""Scholarships the student follows: bookmarked, or with an application stage other than "not started"."""

from datetime import date
from typing import List, Set, Tuple
from uuid import UUID

from sqlalchemy.orm import Session

from app.models import Milestone, Scholarship


def is_followed(bookmarked: bool, stage: str) -> bool:
    return bool(bookmarked) or (stage or "not_started") != "not_started"


def scholarship_dates(scholarship: Scholarship) -> Set[Tuple[date, str]]:
    return {(date.fromisoformat(item["date"]), item["title"]) for item in (scholarship.rule_set or {}).get("key_dates") or []}


def _milestones(db: Session, profile_id: UUID, scholarship: Scholarship) -> List[Milestone]:
    return db.query(Milestone).filter(Milestone.profile_id == profile_id, Milestone.scholarship_id == scholarship.id).all()


def add_dates(db: Session, profile_id: UUID, scholarship: Scholarship) -> List[Milestone]:
    """Copy the dates that have not passed. Dates already in the tracker are skipped. The caller commits."""
    existing = {(m.due_date, m.title) for m in _milestones(db, profile_id, scholarship)}
    added = [
        Milestone(profile_id=profile_id, scholarship_id=scholarship.id, title=title, due_date=day,
                  priority="high" if day == scholarship.deadline else "medium")
        for day, title in sorted(scholarship_dates(scholarship) - existing) if day >= date.today()
    ]
    db.add_all(added)
    return added


def remove_dates(db: Session, profile_id: UUID, scholarship: Scholarship) -> None:
    """Undo add_dates. What the student typed or already completed stays. The caller commits."""
    official = scholarship_dates(scholarship)
    for milestone in _milestones(db, profile_id, scholarship):
        if not milestone.completed and not milestone.owner_note and (milestone.due_date, milestone.title) in official:
            db.delete(milestone)


def mark_submitted(db: Session, profile_id: UUID, scholarship: Scholarship, submitted: bool) -> None:
    """The application deadline is done once the student has applied, and open again if that was a mistake. The caller commits."""
    db.flush()
    official = scholarship_dates(scholarship)
    for milestone in _milestones(db, profile_id, scholarship):
        if milestone.due_date == scholarship.deadline and (milestone.due_date, milestone.title) in official:
            milestone.completed = submitted
