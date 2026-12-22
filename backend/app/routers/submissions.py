from datetime import datetime, timedelta, timezone
import hashlib
from typing import List, Optional
from urllib.parse import urlsplit
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import current_profile_id
from app.models import Scholarship, ScholarshipSubmission, StudentProfile
from app.schemas import SubmissionOut
from app.services.storage import store_upload
from app.services.submissions import enqueue, normalize_url, refresh_decisions

router = APIRouter(prefix="/api/v1/submissions", tags=["Scholarship suggestions"])
DAILY_LIMIT = 5  # Every suggestion costs several calls to the language model.


def _checked_url(text: str) -> str:
    url = text.strip()
    try:
        parts = urlsplit(url)
        valid = parts.scheme in {"http", "https"} and "." in (parts.hostname or "") and not parts.username and not parts.password
        parts.port  # Raises ValueError for a port that is not a number.
    except ValueError:
        valid = False
    if not valid or len(url) > 2000 or any(char.isspace() for char in url):
        raise HTTPException(status_code=422, detail="Link chưa đúng. Link cần bắt đầu bằng http:// hoặc https://")
    return url


@router.get("", response_model=List[SubmissionOut])
def list_submissions(profile_id: UUID = Depends(current_profile_id), db: Session = Depends(get_db)):
    rows = db.query(ScholarshipSubmission).filter(ScholarshipSubmission.profile_id == profile_id).order_by(ScholarshipSubmission.created_at.desc()).limit(50).all()
    refresh_decisions(db, rows)
    return rows


@router.post("", response_model=SubmissionOut, status_code=201)
def submit_scholarship(
    url: str = Form(default=""),
    file: Optional[UploadFile] = File(default=None),
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    """Save a link or a PDF and start reading it in the background. An admin decides what is published."""
    if not url.strip() and file is None:
        raise HTTPException(status_code=422, detail="Hãy dán link hoặc chọn tệp PDF của học bổng")
    source_url = _checked_url(url) if url.strip() else None
    # Locking the profile keeps two quick clicks from passing the checks below together.
    if not db.query(StudentProfile.id).filter(StudentProfile.id == profile_id).with_for_update().first():
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")
    since = datetime.now(timezone.utc) - timedelta(days=1)
    if db.query(ScholarshipSubmission).filter(ScholarshipSubmission.profile_id == profile_id, ScholarshipSubmission.created_at >= since).count() >= DAILY_LIMIT:
        raise HTTPException(status_code=429, detail=f"Mỗi ngày gửi được tối đa {DAILY_LIMIT} học bổng. Hẹn bạn ngày mai nhé.")

    name, dest = None, None
    if file is not None:
        name, dest, _ = store_upload(file, {".pdf"}, "Chỉ nhận tệp PDF. Với trang web, hãy dán link.")
    try:
        if dest:
            content = dest.read_bytes()
            if b"%PDF-" not in content[:1024]:
                raise HTTPException(status_code=422, detail="Tệp này không phải PDF")
            key = hashlib.sha256(content).hexdigest()
        else:
            key = hashlib.sha256(normalize_url(source_url).encode("utf-8")).hexdigest()
            known = next((s for s in db.query(Scholarship) if s.official_url and normalize_url(s.official_url) == normalize_url(source_url)), None)
            if known:
                raise HTTPException(status_code=409, detail=f"Học bổng này đã có trên trang: {known.name}")
        if db.query(ScholarshipSubmission).filter(ScholarshipSubmission.source_key == key, ScholarshipSubmission.status != "failed").first():
            raise HTTPException(status_code=409, detail="Học bổng này đã được gửi trước đó, cảm ơn bạn")
        row_id = uuid4()
        row = ScholarshipSubmission(id=row_id, profile_id=profile_id, source_url=source_url, storage_path=str(dest) if dest else None, source_key=key,
                                    title=(name or source_url)[:255], draft_id=f"sv-{row_id.hex[:12]}", status="queued", message="")
        db.add(row)
        db.commit()
    except Exception:
        db.rollback()
        if dest:
            dest.unlink(missing_ok=True)
        raise
    db.refresh(row)
    enqueue(row.id)
    return row
