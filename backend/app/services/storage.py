"""Save an uploaded file under a random name."""

import os
from pathlib import Path
from typing import Set, Tuple
from uuid import uuid4

from fastapi import HTTPException, UploadFile

from app.config import settings

MAX_BYTES = 20 * 1024 * 1024


def store_upload(file: UploadFile, allowed: Set[str], message: str) -> Tuple[str, Path, int]:
    os.makedirs(settings.upload_dir, exist_ok=True)
    name = Path((file.filename or "document.pdf").replace("\\", "/")).name[:255]
    suffix = Path(name).suffix.lower()
    if not name or suffix not in allowed:
        raise HTTPException(status_code=422, detail=message)
    dest = Path(settings.upload_dir) / f"{uuid4()}{suffix}"
    try:
        size = 0
        with dest.open("wb") as buffer:
            while chunk := file.file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_BYTES:
                    raise HTTPException(status_code=413, detail="Tệp vượt quá giới hạn 20 MB")
                buffer.write(chunk)
        if not size:
            raise HTTPException(status_code=422, detail="Tệp tải lên trống")
    except Exception:
        dest.unlink(missing_ok=True)
        raise
    return name, dest, size
