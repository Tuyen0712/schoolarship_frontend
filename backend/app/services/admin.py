"""The admin page. Every check and change goes through the agents project's own tool (scholarship_admin),
so the page and the command line can never disagree about what may be approved.
"""

import json
import os
from pathlib import Path
import re
import subprocess
from typing import Any, Dict, List, Optional
from uuid import uuid5

from sqlalchemy.orm import Session

from app.config import settings
from app.import_scholarships import NAMESPACE, ImportProblem, prepare, run as import_records
from app.models import AdminAction, Scholarship, ScholarshipSubmission, UserAccount
from app.services.submissions import agents_python, progress, read_draft, refresh_decisions

DRAFT_ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,79}")
# Waiting, reading or failed suggestions have no draft yet; their state comes from the submission.
WAITING = {"queued": "reading", "processing": "reading", "failed": "failed", "needs_admin": "error"}


class AdminToolError(ValueError):
    """The tool refused or failed; the message is the tool's own and is shown to the admin."""


def checked_id(draft_id: str) -> str:
    if not DRAFT_ID.fullmatch(draft_id):
        raise AdminToolError("Mã bản nháp không hợp lệ")
    return draft_id


def run_tool(*arguments: str, timeout: int = 180) -> str:
    """Run python -m scholarship_admin with these arguments. No shell is involved."""
    if not agents_python().is_file():
        raise AdminToolError(f"Không tìm thấy công cụ trích xuất: {agents_python()}. Kiểm tra AGENTS_DIR và AGENTS_PYTHON trong backend/.env")
    env = {key: value for key, value in os.environ.items() if key not in {"PYTHONPATH", "PYTHONHOME", "DATABASE_URL"}}
    try:
        done = subprocess.run([str(agents_python()), "-m", "scholarship_admin", *arguments], cwd=settings.agents_dir, env={**env, "PYTHONUTF8": "1"},
                              stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout,
                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except subprocess.TimeoutExpired as exc:
        raise AdminToolError("Công cụ trích xuất chạy quá lâu, hãy thử lại") from exc
    except OSError as exc:
        raise AdminToolError(f"Không chạy được công cụ trích xuất: {type(exc).__name__}") from exc
    if done.returncode != 0:
        message = done.stderr.strip() or done.stdout.strip() or f"mã lỗi {done.returncode}"
        raise AdminToolError(re.sub(r"^Lỗi:\s*", "", message)[-1500:])
    return done.stdout


def draft_list(db: Session) -> List[Dict[str, Any]]:
    """Drafts on disk and suggestions still being read, newest first."""
    drafts = {row["id"]: row for row in json.loads(run_tool("list", "--json") or "[]")}
    submissions = db.query(ScholarshipSubmission).order_by(ScholarshipSubmission.created_at.desc()).limit(300).all()
    refresh_decisions(db, submissions)
    emails = dict(db.query(UserAccount.profile_id, UserAccount.email).filter(
        UserAccount.profile_id.in_({row.profile_id for row in submissions})).all()) if submissions else {}
    items: List[Dict[str, Any]] = []
    for row in submissions:
        draft = drafts.pop(row.draft_id, None)
        items.append({
            **(draft or {"id": row.draft_id, "name": None, "location": row.source_url or Path(row.storage_path or "").name, "published": False,
                         "trust_level": None, "trust_label": None, "errors": 0, "warnings": 0}),
            "state": WAITING.get(row.status) or (draft or {}).get("status") or row.status,
            "title": row.title, "message": row.message, "submitted_at": row.created_at.isoformat() if row.created_at else None,
            "submitter": emails.get(row.profile_id, ""), "by_admin": row.added_by_admin,
            # Only while reading or after it stopped: the step the tool was on, so "slow" and "stuck" can be told apart.
            "progress": progress(row.draft_id) if row.status in {"queued", "processing", "needs_admin", "failed"} else None,
        })
    for draft in drafts.values():  # Added with the command line: no submission row.
        items.append({**draft, "state": draft["status"], "title": draft.get("name") or draft["id"], "message": draft.get("error", ""),
                      "submitted_at": draft.get("created_at"), "submitter": "", "by_admin": True})
    return sorted(items, key=lambda item: item.get("submitted_at") or "", reverse=True)


def draft_detail(db: Session, draft_id: str) -> Dict[str, Any]:
    view = json.loads(run_tool("export", checked_id(draft_id)))
    row = db.query(ScholarshipSubmission).filter(ScholarshipSubmission.draft_id == draft_id).first()
    submitter = db.query(UserAccount.email).filter(UserAccount.profile_id == row.profile_id).scalar() if row else None
    view["submitter"] = submitter or ""
    view["history"] = [{"at": item.created_at.isoformat(), "by": item.account_email, "action": item.action, "detail": item.detail}
                       for item in db.query(AdminAction).filter(AdminAction.draft_id == draft_id).order_by(AdminAction.created_at.desc()).limit(100)]
    return view


def record(db: Session, account: UserAccount, draft_id: str, action: str, detail: str = "") -> None:
    db.add(AdminAction(account_id=account.id, account_email=account.email, draft_id=draft_id, action=action, detail=detail[:2000]))
    db.commit()


def approved_record(draft_id: str) -> Optional[Dict[str, Any]]:
    path = Path(settings.agents_dir) / "data" / "catalog" / "approved.json"
    records = json.loads(path.read_text(encoding="utf-8-sig")) if path.exists() else []
    return next((item for item in records if item["id"] == draft_id), None)


# What the website calls each field the import needs, so the message matches the form on the admin page.
FIELD_LABELS = {"hạn nộp": "Hạn nộp", "loại tài trợ": "Loại tài trợ", "bậc học": "Bậc học", "tên": "Tên học bổng", "đơn vị": "Đơn vị cấp", "quốc gia": "Quốc gia"}


def website_problem(draft_id: str) -> Optional[str]:
    """Why this draft could not be shown to students yet, checked BEFORE the tool approves it,
    so an approval never ends up in approved.json without reaching the website."""
    draft = read_draft(draft_id)
    if not draft or not draft.get("extraction"):
        return None  # The tool itself will say what is wrong.
    extraction = draft["extraction"]
    record = {"id": draft_id, "approved_at": "", "approved_by": "", "source": draft["source"], "scholarship": draft.get("scholarship") or {},
              "rules": extraction.get("rules", []), "groups": extraction.get("groups", []), "root_group": extraction.get("root_group"),
              "admin_fields": draft.get("admin_fields", {}), "short_texts": draft.get("short_texts", {}),
              "quote_translations": draft.get("quote_translations", {}), "milestones": draft.get("milestones", [])}
    try:
        prepare(record)
    except ImportProblem as exc:
        text = re.sub(r"\s*\(--[^)]*\)", "", str(exc))
        if text.startswith("còn thiếu "):
            names = [FIELD_LABELS.get(name.strip(), name.strip()) for name in text[len("còn thiếu "):].split(",")]
            return ("Chưa duyệt: học bổng sẽ không hiện cho sinh viên vì còn thiếu " + ", ".join(f"“{name}”" for name in names)
                    + ". Hãy điền ở mục “Thông tin nguồn không có” phía trên, bấm Lưu, rồi duyệt lại.")
        return "Chưa duyệt: học bổng chưa đưa lên website được. " + text
    except (KeyError, TypeError, ValueError):
        return None  # Let the tool and the import report it as before.
    return None


def publish(db: Session, draft_id: str) -> str:
    """Put the approved version on the website at once, as python -m app.import_scholarships would."""
    record_ = approved_record(draft_id)
    if record_ is None:
        raise AdminToolError("Đã duyệt nhưng không thấy trong approved.json")
    lines, problems = import_records(db, [record_], check_only=False, remove_missing=False)
    if problems:
        db.rollback()
        raise AdminToolError("Đã duyệt trong công cụ nhưng chưa đưa lên website: " + next(line for line in lines if line.startswith(draft_id)))
    db.commit()
    return next((line for line in lines if line.startswith(draft_id)), "")


def unpublish(db: Session, draft_id: str) -> bool:
    row = db.get(Scholarship, uuid5(NAMESPACE, draft_id))
    if row is None or row.rule_set is None:
        return False
    db.delete(row)
    db.commit()
    return True
