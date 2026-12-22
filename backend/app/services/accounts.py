"""Passwords, sign-in sessions and new accounts."""

from base64 import b64decode, b64encode
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from threading import Lock
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from app.models import StudentProfile, UserAccount, UserSession

SESSION_COOKIE = "scholarlens_session"
SESSION_DAYS = 30
SCRYPT = {"n": 2 ** 14, "r": 8, "p": 5}
MAX_FAILURES, FAILURE_WINDOW = 5, timedelta(minutes=10)

_failures: Dict[str, List[datetime]] = {}
_failures_lock = Lock()


def clean_email(email: str) -> str:
    return email.strip().lower()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode("utf-8"), salt=salt, maxmem=64 * 1024 * 1024, **SCRYPT)
    return "$".join(["scrypt", *(str(SCRYPT[name]) for name in "nrp"), b64encode(salt).decode(), b64encode(key).decode()])


def password_matches(password: str, stored: Optional[str]) -> bool:
    """An unknown email takes as long as a wrong password, so the time does not tell which emails exist."""
    _, n, r, p, salt, key = (stored or _UNKNOWN).split("$")
    actual = hashlib.scrypt(password.encode("utf-8"), salt=b64decode(salt), n=int(n), r=int(r), p=int(p), maxmem=64 * 1024 * 1024)
    return hmac.compare_digest(actual, b64decode(key)) and stored is not None


_UNKNOWN = hash_password(secrets.token_hex(16))


def _recent(email: str) -> List[datetime]:
    since = datetime.now(timezone.utc) - FAILURE_WINDOW
    return [moment for moment in _failures.get(email, []) if moment > since]


def is_locked(email: str) -> bool:
    with _failures_lock:
        return len(_recent(email)) >= MAX_FAILURES


def note_attempt(email: str, success: bool) -> None:
    with _failures_lock:
        if success:
            _failures.pop(email, None)
            return
        _failures[email] = [*_recent(email), datetime.now(timezone.utc)]
        if len(_failures) > 10000:  # Forget old emails instead of growing without end.
            for key in [key for key in _failures if not _recent(key)]:
                del _failures[key]


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def open_session(db: Session, account: UserAccount) -> str:
    now = datetime.now(timezone.utc)
    db.query(UserSession).filter(UserSession.expires_at <= now).delete()
    token = secrets.token_urlsafe(32)
    db.add(UserSession(token_hash=_digest(token), account_id=account.id, expires_at=now + timedelta(days=SESSION_DAYS)))
    db.commit()
    return token


def find_session(db: Session, token: str) -> Optional[UserAccount]:
    if not token:
        return None
    return (db.query(UserAccount).join(UserSession, UserSession.account_id == UserAccount.id)
            .filter(UserSession.token_hash == _digest(token), UserSession.expires_at > datetime.now(timezone.utc)).first())


def close_session(db: Session, token: str) -> None:
    db.query(UserSession).filter(UserSession.token_hash == _digest(token)).delete()
    db.commit()


def create_account(db: Session, *, full_name: str, email: str, **login) -> UserAccount:
    """Add an account with an empty profile. Nothing is guessed: empty means "not filled in" to the rules. The caller commits."""
    profile = StudentProfile(full_name=full_name, email=email, nationality="", university="", major="", graduation_year=None, gpa=0)
    db.add(profile)
    db.flush()
    account = UserAccount(profile_id=profile.id, email=email, **login)
    db.add(account)
    db.flush()
    return account
