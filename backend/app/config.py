from typing import List
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field


BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "ScholarLens API"
    app_version: str = "1.0.0"
    database_url: str
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"
    upload_dir: str = str(BACKEND_DIR / "uploads")
    # The sample student of seed.sql. Only "python -m app.accounts claim" uses it.
    default_profile_id: str = "11111111-1111-1111-1111-111111111111"
    # Address students open in the browser. Google and Facebook send them back here.
    public_url: str = "http://localhost:5173"
    google_client_id: str = ""
    google_client_secret: str = ""
    facebook_app_id: str = ""
    facebook_app_secret: str = ""
    facebook_graph_version: str = "v26.0"
    tesseract_cmd: str = "tesseract"
    # The extraction project and its own Python. Empty agents_python: the .venv inside agents_dir.
    agents_dir: str = str(BACKEND_DIR.parents[2] / "agents") if len(BACKEND_DIR.parents) > 2 else "agents"
    agents_python: str = ""
    # A long call for applications read with the Critic can take well over 15 minutes when the model is busy.
    extraction_timeout_minutes: int = Field(default=45, ge=5, le=180)
    ocr_languages: str = "vie+eng"
    ocr_min_confidence: int = Field(default=75, ge=0, le=100)
    ocr_max_pages: int = Field(default=3, ge=1, le=3)
    ocr_page_timeout: int = Field(default=10, ge=1, le=10)

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
