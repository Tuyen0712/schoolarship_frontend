"""Who is making this request. Every student route takes the profile from here, never from the address."""

from uuid import UUID

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Document, UserAccount
from app.services.accounts import SESSION_COOKIE, find_session


def current_account(token: str = Cookie(default="", alias=SESSION_COOKIE), db: Session = Depends(get_db)) -> UserAccount:
    account = find_session(db, token)
    if not account:
        raise HTTPException(status_code=401, detail="Bạn cần đăng nhập để tiếp tục")
    return account


def admin_account(account: UserAccount = Depends(current_account)) -> UserAccount:
    """Only accounts marked with python -m app.accounts make-admin."""
    if not account.is_admin:
        raise HTTPException(status_code=403, detail="Trang này chỉ dành cho quản trị viên")
    return account


def current_profile_id(account: UserAccount = Depends(current_account)) -> UUID:
    return account.profile_id


def own_document(document_id: UUID, profile_id: UUID = Depends(current_profile_id), db: Session = Depends(get_db)) -> None:
    """Another student's document looks the same as one that does not exist."""
    if not db.query(Document.id).filter(Document.id == document_id, Document.profile_id == profile_id).first():
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")
