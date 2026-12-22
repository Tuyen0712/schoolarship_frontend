import hmac
import secrets
from typing import Literal
from urllib.parse import urlencode

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies import current_account
from app.models import StudentProfile, UserAccount
from app.schemas import AccountOut, LoginIn, ProvidersOut, RegisterIn
from app.services.accounts import (SESSION_COOKIE, SESSION_DAYS, clean_email, close_session, create_account, hash_password, is_locked, note_attempt,
                                   open_session, password_matches)
from app.services.avatar import AvatarError, save_avatar
from app.services.oauth import OAuthError, authorize_url, fetch_person, fetch_picture, is_ready

router = APIRouter(prefix="/api/v1/auth", tags=["Accounts"])
STATE_COOKIE = "scholarlens_oauth"
Provider = Literal["google", "facebook"]
# Lax: other websites cannot send a student's cookie with a change, but the return from Google still works.
COOKIE = {"httponly": True, "samesite": "lax", "secure": settings.public_url.startswith("https://")}


def _sign_in(db: Session, account: UserAccount, response: Response) -> None:
    response.set_cookie(SESSION_COOKIE, open_session(db, account), max_age=SESSION_DAYS * 86400, path="/api", **COOKIE)


@router.get("/me", response_model=AccountOut)
def me(account: UserAccount = Depends(current_account)):
    return account


@router.get("/providers", response_model=ProvidersOut)
def providers():
    # The whole trip starts at public_url: 127.0.0.1 and localhost do not share cookies.
    return ProvidersOut(google=is_ready("google"), facebook=is_ready("facebook"), start_url=f"{settings.public_url.rstrip('/')}/api/v1/auth")


@router.post("/register", response_model=AccountOut, status_code=201)
def register(payload: RegisterIn, response: Response, db: Session = Depends(get_db)):
    email = clean_email(payload.email)
    if db.query(UserAccount.id).filter(UserAccount.email == email).first():
        raise HTTPException(status_code=409, detail="Email này đã có tài khoản. Hãy đăng nhập.")
    try:
        account = create_account(db, full_name=payload.full_name, email=email, password_hash=hash_password(payload.password))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email này đã có tài khoản. Hãy đăng nhập.")
    _sign_in(db, account, response)
    return account


@router.post("/login", response_model=AccountOut)
def login(payload: LoginIn, response: Response, db: Session = Depends(get_db)):
    email = clean_email(payload.email)
    if is_locked(email):
        raise HTTPException(status_code=429, detail="Bạn đã nhập sai nhiều lần. Hãy thử lại sau 10 phút.")
    account = db.query(UserAccount).filter(UserAccount.email == email).first()
    correct = password_matches(payload.password, account.password_hash if account else None)
    note_attempt(email, correct)
    if not correct:
        raise HTTPException(status_code=401, detail="Email hoặc mật khẩu chưa đúng. Nếu bạn đăng ký bằng Google hoặc Facebook, hãy dùng nút tương ứng.")
    _sign_in(db, account, response)
    return account


@router.post("/logout", status_code=204)
def logout(token: str = Cookie(default="", alias=SESSION_COOKIE), db: Session = Depends(get_db)):
    close_session(db, token)
    response = Response(status_code=204)
    response.delete_cookie(SESSION_COOKIE, path="/api", **COOKIE)
    return response


@router.get("/{provider}/start")
def start(provider: Provider):
    if not is_ready(provider):
        return _back("not_ready")
    state, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(48)
    response = RedirectResponse(authorize_url(provider, state, verifier), status_code=303)
    response.set_cookie(STATE_COOKIE, f"{provider}.{state}.{verifier}", max_age=600, path="/api/v1/auth", **COOKIE)
    return response


def _back(problem: str = "") -> RedirectResponse:
    response = RedirectResponse(f"{settings.public_url.rstrip('/')}/" + (f"?{urlencode({'dangnhap': problem})}" if problem else ""), status_code=303)
    response.delete_cookie(STATE_COOKIE, path="/api/v1/auth", **COOKIE)
    return response


@router.get("/{provider}/callback")
def callback(provider: Provider, code: str = "", state: str = "", error: str = "",
             saved: str = Cookie(default="", alias=STATE_COOKIE), db: Session = Depends(get_db)):
    saved_provider, _, rest = saved.partition(".")
    saved_state, _, verifier = rest.partition(".")
    if not saved_state or saved_provider != provider or not hmac.compare_digest(saved_state.encode(), state.encode()):
        return _back("expired")
    if error or not code:
        return _back("cancelled")
    try:
        person = fetch_person(provider, code, verifier)
    except OAuthError as exc:
        return _back(str(exc))

    column = UserAccount.google_id if provider == "google" else UserAccount.facebook_id
    account = db.query(UserAccount).filter(column == person.id).first()
    if not account:
        email = clean_email(person.email)
        # Not joined automatically: whoever registered this email with a password never proved it is theirs.
        if db.query(UserAccount.id).filter(UserAccount.email == email).first():
            return _back("email_exists")
        try:
            account = create_account(db, full_name=(person.name.strip() or email.split("@")[0])[:150], email=email, **{column.key: person.id})
            db.commit()
        except IntegrityError:
            db.rollback()
            return _back("email_exists")
        picture = fetch_picture(person.picture)
        if picture:
            try:
                db.get(StudentProfile, account.profile_id).avatar_path = save_avatar(picture)
                db.commit()
            except (AvatarError, OSError):
                db.rollback()
    response = _back()
    _sign_in(db, account, response)
    return response
