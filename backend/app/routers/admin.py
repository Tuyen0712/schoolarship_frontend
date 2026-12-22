"""Admin page: review drafts, correct them, approve or reject them. Only admin accounts reach these routes (see main.py)."""

from datetime import datetime
import hashlib
import re
from typing import List, Literal, Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import admin_account
from app.models import ScholarshipSubmission, UserAccount
from app.routers.submissions import _checked_url
from app.services import admin as service
from app.services.storage import store_upload
from app.services.submissions import enqueue, normalize_url

router = APIRouter(prefix="/api/v1/admin", tags=["Admin"])
RULE_ID = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}")  # Never starts with "-", so it cannot be read as an option.


class RuleChange(BaseModel):
    action: Literal["manual", "delete", "text"]
    text: Optional[str] = Field(default=None, max_length=250)


class Milestone(BaseModel):
    date: str
    title: str = Field(min_length=3, max_length=200)

    @field_validator("date")
    @classmethod
    def day_month_year(cls, value: str) -> str:
        datetime.strptime(value, "%d/%m/%Y")
        return value


class FieldChange(BaseModel):
    name: Optional[str] = Field(default=None, max_length=255)
    provider: Optional[str] = Field(default=None, max_length=255)
    country: Optional[str] = Field(default=None, max_length=120)
    deadline: Optional[str] = Field(default=None, max_length=10)
    level: List[Literal["bachelor", "master", "phd"]] = []
    funding: Optional[Literal["full", "partial"]] = None
    funding_value: Optional[str] = Field(default=None, max_length=120)
    region: Optional[str] = Field(default=None, max_length=80)
    milestones: Optional[List[Milestone]] = None  # None keeps the current list; [] is refused by the tool.


class Approval(BaseModel):
    accept_warnings: bool = False
    source_checked: bool = False


class Rejection(BaseModel):
    reason: str = Field(min_length=5, max_length=300)


def tool(action):
    """Turn a refusal of the tool into a message for the admin."""
    try:
        return action()
    except service.AdminToolError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/drafts")
def list_drafts(db: Session = Depends(get_db)):
    return tool(lambda: service.draft_list(db))


@router.get("/drafts/{draft_id}")
def show_draft(draft_id: str, db: Session = Depends(get_db)):
    return tool(lambda: service.draft_detail(db, draft_id))


@router.post("/drafts/{draft_id}/rules/{rule_id}")
def change_rule(draft_id: str, rule_id: str, change: RuleChange, account: UserAccount = Depends(admin_account), db: Session = Depends(get_db)):
    if change.action == "text" and not (change.text or "").strip():
        raise HTTPException(status_code=422, detail="Hãy nhập câu hiện cho sinh viên")
    option = {"manual": ["--manual"], "delete": ["--delete"], "text": [f"--text={change.text}"]}[change.action]
    if not RULE_ID.fullmatch(rule_id):
        raise HTTPException(status_code=422, detail="Mã luật không hợp lệ")
    tool(lambda: service.run_tool("rule", service.checked_id(draft_id), rule_id, *option))
    service.record(db, account, draft_id, f"rule:{change.action}", rule_id + (f": {change.text}" if change.text else ""))
    return tool(lambda: service.draft_detail(db, draft_id))


@router.post("/drafts/{draft_id}/fields")
def set_fields(draft_id: str, change: FieldChange, account: UserAccount = Depends(admin_account), db: Session = Depends(get_db)):
    options = [f"--{name.replace('_', '-')}={value.strip()}" for name, value in
               (("name", change.name), ("provider", change.provider), ("country", change.country), ("deadline", change.deadline),
                ("funding_value", change.funding_value), ("region", change.region)) if value and value.strip()]
    options += ([f"--level={','.join(change.level)}"] if change.level else []) + ([f"--funding={change.funding}"] if change.funding else [])
    options += [f"--milestone={item.date}={item.title.strip()}" for item in change.milestones or []]
    if not options:
        raise HTTPException(status_code=422, detail="Chưa có gì để lưu")
    tool(lambda: service.run_tool("set", service.checked_id(draft_id), *options))
    service.record(db, account, draft_id, "set", "; ".join(options))
    return tool(lambda: service.draft_detail(db, draft_id))


