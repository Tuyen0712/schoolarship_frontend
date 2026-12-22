from datetime import date
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import current_profile_id
from app.models import Assessment, Scholarship, StudentScholarshipTracking
from app.schemas import EligibilityStatus, FundingType, ScholarshipOut, TrackingUpdate
from app.services.tracking import add_dates, is_followed, mark_submitted, remove_dates

router = APIRouter(prefix="/api/v1/scholarships", tags=["Scholarships"])


def _to_scholarship_out(
    s: Scholarship,
    tracking: Optional[StudentScholarshipTracking],
    assessment: Optional[Assessment],
) -> ScholarshipOut:
    return ScholarshipOut(
        id=s.id,
        code=s.code,
        name=s.name,
        organization=s.organization,
        country=s.country,
        region=s.region,
        degree_levels=s.degree_levels or [],
        funding_type=s.funding_type,
        funding_value=s.funding_value,
        stipend_monthly=s.stipend_monthly,
        deadline=s.deadline,
        days_remaining=(s.deadline - date.today()).days,
        cycle=s.cycle,
        fields=s.fields or [],
        required_docs=s.required_docs or [],
        summary=s.summary,
        official_url=s.official_url,
        acceptance_rate=s.acceptance_rate,
        median_gpa=float(s.median_gpa) if s.median_gpa is not None else None,
        median_ielts=float(s.median_ielts) if s.median_ielts is not None else None,
        agent_confidence=s.agent_confidence,
        approved_at=(s.rule_set or {}).get("approved_at"),
        benefits=(s.rule_set or {}).get("benefits") or [],
        remarks=(s.rule_set or {}).get("remarks") or [],
        info=(s.rule_set or {}).get("info") or {},
        notes=(s.rule_set or {}).get("notes") or [],
        key_dates=(s.rule_set or {}).get("key_dates") or [],
        last_scanned_at=s.last_scanned_at,
        bookmarked=tracking.bookmarked if tracking else False,
        stage=tracking.stage if tracking else "not_started",
        overall_score=assessment.overall_score if assessment else None,
        eligibility_status=assessment.status if assessment else None,
    )


@router.get("", response_model=List[ScholarshipOut])
def list_scholarships(
    search: Optional[str] = None,
    country: Optional[str] = None,
    funding_type: Optional[FundingType] = None,
    status: Optional[EligibilityStatus] = None,
    only_bookmarked: bool = False,
    sort_by: str = Query(default="score", pattern="^(score|deadline)$"),
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    q = db.query(Scholarship)
    if country:
        q = q.filter(Scholarship.country == country)
    if funding_type:
        q = q.filter(Scholarship.funding_type == funding_type)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(
            Scholarship.name.ilike(term)
            | Scholarship.organization.ilike(term)
            | Scholarship.country.ilike(term)
            | Scholarship.code.ilike(term)
        )

    items = q.all()
    trackings = {
        t.scholarship_id: t
        for t in db.query(StudentScholarshipTracking)
        .filter(StudentScholarshipTracking.profile_id == profile_id)
        .all()
    }
    assessments = {
        a.scholarship_id: a
        for a in db.query(Assessment).filter(Assessment.profile_id == profile_id).all()
    }

    results = [
        _to_scholarship_out(s, trackings.get(s.id), assessments.get(s.id))
        for s in items
    ]

    if only_bookmarked:
        results = [r for r in results if r.bookmarked]
    if status:
        results = [r for r in results if r.eligibility_status == status]

    if sort_by == "deadline":
        results.sort(key=lambda r: r.deadline)
    else:
        results.sort(key=lambda r: (r.overall_score or 0), reverse=True)

    return results


@router.get("/{scholarship_id}", response_model=ScholarshipOut)
def get_scholarship(
    scholarship_id: UUID,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    s = db.query(Scholarship).filter(Scholarship.id == scholarship_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Không tìm thấy học bổng")

    tracking = (
        db.query(StudentScholarshipTracking)
        .filter(
            StudentScholarshipTracking.profile_id == profile_id,
            StudentScholarshipTracking.scholarship_id == scholarship_id,
        )
        .first()
    )
    assessment = (
        db.query(Assessment)
        .filter(
            Assessment.profile_id == profile_id,
            Assessment.scholarship_id == scholarship_id,
        )
        .first()
    )
    return _to_scholarship_out(s, tracking, assessment)


@router.patch("/{scholarship_id}/tracking", response_model=ScholarshipOut)
def update_tracking(
    scholarship_id: UUID,
    payload: TrackingUpdate,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    s = db.query(Scholarship).filter(Scholarship.id == scholarship_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Không tìm thấy học bổng")

    tracking = (
        db.query(StudentScholarshipTracking)
        .filter(
            StudentScholarshipTracking.profile_id == profile_id,
            StudentScholarshipTracking.scholarship_id == scholarship_id,
        )
        .first()
    )
    if not tracking:
        tracking = StudentScholarshipTracking(profile_id=profile_id, scholarship_id=scholarship_id)
        db.add(tracking)

    was_submitted = tracking.stage == "submitted"
    before = is_followed(tracking.bookmarked, tracking.stage)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(tracking, field, value)
    after = is_followed(tracking.bookmarked, tracking.stage)
    if after and not before:
        add_dates(db, profile_id, s)
    if was_submitted != (tracking.stage == "submitted"):
        mark_submitted(db, profile_id, s, not was_submitted)
    if before and not after:
        remove_dates(db, profile_id, s)

    db.commit()
    db.refresh(tracking)

    assessment = (
        db.query(Assessment)
        .filter(
            Assessment.profile_id == profile_id,
            Assessment.scholarship_id == scholarship_id,
        )
        .first()
    )
    return _to_scholarship_out(s, tracking, assessment)
