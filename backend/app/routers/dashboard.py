from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import current_profile_id
from app.models import Assessment, Document, Scholarship, StudentProfile
from app.schemas import DashboardSummaryOut

router = APIRouter(prefix="/api/v1/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryOut)
def get_dashboard_summary(
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    profile = (
        db.query(StudentProfile)
        .options(selectinload(StudentProfile.achievements))
        .filter(StudentProfile.id == profile_id)
        .first()
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")

    scholarships = db.query(Scholarship).options(selectinload(Scholarship.criteria)).all()
    documents = (
        db.query(Document)
        .options(selectinload(Document.scholarship_links))
        .filter(Document.profile_id == profile_id)
        .all()
    )

    # Summary is read-only. The assessment endpoint refreshes snapshots first.
    assessments = db.query(Assessment).filter(Assessment.profile_id == profile_id).all()

    eligible = sum(1 for a in assessments if a.status == "eligible")
    partial = sum(1 for a in assessments if a.status == "partial")
    ineligible = sum(1 for a in assessments if a.status == "ineligible")
    judged = [a for a in assessments if a.met_count + a.partial_count + a.missing_count]  # Without criteria there is no score to average.
    avg_score = round(sum(a.overall_score for a in judged) / len(judged)) if judged else 0

    verified_docs = sum(1 for d in documents if d.scan_status == "verified")
    full_funding = sum(1 for s in scholarships if s.funding_type == "Toàn phần")

    upcoming = sorted(
        [s for s in scholarships if (s.deadline - date.today()).days >= 0],
        key=lambda s: s.deadline,
    )
    nearest = upcoming[0] if upcoming else None
    open_ids = {s.id for s in upcoming}  # Suggest only what the student can still apply for.
    top_match = max((a for a in judged if a.scholarship_id in open_ids and a.status != "ineligible"), key=lambda a: a.overall_score, default=None)

    return DashboardSummaryOut(
        total_scholarships=len(scholarships),
        full_funding_count=full_funding,
        eligible_count=eligible,
        partial_count=partial,
        ineligible_count=ineligible,
        average_match_score=avg_score,
        verified_docs_count=verified_docs,
        total_docs_count=len(documents),
        nearest_deadline_days=(nearest.deadline - date.today()).days if nearest else None,
        nearest_scholarship_code=nearest.code if nearest else None,
        top_match_scholarship_id=top_match.scholarship_id if top_match else None,
        top_match_name=next((s.name for s in scholarships if top_match and s.id == top_match.scholarship_id), None),
        top_match_score=top_match.overall_score if top_match else None,
    )
