from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.dependencies import admin_account, current_account
from app.routers import admin, assessments, auth, dashboard, deadlines, documents, profile, scholarships, submissions
from app.services.submissions import resume


@asynccontextmanager
async def lifespan(_: FastAPI):
    resume()
    yield


app = FastAPI(
    lifespan=lifespan,
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "REST API backend cho **ScholarLens — Modern Scholarship Intelligence Dashboard**. "
        "Tách biệt hoàn toàn với frontend React/Vite, kết nối PostgreSQL / Supabase."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
# A route added later is closed to visitors too, even if its author forgets to ask who is calling.
for module in (dashboard, profile, documents, scholarships, assessments, deadlines, submissions):
    app.include_router(module.router, dependencies=[Depends(current_account)])
app.include_router(admin.router, dependencies=[Depends(admin_account)])


@app.exception_handler(SQLAlchemyError)
async def database_error_handler(request, exc):
    return JSONResponse(status_code=503, content={
        "detail": "Không truy cập được dữ liệu. Kiểm tra PostgreSQL và DATABASE_URL. Nếu vừa cập nhật code, hãy chạy python -m app.migrate trong thư mục backend."
    })


@app.get("/ready", tags=["System"])
def readiness_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    db.execute(text("SELECT 1 FROM user_accounts LIMIT 1"))
    return {"status": "ok", "database": "connected"}


@app.get("/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
    }
