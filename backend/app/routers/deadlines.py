from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import current_profile_id
from app.models import Milestone, Scholarship, StudentScholarshipTracking
from app.schemas import MilestoneCreate, MilestoneOut, MilestoneUpdate
from app.services.tracking import add_dates, is_followed

router = APIRouter(prefix="/api/v1/milestones", tags=["Deadline Tracker"])


@router.get("", response_model=List[MilestoneOut])
def list_milestones(
    scholarship_id: Optional[UUID] = None,
    completed: Optional[bool] = None,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    q = db.query(Milestone).filter(Milestone.profile_id == profile_id)
    if scholarship_id:
        q = q.filter(Milestone.scholarship_id == scholarship_id)
    if completed is not None:
        q = q.filter(Milestone.completed == completed)
    return [MilestoneOut.model_validate(m) for m in q.order_by(Milestone.due_date.asc()).all()]


@router.post("", response_model=MilestoneOut, status_code=201)
def create_milestone(
    payload: MilestoneCreate,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    sch = db.query(Scholarship).filter(Scholarship.id == payload.scholarship_id).first()
    if not sch:
        raise HTTPException(status_code=404, detail="Không tìm thấy học bổng liên kết")

    milestone = Milestone(profile_id=profile_id, **payload.model_dump())
    db.add(milestone)
    db.commit()
    db.refresh(milestone)
    return MilestoneOut.model_validate(milestone)


@router.post("/from-scholarship/{scholarship_id}", response_model=List[MilestoneOut], status_code=201)
def add_scholarship_dates(
    scholarship_id: UUID,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    """Follow this scholarship and add its dates that have not passed."""
    sch = db.query(Scholarship).filter(Scholarship.id == scholarship_id).with_for_update().first()
    if not sch:
        raise HTTPException(status_code=404, detail="Không tìm thấy học bổng")
    tracking = db.get(StudentScholarshipTracking, (profile_id, scholarship_id))
    if not tracking:
        tracking = StudentScholarshipTracking(profile_id=profile_id, scholarship_id=scholarship_id, stage="not_started")
        db.add(tracking)
    if not is_followed(tracking.bookmarked, tracking.stage):
        tracking.bookmarked = True
    added = add_dates(db, profile_id, sch)
    db.commit()
    return [MilestoneOut.model_validate(m) for m in added]


@router.patch("/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    milestone_id: UUID,
    payload: MilestoneUpdate,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    milestone = db.query(Milestone).filter(Milestone.id == milestone_id, Milestone.profile_id == profile_id).first()
    if not milestone:
        raise HTTPException(status_code=404, detail="Không tìm thấy mốc deadline")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(milestone, field, value)
    db.commit()
    db.refresh(milestone)
    return MilestoneOut.model_validate(milestone)


@router.delete("/{milestone_id}", status_code=204)
def delete_milestone(milestone_id: UUID, profile_id: UUID = Depends(current_profile_id), db: Session = Depends(get_db)):
    milestone = db.query(Milestone).filter(Milestone.id == milestone_id, Milestone.profile_id == profile_id).first()
    if not milestone:
        raise HTTPException(status_code=404, detail="Không tìm thấy mốc deadline")
    db.delete(milestone)
    db.commit()
