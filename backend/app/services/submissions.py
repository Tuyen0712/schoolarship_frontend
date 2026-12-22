"""Scholarships suggested by students: run the extraction tool in the background, then wait for an admin.

Nothing here publishes a scholarship. The admin approves the draft in the agents project and imports it as usual.
"""

import json
import logging
import os
from pathlib import Path
from queue import Queue
import re
import subprocess
import sys
from threading import Lock, Thread
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from uuid import UUID, uuid5

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.import_scholarships import NAMESPACE
from app.models import Scholarship, ScholarshipSubmission

logger = logging.getLogger(__name__)
SOURCE_ERROR = 3  # Exit code of scholarship_admin when the page or file itself cannot be read.
_queue: "Queue[UUID]" = Queue()
_start = Lock()
_worker: Optional[Thread] = None


def normalize_url(url: str) -> str:
    """The same page shared with another tracking code counts as the same page."""
    parts = urlsplit(url.strip())
    host = (parts.hostname or "").lower().removeprefix("www.") + (f":{parts.port}" if parts.port else "")
    query = urlencode(sorted((key, value) for key, value in parse_qsl(parts.query) if not key.lower().startswith(("utm_", "fbclid", "gclid"))))
    return urlunsplit(("https", host, parts.path.rstrip("/"), query, ""))


def agents_python() -> Path:
    if settings.agents_python:
        return Path(settings.agents_python)
    return Path(settings.agents_dir) / ".venv" / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")


def draft_path(draft_id: str) -> Path:
    return Path(settings.agents_dir) / "data" / "catalog" / "drafts" / draft_id / "draft.json"


