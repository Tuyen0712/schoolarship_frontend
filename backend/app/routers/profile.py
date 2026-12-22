from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import current_profile_id
from app.models import AcademicAchievement, StudentProfile
from app.schemas import AchievementCreate, AchievementOut, ProfileOut, ProfileUpdate
from app.services.avatar import MAX_BYTES, AvatarError, avatar_file, delete_avatar, save_avatar
from app.services.scoring import compute_profile_completeness

router = APIRouter(prefix="/api/v1/profile", tags=["Profile"])


def _get_profile_or_404(db: Session, profile_id: UUID) -> StudentProfile:
    profile = (
        db.query(StudentProfile)
        .options(selectinload(StudentProfile.achievements))
        .filter(StudentProfile.id == profile_id)
        .first()
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")
    return profile


def _to_profile_out(profile: StudentProfile) -> ProfileOut:
    return ProfileOut(
        id=profile.id,
        full_name=profile.full_name,
        email=profile.email,
        nationality=profile.nationality,
        university=profile.university,
        major=profile.major,
        graduation_year=profile.graduation_year,
        target_degree=profile.target_degree,
        birth_date=profile.birth_date,
        gpa=float(profile.gpa),
        gpa_scale=float(profile.gpa_scale),
        ielts=float(profile.ielts) if profile.ielts is not None else None,
        toefl=profile.toefl,
        gre=profile.gre,
        work_experience_years=float(profile.work_experience_years),
        research_months=profile.research_months,
        funding_preference=profile.funding_preference,
        target_fields=profile.target_fields or [],
        preferred_countries=profile.preferred_countries or [],
        research_keywords=profile.research_keywords or [],
        bio=profile.bio or "",
        extra_facts=profile.extra_facts or {},
        completeness=compute_profile_completeness(profile),
        achievements=[AchievementOut.model_validate(a) for a in profile.achievements],
        avatar_version=profile.avatar_path,
        updated_at=profile.updated_at,
    )


def _check_scores(profile: StudentProfile) -> None:
    """Compare numbers that depend on each other, whichever of them this request changed."""
    facts = profile.extra_facts or {}
    problems = []
    if profile.gpa is not None and profile.gpa_scale is not None and profile.gpa > profile.gpa_scale:
        problems.append("GPA không được lớn hơn thang điểm")
    if profile.ielts and facts.get("ielts_min_section", 0) > float(profile.ielts) + 0.25:
        problems.append("Kỹ năng IELTS thấp nhất không thể cao hơn điểm IELTS tổng")
    if profile.toefl and facts.get("toefl_ibt_min_section", 0) * 4 > profile.toefl:
        problems.append("Kỹ năng TOEFL thấp nhất không khớp với điểm TOEFL tổng")
    if problems:
        raise HTTPException(status_code=422, detail=". ".join(problems))


@router.get("", response_model=ProfileOut)
def get_profile(
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    profile = _get_profile_or_404(db, profile_id)
    return _to_profile_out(profile)


@router.put("", response_model=ProfileOut)
def update_profile(
    payload: ProfileUpdate,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    profile = _get_profile_or_404(db, profile_id)
    values = payload.model_dump(exclude_unset=True)
    if "extra_facts" in values:
        values["extra_facts"] = payload.extra_facts.model_dump(exclude_none=True) if payload.extra_facts else {}
    for field, value in values.items():
        setattr(profile, field, value)
    _check_scores(profile)
    db.commit()
    db.refresh(profile)
    return _to_profile_out(profile)


@router.get("/avatar")
def get_avatar(profile_id: UUID = Depends(current_profile_id), db: Session = Depends(get_db)):
    path = avatar_file(_get_profile_or_404(db, profile_id).avatar_path)
    if not path:
        raise HTTPException(status_code=404, detail="Chưa có ảnh đại diện")
    return FileResponse(path, media_type="image/jpeg", headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=86400"})


def _set_avatar(db: Session, profile_id: UUID, name) -> ProfileOut:
    profile = _get_profile_or_404(db, profile_id)
    old, profile.avatar_path = profile.avatar_path, name
    try:
        db.commit()
    except Exception:
        db.rollback()
        delete_avatar(name)
        raise
    delete_avatar(old)
    db.refresh(profile)
    return _to_profile_out(profile)


@router.put("/avatar", response_model=ProfileOut)
def replace_avatar(file: UploadFile = File(...), profile_id: UUID = Depends(current_profile_id), db: Session = Depends(get_db)):
    try:
        name = save_avatar(file.file.read(MAX_BYTES + 1))
    except AvatarError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return _set_avatar(db, profile_id, name)


@router.delete("/avatar", response_model=ProfileOut)
def remove_avatar(profile_id: UUID = Depends(current_profile_id), db: Session = Depends(get_db)):
    return _set_avatar(db, profile_id, None)


@router.post("/achievements", response_model=AchievementOut, status_code=201)
def create_achievement(
    payload: AchievementCreate,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    _get_profile_or_404(db, profile_id)
    item = AcademicAchievement(profile_id=profile_id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return AchievementOut.model_validate(item)


@router.delete("/achievements/{achievement_id}", status_code=204)
def delete_achievement(achievement_id: UUID, profile_id: UUID = Depends(current_profile_id), db: Session = Depends(get_db)):
    item = db.query(AcademicAchievement).filter(AcademicAchievement.id == achievement_id, AcademicAchievement.profile_id == profile_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy thành tích")
    db.delete(item)
    db.commit()
