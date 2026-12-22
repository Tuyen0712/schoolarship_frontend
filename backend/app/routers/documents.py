import json
from pathlib import Path
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.database import get_db
from app.dependencies import current_profile_id, own_document
from app.models import Document, DocumentScholarshipLink, Scholarship, StudentProfile
from app.schemas import CertificateConfirmation, DocumentApply, DocumentCategory, DocumentOut, DocumentUpdate, TranscriptConfirmation
from app.services.document_review import apply_document, confirm_document, ensure_idle, locked_document, scan_document
from app.services.evidence import REVIEWED_CATEGORIES, withdraw_evidence
from app.services.storage import store_upload

router = APIRouter(prefix="/api/v1/documents", tags=["Documents"])


def _store_upload(file: UploadFile):
    return store_upload(file, {".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg"}, "Chỉ hỗ trợ PDF, DOC, DOCX, PNG và JPG")


def _to_doc_out(doc: Document) -> DocumentOut:
    return DocumentOut(
        id=doc.id,
        profile_id=doc.profile_id,
        name=doc.name,
        category=doc.category,
        size_bytes=doc.size_bytes,
        mime_type=doc.mime_type,
        scan_status=doc.scan_status,
        confidence=doc.confidence,
        extracted_summary=doc.extracted_summary,
        extracted_quote=doc.extracted_quote,
        ocr_result=doc.ocr_result or {},
        linked_scholarship_ids=[lnk.scholarship_id for lnk in doc.scholarship_links],
        uploaded_at=doc.uploaded_at,
    )


@router.get("", response_model=List[DocumentOut])
def list_documents(
    category: Optional[DocumentCategory] = None,
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    q = (
        db.query(Document)
        .options(selectinload(Document.scholarship_links))
        .filter(Document.profile_id == profile_id)
    )
    if category:
        q = q.filter(Document.category == category)
    docs = q.order_by(Document.uploaded_at.desc()).all()
    return [_to_doc_out(d) for d in docs]


@router.post("/upload", response_model=DocumentOut, status_code=201)
def upload_document(
    file: UploadFile = File(...),
    category: DocumentCategory = Form(...),
    linked_scholarship_ids: str = Form(default="[]"),
    profile_id: UUID = Depends(current_profile_id),
    db: Session = Depends(get_db),
):
    if not db.get(StudentProfile, profile_id):
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")
    try:
        raw_links = json.loads(linked_scholarship_ids)
        if not isinstance(raw_links, list):
            raise ValueError("Expected an array")
        parsed_links = list(dict.fromkeys(UUID(str(item)) for item in raw_links))
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail="Danh sách học bổng liên kết không hợp lệ")
    if parsed_links and db.query(Scholarship).filter(Scholarship.id.in_(parsed_links)).count() != len(parsed_links):
        raise HTTPException(status_code=404, detail="Không tìm thấy học bổng liên kết")

    safe_name, dest, size_bytes = _store_upload(file)

    doc = Document(
        profile_id=profile_id,
        name=safe_name,
        category=category,
        storage_path=str(dest),
        size_bytes=size_bytes,
        mime_type=file.content_type or "application/pdf",
        scan_status="needs_review",
        confidence=0,
        extracted_summary=f"Đã lưu tệp {safe_name}. Chưa trích xuất nội dung; cần kiểm tra thủ công.",
        extracted_quote=None,
    )
    try:
        db.add(doc)
        db.flush()
        for sid in parsed_links:
            db.add(DocumentScholarshipLink(document_id=doc.id, scholarship_id=sid))
        db.commit()
    except Exception:
        db.rollback()
        dest.unlink(missing_ok=True)
        raise
    db.refresh(doc)
    if doc.category in REVIEWED_CATEGORIES:
        doc = scan_document(db, doc.id)
    return _to_doc_out(doc)


@router.post("/{document_id}/ocr", response_model=DocumentOut, dependencies=[Depends(own_document)])
def run_ocr(document_id: UUID, db: Session = Depends(get_db)):
    return _to_doc_out(scan_document(db, document_id))


@router.post("/{document_id}/confirm-transcript", response_model=DocumentOut, dependencies=[Depends(own_document)])
def confirm_transcript(document_id: UUID, payload: TranscriptConfirmation, db: Session = Depends(get_db)):
    return _to_doc_out(confirm_document(db, document_id, payload))


@router.post("/{document_id}/confirm-certificate", response_model=DocumentOut, dependencies=[Depends(own_document)])
def confirm_certificate(document_id: UUID, payload: CertificateConfirmation, db: Session = Depends(get_db)):
    return _to_doc_out(confirm_document(db, document_id, payload))


@router.post("/{document_id}/apply", response_model=DocumentOut, dependencies=[Depends(own_document)])
def apply_to_profile(document_id: UUID, payload: DocumentApply, db: Session = Depends(get_db)):
    return _to_doc_out(apply_document(db, document_id, payload.part))


