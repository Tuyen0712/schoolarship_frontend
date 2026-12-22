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
TIMEOUT = 15 * 60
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
    try:
        done = subprocess.run(command(row), cwd=settings.agents_dir, env={**env, "PYTHONUTF8": "1"}, stdin=subprocess.DEVNULL, capture_output=True,
                              text=True, encoding="utf-8", errors="replace", timeout=TIMEOUT, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.TimeoutExpired) as exc:
        logger.error("Extraction of %s stopped: %s", row.draft_id, type(exc).__name__)
        return "needs_admin", ""
    if done.returncode == 0 and read_draft(row.draft_id):
        return "awaiting_review", ""
    logger.error("Extraction of %s failed (%s): %s", row.draft_id, done.returncode, done.stderr[-2000:])
    if done.returncode == SOURCE_ERROR:
        reason = re.sub(r"^Lỗi:\s*", "", done.stderr.strip().splitlines()[-1] if done.stderr.strip() else "")
        return "failed", reason.partition(" Hãy mở trang, chép")[0][:400]
    return "needs_admin", ""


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
