from datetime import datetime, timezone
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import current_profile_id
from app.models import Document, Scholarship, ScholarshipCriterion, StudentAnswer, StudentProfile
from app.schemas import AnswerUpdate, AssessmentOut
from app.services.rules import rule_hash
from app.services.scoring import evaluate_and_persist

router = APIRouter(prefix="/api/v1/assessments", tags=["Assessments"])


def _load_context(db: Session, profile_id: UUID):
    profile = (
        db.query(StudentProfile)
        .options(selectinload(StudentProfile.achievements))
        .filter(StudentProfile.id == profile_id)
        .first()
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")
    documents = (
        db.query(Document)
        .options(selectinload(Document.scholarship_links))
        .filter(Document.profile_id == profile_id)
        .all()
    )
    return profile, documents


@router.get("", response_model=List[AssessmentOut])
def evaluate_all_scholarships(
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    profile, documents = _load_context(db, profile_id)
    scholarships = (
        db.query(Scholarship)
        .options(selectinload(Scholarship.criteria))
        .all()
    )
    return [evaluate_and_persist(db, profile, s, documents) for s in scholarships]


@router.get("/{scholarship_id}", response_model=AssessmentOut)
def get_assessment_detail(
    scholarship_id: UUID,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    profile, documents = _load_context(db, profile_id)
    scholarship = (
        db.query(Scholarship)
        .options(selectinload(Scholarship.criteria))
        .filter(Scholarship.id == scholarship_id)
        .first()
    )
    if not scholarship:
        raise HTTPException(status_code=404, detail="Không tìm thấy học bổng")
    return evaluate_and_persist(db, profile, scholarship, documents)


@router.post("/{scholarship_id}/rescan", response_model=AssessmentOut)
def rescan_assessment(
    scholarship_id: UUID,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    profile, documents = _load_context(db, profile_id)
    scholarship = (
        db.query(Scholarship)
        .options(selectinload(Scholarship.criteria))
        .filter(Scholarship.id == scholarship_id)
        .first()
    )
    if not scholarship:
        raise HTTPException(status_code=404, detail="Không tìm thấy học bổng")
    scholarship.last_scanned_at = datetime.now(timezone.utc)
    db.commit()
    return evaluate_and_persist(db, profile, scholarship, documents)


@router.put("/{scholarship_id}/answers/{criterion_id}", response_model=AssessmentOut)
def answer_condition(
    scholarship_id: UUID,
    criterion_id: UUID,
    payload: AnswerUpdate,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    """Save the student's own answer to a condition the profile cannot settle, then judge again."""
    profile, documents = _load_context(db, profile_id)
    scholarship = db.query(Scholarship).options(selectinload(Scholarship.criteria)).filter(Scholarship.id == scholarship_id).first()
    criterion = db.query(ScholarshipCriterion).filter(
        ScholarshipCriterion.id == criterion_id, ScholarshipCriterion.scholarship_id == scholarship_id).first()
    if not scholarship or not criterion:
        raise HTTPException(status_code=404, detail="Điều kiện vừa được cập nhật. Hãy tải lại dữ liệu rồi trả lời lại.")
    rule = next((item for item in (scholarship.rule_set or {}).get("rules", []) if item["key"] == criterion.criterion_key), None)
    if rule is None:
        raise HTTPException(status_code=409, detail="Học bổng này không nhận câu trả lời theo từng điều kiện")
    key = (profile_id, scholarship_id, rule_hash(rule))
    row = db.get(StudentAnswer, key)
    if payload.satisfied is None:
        if row:
            db.delete(row)
    elif row:
        row.satisfied = payload.satisfied
    else:
        db.add(StudentAnswer(profile_id=key[0], scholarship_id=key[1], rule_hash=key[2], satisfied=payload.satisfied))
    db.commit()
    return evaluate_and_persist(db, profile, scholarship, documents)