@router.post("/drafts/{draft_id}/approve")
def approve(draft_id: str, choice: Approval, account: UserAccount = Depends(admin_account), db: Session = Depends(get_db)):
    problem = service.website_problem(service.checked_id(draft_id))
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    options = [f"--by={account.email}", *(["--accept-warnings"] if choice.accept_warnings else []), *(["--source-checked"] if choice.source_checked else [])]
    tool(lambda: service.run_tool("approve", service.checked_id(draft_id), *options))
    published = tool(lambda: service.publish(db, draft_id))
    service.record(db, account, draft_id, "approve", published + ("; đã đọc điểm cần xem" if choice.accept_warnings else "")
                   + ("; đã kiểm tra nguồn" if choice.source_checked else ""))
    return tool(lambda: service.draft_detail(db, draft_id))


@router.post("/drafts/{draft_id}/reject")
def reject(draft_id: str, choice: Rejection, account: UserAccount = Depends(admin_account), db: Session = Depends(get_db)):
    tool(lambda: service.run_tool("reject", service.checked_id(draft_id), f"--reason={choice.reason}"))
    removed = service.unpublish(db, draft_id)
    service.record(db, account, draft_id, "reject", choice.reason + ("; đã gỡ khỏi website" if removed else ""))
    return tool(lambda: service.draft_detail(db, draft_id))


@router.post("/drafts/{draft_id}/retry")
def retry(draft_id: str, account: UserAccount = Depends(admin_account), db: Session = Depends(get_db)):
    """Read the source again after the tool stopped, for instance when the model was too busy."""
    row = db.query(ScholarshipSubmission).filter(ScholarshipSubmission.draft_id == service.checked_id(draft_id)).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy học bổng này")
    if row.status not in {"needs_admin", "failed"}:
        raise HTTPException(status_code=409, detail="Chỉ chạy lại được học bổng đã dừng vì lỗi")
    row.status, row.message = "queued", ""
    db.commit()
    service.record(db, account, row.draft_id, "retry", "")
    enqueue(row.id)
    return {"id": row.draft_id}


@router.post("/drafts", status_code=201)
def add_scholarship(url: str = Form(default=""), file: Optional[UploadFile] = File(default=None),
                    account: UserAccount = Depends(admin_account), db: Session = Depends(get_db)):
    """Read a link or a PDF in the background, like a student's suggestion but without the source check."""
    if not url.strip() and file is None:
        raise HTTPException(status_code=422, detail="Hãy dán link hoặc chọn tệp PDF")
    source_url = _checked_url(url) if url.strip() else None
    name, dest = None, None
    if file is not None:
        name, dest, _ = store_upload(file, {".pdf"}, "Chỉ nhận tệp PDF. Với trang web, hãy dán link.")
    try:
        if dest and b"%PDF-" not in dest.read_bytes()[:1024]:
            raise HTTPException(status_code=422, detail="Tệp này không phải PDF")
        key = hashlib.sha256(dest.read_bytes() if dest else normalize_url(source_url).encode("utf-8")).hexdigest()
        row_id = uuid4()
        row = ScholarshipSubmission(id=row_id, profile_id=account.profile_id, source_url=source_url, storage_path=str(dest) if dest else None,
                                    source_key=key, title=(name or source_url)[:255], draft_id=f"qt-{row_id.hex[:12]}", status="queued", message="",
                                    added_by_admin=True)
        db.add(row)
        db.commit()
    except Exception:
        db.rollback()
        if dest:
            dest.unlink(missing_ok=True)
        raise
    service.record(db, account, row.draft_id, "add", source_url or name or "")
    enqueue(row_id)
    return {"id": row.draft_id}
