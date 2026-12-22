import os
import re
import shutil
from pathlib import Path
from typing import List, Optional, Tuple
from uuid import UUID, uuid4

from fastapi import UploadFile
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.models import Document, DocumentScholarshipLink
from app.schemas import DocumentCategory, DocumentOut, DocumentUpdate
from app.services.evidence import REVIEWED_CATEGORIES
from app.services.student_service import ResourceNotFoundError


def _extract_summary_and_quote(text: str, category: str, doc_name: str) -> Tuple[str, str, int]:
    """Trích xuất tóm tắt ngắn và Evidence Quote từ văn bản thô.

    Hàm thuần túy (dễ unit test, dễ thay thế bằng LLM/OCR thật sau này).
    """
    cleaned = re.sub(r"\s+", " ", (text or "")).strip()
    if not cleaned:
        return (
            f"Đã ghi nhận tài liệu {doc_name} ({category}). Chưa có văn bản thô để trích xuất.",
            f"Document indexed without raw text — category: {category}.",
            85,
        )

    # Tìm câu chứa chỉ số học thuật (GPA, IELTS, GRE, research, publication)
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
    keywords = ("gpa", "cgpa", "ielts", "toefl", "gre", "research", "ieee", "honours", "excellent")
    best_quote = next(
        (s for s in sentences if any(k in s.lower() for k in keywords)),
        sentences[0],
    )
    if len(best_quote) > 220:
        best_quote = best_quote[:217].rstrip() + "..."

    summary = (
        f"Đã trích xuất từ {doc_name} ({category}, {len(cleaned.split())} từ). "
        f"Điểm nổi bật: {best_quote}"
    )
    confidence = 96 if any(k in best_quote.lower() for k in keywords) else 90
    return summary, best_quote, confidence


def to_document_out(doc: Document) -> DocumentOut:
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


def list_documents(
    db: Session,
    student_id: UUID,
    category: Optional[DocumentCategory] = None,
) -> List[DocumentOut]:
    q = (
        db.query(Document)
        .options(selectinload(Document.scholarship_links))
        .filter(Document.profile_id == student_id)
    )
    if category:
        q = q.filter(Document.category == category)
    return [to_document_out(d) for d in q.order_by(Document.uploaded_at.desc()).all()]


def ingest_document(
    db: Session,
    text: str,
    *,
    student_id: UUID,
    name: str = "ingested_document.txt",
    category: DocumentCategory = "Khác",
    mime_type: str = "text/plain",
    size_bytes: Optional[int] = None,
    storage_path: Optional[str] = None,
    linked_scholarship_ids: Optional[List[UUID]] = None,
) -> DocumentOut:
    """Nạp và trích xuất tài liệu từ văn bản thô (dùng chung cho UI & pipeline).

    Không phụ thuộc FastAPI `UploadFile` nên dễ gọi từ script/batch/AI agent và dễ viết unit test.
    """
    summary, quote, confidence = _extract_summary_and_quote(text, category, name)
    computed_size = size_bytes if size_bytes is not None else len(text.encode("utf-8"))

    doc = Document(
        profile_id=student_id,
        name=name,
        category=category,
        storage_path=storage_path,
        size_bytes=computed_size,
        mime_type=mime_type,
        scan_status="verified" if confidence >= 90 and category not in REVIEWED_CATEGORIES else "needs_review",
        confidence=confidence,
        extracted_summary=summary,
        extracted_quote=quote,
    )
    db.add(doc)
    db.flush()

    for sid in linked_scholarship_ids or []:
        db.add(DocumentScholarshipLink(document_id=doc.id, scholarship_id=sid))

    db.commit()
    db.refresh(doc)
    return to_document_out(doc)


def ingest_uploaded_file(
    db: Session,
    *,
    student_id: UUID,
    file: UploadFile,
    category: DocumentCategory,
    linked_scholarship_ids: Optional[List[UUID]] = None,
) -> DocumentOut:
    """Lưu file upload từ giao diện HTTP rồi chuyển qua `ingest_document()`."""
    os.makedirs(settings.upload_dir, exist_ok=True)
    safe_name = Path(file.filename or "document.pdf").name
    storage_key = f"{uuid4()}_{safe_name}"
    dest = Path(settings.upload_dir) / storage_key

    with dest.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    size_bytes = dest.stat().st_size
    extracted_text = ""
    if safe_name.lower().endswith((".txt", ".md", ".csv", ".json")):
        extracted_text = dest.read_text(encoding="utf-8", errors="ignore")

    return ingest_document(
        db,
        extracted_text,
        student_id=student_id,
        name=safe_name,
        category=category,
        mime_type=file.content_type or "application/pdf",
        size_bytes=size_bytes,
        storage_path=str(dest),
        linked_scholarship_ids=linked_scholarship_ids,
    )


def update_document(db: Session, document_id: UUID, payload: DocumentUpdate) -> DocumentOut:
    doc = (
        db.query(Document)
        .options(selectinload(Document.scholarship_links))
        .filter(Document.id == document_id)
        .first()
    )
    if not doc:
        raise ResourceNotFoundError(f"Không tìm thấy tài liệu: {document_id}")

    data = payload.model_dump(exclude_unset=True)
    if doc.category in REVIEWED_CATEGORIES or data.get("category") in REVIEWED_CATEGORIES:
        raise ValueError("Bảng điểm và chứng chỉ phải dùng luồng OCR và xác nhận riêng")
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
    return to_document_out(doc)


def delete_document(db: Session, document_id: UUID) -> None:
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise ResourceNotFoundError(f"Không tìm thấy tài liệu: {document_id}")
    if doc.storage_path and Path(doc.storage_path).exists():
        Path(doc.storage_path).unlink(missing_ok=True)
    db.delete(doc)
    db.commit()
