from datetime import datetime, timezone
from pathlib import Path
from typing import Union
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Document, StudentProfile
from app.schemas import CertificateConfirmation, TranscriptConfirmation
from app.services.certificate_ocr import extract_certificate_fields
from app.services.evidence import REVIEWED_CATEGORIES, apply_to_profile, check_document, require_usable, same_person, withdraw_evidence
from app.services.transcript_ocr import extract_transcript


def locked_document(db: Session, document_id: UUID) -> Document:
    doc = db.query(Document).filter(Document.id == document_id).populate_existing().with_for_update().first()
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")
    return doc


def ensure_idle(doc: Document):
    result = doc.ocr_result or {}
    if result.get("status") == "processing":
        try:
            started = datetime.fromisoformat(result["started_at"])
            if (datetime.now(timezone.utc) - started).total_seconds() < 90:
                raise HTTPException(status_code=409, detail="Tài liệu đang được đọc. Vui lòng đợi rồi tải lại dữ liệu.")
        except (KeyError, ValueError, TypeError):
            pass


def scan_document(db: Session, document_id: UUID) -> Document:
    doc = locked_document(db, document_id)
    if doc.category not in REVIEWED_CATEGORIES:
        raise HTTPException(status_code=422, detail="Chỉ đọc tự động bảng điểm và chứng chỉ")
    ensure_idle(doc)
    if not doc.storage_path:
        raise HTTPException(status_code=404, detail="Tài liệu mẫu không có tệp gốc. Vui lòng tải tài liệu của bạn lên.")
    path = Path(doc.storage_path).resolve()
    if not path.is_relative_to(Path(settings.upload_dir).resolve()) or not path.is_file():
        raise HTTPException(status_code=404, detail="Không tìm thấy tệp gốc. Vui lòng tải lại tài liệu.")
    run_id = str(uuid4())
    started_at = datetime.now(timezone.utc).isoformat()
    withdraw_evidence(db, doc)
    doc.ocr_result = {"status": "processing", "run_id": run_id, "started_at": started_at}
    doc.scan_status = "scanning"
    doc.confidence = 0
    doc.extracted_summary = "Đang đọc tài liệu; chưa có dữ liệu được xác nhận."
    doc.extracted_quote = None
    db.commit()

    result = extract_transcript(path, extract_certificate_fields) if doc.category == "Chứng chỉ" else extract_transcript(path)
    db.expire_all()
    doc = locked_document(db, document_id)
    # Never let a stale worker overwrite a newer upload or scan.
    if (doc.ocr_result or {}).get("run_id") != run_id:
        return doc
    name, profile = (result.get("fields") or {}).get("full_name"), db.get(StudentProfile, doc.profile_id)
    if name and not same_person(name, profile.full_name):
        result["warnings"] = [f"Tên đọc được là \"{name}\", khác tên trong hồ sơ là \"{profile.full_name}\". Nếu tên đọc sai, hãy sửa theo bản gốc.", *result["warnings"]]
    doc.ocr_result = {**result, "run_id": run_id, "started_at": started_at}
    doc.scan_status = "needs_review"
    doc.confidence = result.get("confidence", 0)
    doc.extracted_summary = result["message"]
    db.commit()
    db.refresh(doc)
    return doc


def confirm_document(db: Session, document_id: UUID, payload: Union[TranscriptConfirmation, CertificateConfirmation]) -> Document:
    is_transcript = isinstance(payload, TranscriptConfirmation)
    doc = locked_document(db, document_id)
    result, fields = doc.ocr_result or {}, payload.fields.model_dump(mode="json")
    if doc.category != ("Bảng điểm" if is_transcript else "Chứng chỉ") or result.get("status") not in {"awaiting_review", "confirmed"}:
        raise HTTPException(status_code=409, detail="Chỉ xác nhận sau khi OCR hoàn tất và ảnh đủ rõ. Hãy quét hoặc tải lại ảnh.")
    if result.get("run_id") != str(payload.run_id):
        raise HTTPException(status_code=409, detail="Tệp hoặc kết quả OCR đã thay đổi. Hãy tải lại và kiểm tra kết quả mới.")
    if result.get("status") == "confirmed":
        if result.get("reviewed_fields") == fields:
            return doc
        raise HTTPException(status_code=409, detail="Kết quả đã xác nhận. Hãy quét lại nếu cần sửa thông tin.")
    profile = db.query(StudentProfile).filter(StudentProfile.id == doc.profile_id).with_for_update().first()
    if not profile:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ")
    checks = check_document(doc.category, fields, result.get("raw_text", ""), profile, read_name=(result.get("fields") or {}).get("full_name") or "")
    require_usable(checks)
    doc.ocr_result = {**result, "status": "confirmed", "reviewed_fields": fields, "checks": checks,
                      # "matched": all values were found in the file. "self_declared": the student typed something the scan does not show.
                      "evidence_level": "matched" if all(item["ok"] for item in checks) else "self_declared",
                      "confirmed_at": datetime.now(timezone.utc).isoformat(),
                      "confirmed_by_profile_id": str(doc.profile_id)}
    doc.scan_status = "verified"
    if is_transcript:
        content = f"{fields['university']}; GPA {fields['gpa']:g}/{fields['gpa_scale']:g}"
    elif fields["certificate_type"] == "Khác":
        content = f"{fields['title']} ({fields['organization']})"
    else:
        content = f"{fields['certificate_type']} {fields['overall']:g}"
    doc.extracted_summary = f"Người dùng đã kiểm tra: {fields['full_name']} — {content}."
    doc.extracted_quote = None
    db.commit()
    db.refresh(doc)
    return doc


def apply_document(db: Session, document_id: UUID, part: str) -> Document:
    """The student chose to use the value of the document instead of the declared one, or to add something new."""
    doc = locked_document(db, document_id)
    result = doc.ocr_result or {}
    if result.get("status") != "confirmed" or not result.get("reviewed_fields"):
        raise HTTPException(status_code=409, detail="Hãy kiểm tra và xác nhận tài liệu trước")
    profile = db.query(StudentProfile).filter(StudentProfile.id == doc.profile_id).with_for_update().first()
    # The name in the profile or the validity of a test may have changed since the document was confirmed.
    require_usable(check_document(doc.category, result["reviewed_fields"], result.get("raw_text", ""), profile,
                                  read_name=(result.get("fields") or {}).get("full_name") or ""))
    applied = apply_to_profile(db, doc, part, profile)
    if applied:
        doc.ocr_result = {**result, **applied}
    db.commit()
    db.refresh(doc)
    return doc
