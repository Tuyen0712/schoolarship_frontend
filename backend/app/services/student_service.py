from datetime import date, datetime, timezone
from typing import List
from uuid import UUID

from sqlalchemy.orm import Session, selectinload

from app.models import Document, Scholarship, StudentProfile
from app.schemas import AssessmentOut, DashboardSummaryOut
from app.services.scoring import evaluate_and_persist


class ResourceNotFoundError(ValueError):
    """Domain-level not-found exception (independent of FastAPI HTTP)."""


def _load_student_context(db: Session, student_id: UUID):
    profile = (
        db.query(StudentProfile)
        .options(selectinload(StudentProfile.achievements))
        .filter(StudentProfile.id == student_id)
        .first()
    )
    if not profile:
        raise ResourceNotFoundError(f"Không tìm thấy hồ sơ sinh viên: {student_id}")

    documents = (
        db.query(Document)
        .options(selectinload(Document.scholarship_links))
        .filter(Document.profile_id == student_id)
        .all()
    )
    return profile, documents


def evaluate_student(db: Session, student_id: UUID) -> List[AssessmentOut]:
    """Đánh giá toàn bộ học bổng cho 1 sinh viên và lưu snapshot kết quả vào DB.

    Được dùng chung cho cả FastAPI routers (UI) lẫn batch/CLI pipeline.
    """
    profile, documents = _load_student_context(db, student_id)
    scholarships = db.query(Scholarship).options(selectinload(Scholarship.criteria)).all()
    return [evaluate_and_persist(db, profile, s, documents) for s in scholarships]


def evaluate_scholarship_for_student(
    db: Session,
    student_id: UUID,
    scholarship_id: UUID,
) -> AssessmentOut:
    """Đánh giá chi tiết 1 học bổng (kèm Evidence Quote & giải thích Agent)."""
    profile, documents = _load_student_context(db, student_id)
    scholarship = (
        db.query(Scholarship)
        .options(selectinload(Scholarship.criteria))
        .filter(Scholarship.id == scholarship_id)
        .first()
    )
    if not scholarship:
        raise ResourceNotFoundError(f"Không tìm thấy học bổng: {scholarship_id}")
    return evaluate_and_persist(db, profile, scholarship, documents)


def rescan_scholarship_for_student(
    db: Session,
    student_id: UUID,
    scholarship_id: UUID,
) -> AssessmentOut:
    """Cập nhật thời điểm quét Agent và chấm điểm lại cho 1 học bổng."""
    scholarship = db.query(Scholarship).filter(Scholarship.id == scholarship_id).first()
    if not scholarship:
        raise ResourceNotFoundError(f"Không tìm thấy học bổng: {scholarship_id}")
    scholarship.last_scanned_at = datetime.now(timezone.utc)
    db.commit()
    return evaluate_scholarship_for_student(db, student_id, scholarship_id)


def get_dashboard_summary(db: Session, student_id: UUID) -> DashboardSummaryOut:
    """Tổng hợp KPI cho màn hình Dashboard dựa trên evaluate_student()."""
    assessments = evaluate_student(db, student_id)
    scholarships = db.query(Scholarship).all()
    documents = db.query(Document).filter(Document.profile_id == student_id).all()

    eligible = sum(1 for a in assessments if a.status == "eligible")
    partial = sum(1 for a in assessments if a.status == "partial")
    ineligible = sum(1 for a in assessments if a.status == "ineligible")
    judged = [a for a in assessments if a.evaluated_criteria]  # Without criteria there is no score to average.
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
        top_match_name=top_match.scholarship_name if top_match else None,
        top_match_score=top_match.overall_score if top_match else None,
    )