@router.post("/{document_id}/replace", response_model=DocumentOut, dependencies=[Depends(own_document)])
def replace_transcript(document_id: UUID, file: UploadFile = File(...), db: Session = Depends(get_db)):
    doc = locked_document(db, document_id)
    if doc.category not in REVIEWED_CATEGORIES:
        raise HTTPException(status_code=422, detail="Chỉ chụp lại được bảng điểm và chứng chỉ")
    ensure_idle(doc)
    name, dest, size = _store_upload(file)
    # Keep the document ID and scholarship links, but invalidate the old review.
    # Retain the old file on disk; it may still be read by a stale worker.
    try:
        withdraw_evidence(db, doc)
        doc.name = name
        doc.storage_path = str(dest)
        doc.size_bytes = size
        doc.mime_type = file.content_type or "application/octet-stream"
        doc.ocr_result = {}
        doc.scan_status = "needs_review"
        doc.confidence = 0
        doc.extracted_quote = None
        doc.extracted_summary = "Đã thay tệp. Đang chuẩn bị đọc lại."
        db.commit()
    except Exception:
        db.rollback()
        dest.unlink(missing_ok=True)
        raise
    return _to_doc_out(scan_document(db, document_id))


@router.get("/{document_id}/download", dependencies=[Depends(own_document)])
def download_document(document_id: UUID, db: Session = Depends(get_db)):
    doc = db.get(Document, document_id)
    if not doc or not doc.storage_path:
        raise HTTPException(status_code=404, detail="Không có tệp gốc cho tài liệu này")
    path = Path(doc.storage_path).resolve()
    if not path.is_relative_to(Path(settings.upload_dir).resolve()) or not path.is_file():
        raise HTTPException(status_code=404, detail="Không tìm thấy tệp gốc")
    return FileResponse(path, filename=doc.name, media_type="application/octet-stream")


@router.get("/{document_id}/preview", dependencies=[Depends(own_document)])
def preview_document(document_id: UUID, db: Session = Depends(get_db)):
    doc = db.get(Document, document_id)
    if not doc or not doc.storage_path:
        raise HTTPException(status_code=404, detail="Không có tệp gốc để xem")
    path = Path(doc.storage_path).resolve()
    types = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}
    if not path.is_relative_to(Path(settings.upload_dir).resolve()) or not path.is_file() or path.suffix.lower() not in types:
        raise HTTPException(status_code=404, detail="Không xem trước được tệp này")
    return FileResponse(path, filename=doc.name, media_type=types[path.suffix.lower()],
                        content_disposition_type="inline", headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"})


@router.patch("/{document_id}", response_model=DocumentOut, dependencies=[Depends(own_document)])
def update_document(
    document_id: UUID,
    payload: DocumentUpdate,
    db: Session = Depends(get_db),
):
    doc = (
        db.query(Document)
        .options(selectinload(Document.scholarship_links))
        .filter(Document.id == document_id)
        .with_for_update()
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")

    data = payload.model_dump(exclude_unset=True)
    if doc.category in REVIEWED_CATEGORIES or data.get("category") in REVIEWED_CATEGORIES:
        if data.get("category", doc.category) != doc.category:
            raise HTTPException(status_code=422, detail="Hãy tải tài liệu mới để đổi phân loại bảng điểm hoặc chứng chỉ")
        if any(key in data for key in ("confidence", "extracted_summary", "extracted_quote")) or data.get("scan_status") not in (None, "needs_review"):
            raise HTTPException(status_code=422, detail="Bảng điểm và chứng chỉ phải được xác nhận qua màn hình rà soát OCR")
        ensure_idle(doc)
        if data.get("scan_status") == "needs_review" and (doc.ocr_result or {}).get("status") == "confirmed":
            withdraw_evidence(db, doc)
            doc.ocr_result = {**doc.ocr_result, "status": "awaiting_review", "reviewed_fields": None, "confirmed_at": None,
                              "checks": [], "achievement_id": None}
    new_links = data.pop("linked_scholarship_ids", None)

    for field, value in data.items():
        setattr(doc, field, value)

    if new_links is not None:
        doc.scholarship_links.clear()
        db.flush()
        for sid in new_links:
            doc.scholarship_links.append(
                DocumentScholarshipLink(document_id=doc.id, scholarship_id=sid)
            )

    db.commit()
    db.refresh(doc)
    return _to_doc_out(doc)


@router.delete("/{document_id}", status_code=204, dependencies=[Depends(own_document)])
def delete_document(document_id: UUID, db: Session = Depends(get_db)):
    doc = locked_document(db, document_id)
    ensure_idle(doc)
    withdraw_evidence(db, doc)
    if doc.storage_path:
        path = Path(doc.storage_path).resolve()
        if path.is_relative_to(Path(settings.upload_dir).resolve()) and path.is_file():
            path.unlink(missing_ok=True)
    db.delete(doc)
    db.commit()
