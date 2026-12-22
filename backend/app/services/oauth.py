"""Sign in with Google or Facebook: authorization code flow, handled by the server so that secrets stay here."""

from base64 import urlsafe_b64encode
from dataclasses import dataclass
import hashlib
import hmac
import json
from typing import Any, Dict, Optional
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from app.config import settings

PROVIDERS = ("google", "facebook")
PICTURE_HOSTS = ("googleusercontent.com", "fbcdn.net", "fbsbx.com")
MAX_PICTURE = 5 * 1024 * 1024


class OAuthError(Exception):
    """The provider did not confirm who this person is. The message is a code the website translates."""


@dataclass
class Person:
    id: str
    email: str
    name: str
    picture: str = ""


def is_ready(provider: str) -> bool:
    return bool(settings.google_client_id and settings.google_client_secret) if provider == "google" else bool(settings.facebook_app_id and settings.facebook_app_secret)


def callback_url(provider: str) -> str:
    return f"{settings.public_url.rstrip('/')}/api/v1/auth/{provider}/callback"


def authorize_url(provider: str, state: str, verifier: str) -> str:
    if provider == "google":
        challenge = urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
        return "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode({
            "client_id": settings.google_client_id, "redirect_uri": callback_url(provider), "response_type": "code", "scope": "openid email profile",
            "state": state, "code_challenge": challenge, "code_challenge_method": "S256", "prompt": "select_account"})
    return f"https://www.facebook.com/{settings.facebook_graph_version}/dialog/oauth?" + urlencode({
        "client_id": settings.facebook_app_id, "redirect_uri": callback_url(provider), "response_type": "code", "scope": "email,public_profile", "state": state})


def fetch_json(url: str, *, form: Optional[Dict[str, str]] = None, token: str = "") -> Dict[str, Any]:
    request = Request(url, data=urlencode(form).encode() if form else None, headers={"Accept": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})})
    try:
        with urlopen(request, timeout=10) as response:
            data = json.loads(response.read(1024 * 1024))
    except (URLError, OSError, ValueError) as exc:  # The cause may quote the request, which holds secrets.
        raise OAuthError("provider_error") from exc
    if not isinstance(data, dict):
        raise OAuthError("provider_error")
    return data


def fetch_person(provider: str, code: str, verifier: str) -> Person:
    if provider == "google":
        token = fetch_json("https://oauth2.googleapis.com/token", form={
            "code": code, "client_id": settings.google_client_id, "client_secret": settings.google_client_secret,
            "redirect_uri": callback_url(provider), "grant_type": "authorization_code", "code_verifier": verifier}).get("access_token")
        if not token:
            raise OAuthError("provider_error")
        data = fetch_json("https://openidconnect.googleapis.com/v1/userinfo", token=token)
        person = Person(str(data.get("sub") or ""), str(data.get("email") or "") if data.get("email_verified") is True else "", str(data.get("name") or ""), str(data.get("picture") or ""))
    else:
        graph = f"https://graph.facebook.com/{settings.facebook_graph_version}"
        token = fetch_json(f"{graph}/oauth/access_token", form={
            "client_id": settings.facebook_app_id, "client_secret": settings.facebook_app_secret, "redirect_uri": callback_url(provider), "code": code}).get("access_token")
        if not token:
            raise OAuthError("provider_error")
        proof = hmac.new(settings.facebook_app_secret.encode(), token.encode(), hashlib.sha256).hexdigest()
        data = fetch_json(f"{graph}/me?" + urlencode({"fields": "id,name,email,picture.width(400).height(400)", "appsecret_proof": proof}), token=token)
        picture = (data.get("picture") or {}).get("data") or {}
        person = Person(str(data.get("id") or ""), str(data.get("email") or ""), str(data.get("name") or ""), "" if picture.get("is_silhouette") else str(picture.get("url") or ""))
    if not person.id:
        raise OAuthError("provider_error")
    if not person.email:
        raise OAuthError("no_email")
    return person


def fetch_picture(url: str) -> Optional[bytes]:
    """The first avatar. A missing picture must never stop a sign-in."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    if parts.scheme != "https" or not any(host == name or host.endswith("." + name) for name in PICTURE_HOSTS):
        return None
    try:
        with urlopen(Request(url), timeout=5) as response:
            data = response.read(MAX_PICTURE + 1)
        return data if len(data) <= MAX_PICTURE else None
    except (URLError, OSError, ValueError):
        return None