def read_draft(draft_id: str) -> Optional[Dict[str, Any]]:
    try:
        return json.loads(draft_path(draft_id).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return None


def command(row: ScholarshipSubmission) -> List[str]:
    # "--name=value" keeps a value that starts with "-" from being read as another option. No shell is involved.
    source = [f"--url={row.source_url}"] if not row.storage_path else [f"--file={row.storage_path}", *([f"--source-url={row.source_url}"] if row.source_url else [])]
    # Only a student's suggestion needs the source checked by hand; the admin chose the source.
    return [str(agents_python()), "-m", "scholarship_admin", "add", *source, f"--id={row.draft_id}", *([] if row.added_by_admin else ["--submitted"]), "--replace"]


def extract(row: ScholarshipSubmission) -> tuple:
    """Return the new status and the message for the student."""
    if read_draft(row.draft_id):  # Finished just before the server was restarted.
        return "awaiting_review", ""
    if not agents_python().is_file():
        logger.error("Extraction tool not found: %s. Check AGENTS_DIR and AGENTS_PYTHON", agents_python())
        return "needs_admin", ""
    env = {key: value for key, value in os.environ.items() if key not in {"PYTHONPATH", "PYTHONHOME", "DATABASE_URL"}}
    log = log_path(row.draft_id)
    log.parent.mkdir(parents=True, exist_ok=True)
    minutes = settings.extraction_timeout_minutes
    # The tool's output goes to a file as it is written, so the admin page can show the step it is on.
    with log.open("w", encoding="utf-8") as out:
        try:
            child = subprocess.Popen(command(row), cwd=settings.agents_dir, env={**env, "PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1"},
                                     stdin=subprocess.DEVNULL, stdout=out, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
                                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except OSError as exc:
            out.write(f"{STOP_MARK} Không chạy được công cụ trích xuất: {type(exc).__name__}\n")
            logger.error("Extraction of %s could not start: %s", row.draft_id, exc)
            return "needs_admin", ""
        try:
            code = child.wait(timeout=minutes * 60)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait()
            out.write(f"{STOP_MARK} Dừng vì đã chạy quá {minutes} phút (EXTRACTION_TIMEOUT_MINUTES trong backend/.env).\n")
            logger.error("Extraction of %s stopped after %s minutes", row.draft_id, minutes)
            return "needs_admin", ""
        if code == 0 and read_draft(row.draft_id):
            return "awaiting_review", ""
        out.write(f"{STOP_MARK} Công cụ trích xuất dừng với mã {code}.\n")
    lines = log_lines(row.draft_id)
    logger.error("Extraction of %s failed (%s): %s", row.draft_id, code, "\n".join(lines[-20:]))
    if code == SOURCE_ERROR:
        said = [line for line in lines if not line.startswith(STOP_MARK)]
        reason = re.sub(r"^Lỗi:\s*", "", said[-1] if said else "")
        return "failed", reason.partition(" Hãy mở trang, chép")[0][:400]
    return "needs_admin", ""


STOP_MARK = "[ScholarLens]"


def log_path(draft_id: str) -> Path:
    return Path(settings.upload_dir) / "extraction_logs" / f"{Path(draft_id).name}.log"


def log_lines(draft_id: str) -> List[str]:
    path = log_path(draft_id)
    try:
        return [line.rstrip() for line in path.read_text(encoding="utf-8", errors="replace").splitlines() if line.strip()]
    except OSError:
        return []


def progress(draft_id: str) -> Optional[Dict[str, Any]]:
    """What the tool last said: the step it is on, the latest line (a wait for the model, say), and when."""
    path = log_path(draft_id)
    lines = log_lines(draft_id)
    if not lines:
        return None
    steps = [line.strip() for line in lines if line.startswith("  ") and not line.startswith("    ")]
    stopped = next((line[len(STOP_MARK):].strip() for line in reversed(lines) if line.startswith(STOP_MARK)), None)
    errors = [line.strip() for line in lines if line.strip().startswith(("Lỗi", "Traceback", "openai.", "Error")) or "Error:" in line]
    try:
        updated = path.stat().st_mtime
    except OSError:
        updated = None
    return {"step": (steps[-1] if steps else lines[0].strip()).rstrip("."), "last": lines[-1].strip(), "stopped": stopped,
            "error": errors[-1][:400] if errors else None, "updated_at": updated, "tail": lines[-12:]}


def process(submission_id: UUID) -> None:
    with SessionLocal() as db:
        row = db.get(ScholarshipSubmission, submission_id)
        if row is None or row.status not in {"queued", "processing"}:
            return
        row.status = "processing"
        db.commit()
        db.refresh(row)
        db.expunge(row)
    status, message = extract(row)
    with SessionLocal() as db:
        saved = db.get(ScholarshipSubmission, submission_id)
        if saved:
            saved.status, saved.message = status, message
            db.commit()


def _work() -> None:
    while True:
        submission_id = _queue.get()
        try:
            process(submission_id)
        except Exception:
            logger.exception("Submission %s was not processed", submission_id)


def enqueue(submission_id: UUID) -> None:
    """One at a time, to stay within the limits of the language model."""
    global _worker
    with _start:
        if _worker is None or not _worker.is_alive():
            _worker = Thread(target=_work, name="submissions", daemon=True)
            _worker.start()
    _queue.put(submission_id)


def resume() -> None:
    """Continue what was waiting when the server stopped."""
    try:
        with SessionLocal() as db:
            waiting = [row_id for (row_id,) in db.query(ScholarshipSubmission.id).filter(
                ScholarshipSubmission.status.in_(("queued", "processing"))).order_by(ScholarshipSubmission.created_at)]
    except SQLAlchemyError as exc:
        logger.warning("Submissions are not available yet (%s). Run: python -m app.migrate", type(exc).__name__)
        return
    for submission_id in waiting:
        enqueue(submission_id)


def refresh_decisions(db: Session, rows: List[ScholarshipSubmission]) -> None:
    """Copy the admin's decision from the draft. "approved" is shown as published only once it is in the database."""
    for row in rows:
        if row.status not in {"awaiting_review", "needs_admin", "approved", "rejected", "published"}:
            continue
        draft = read_draft(row.draft_id) or {}
        published = db.get(Scholarship, uuid5(NAMESPACE, row.draft_id))
        if published:
            row.status, row.message, row.scholarship_id = "published", "", published.id
        elif draft.get("status") == "rejected":
            row.status, row.message, row.scholarship_id = "rejected", str(draft.get("reject_reason") or "")[:400], None
        elif draft:
            row.status, row.message, row.scholarship_id = "approved" if draft.get("status") == "approved" else "awaiting_review", "", None
        elif row.status != "needs_admin":
            row.status, row.scholarship_id = "awaiting_review", None
        name = (draft.get("admin_fields") or {}).get("name") or ((draft.get("scholarship") or {}).get("name") or {}).get("value")
        if name:
            row.title = str(name)[:255]
    db.commit()
