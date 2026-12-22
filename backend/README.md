# ScholarLens — FastAPI Backend

> Frontend đã được nối API. Xem [hướng dẫn tích hợp và PostgreSQL local](../README.md) để dùng cấu hình Compose ở cổng 5433. Thay đổi này chưa được khởi chạy hoặc kiểm thử. `/ready` kiểm tra database và hồ sơ mặc định; `/health` chỉ kiểm tra tiến trình API. Bảng điểm có luồng [OCR cục bộ và xác nhận](../docs/OCR.md); các tài liệu khác kiểm tra thủ công. Chưa có LLM.

Backend độc lập (FastAPI + SQLAlchemy 2.0 + Pydantic v2 + PostgreSQL/Supabase) phục vụ 6 màn hình của **ScholarLens Frontend**.

## Cấu trúc thư mục

```text
backend/
├── .env.example
├── requirements.txt
├── README.md
└── app/
    ├── main.py              # Khởi tạo FastAPI, CORS, đăng ký routers
    ├── config.py            # Đọc cấu hình từ .env (Pydantic Settings)
    ├── database.py          # SQLAlchemy Engine, SessionLocal, get_db
    ├── models.py            # ORM Models khớp với database/schema.sql
    ├── schemas.py           # Pydantic v2 DTOs (request / response)
    ├── services/
    │   └── scoring.py       # Engine chấm điểm điều kiện & lưu snapshot Agent
    └── routers/
        ├── dashboard.py     # GET /api/v1/dashboard/summary
        ├── profile.py       # CRUD hồ sơ sinh viên & thành tích
        ├── documents.py     # Upload file, gắn thẻ học bổng, cập nhật OCR
        ├── scholarships.py  # Danh sách + bộ lọc + bookmark / Kanban stage
        ├── assessments.py   # Ma trận tiêu chí, Evidence Quote, chạy lại Agent
        └── deadlines.py     # CRUD mốc deadline (Deadline Tracker)
```

## Cài đặt & chạy local

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Cập nhật `DATABASE_URL` trong `.env` trỏ tới PostgreSQL đã chạy `database/schema.sql` và `database/seed.sql`, sau đó khởi động:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- **Swagger UI (Docs tương tác):** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`
- **Health check:** `http://127.0.0.1:8000/health`

## Bảng Endpoint chính

| Nhóm | Method & Path | Mô tả |
|---|---|---|
| Dashboard | `GET /api/v1/dashboard/summary` | KPI tổng hợp, học bổng khớp nhất, deadline gần nhất |
| Profile | `GET /api/v1/profile` | Lấy hồ sơ sinh viên + độ hoàn thiện + thành tích |
| Profile | `PUT /api/v1/profile` | Cập nhật GPA, IELTS, GRE, kinh nghiệm, định hướng |
| Profile | `POST /api/v1/profile/achievements` | Thêm công bố khoa học / giải thưởng / lãnh đạo |
| Profile | `DELETE /api/v1/profile/achievements/{id}` | Xóa thành tích |
| Documents | `GET /api/v1/documents` | Liệt kê tài liệu (hỗ trợ lọc `category`) |
| Documents | `POST /api/v1/documents/upload` | Upload file (`multipart/form-data`) + liên kết học bổng |
| Documents | `PATCH /api/v1/documents/{id}` | Cập nhật trạng thái OCR, tóm tắt, liên kết học bổng |
| Documents | `DELETE /api/v1/documents/{id}` | Xóa tài liệu & file lưu trữ |
| Scholarships | `GET /api/v1/scholarships` | Danh sách + lọc `search`, `country`, `funding_type`, `status`, `sort_by` |
| Scholarships | `GET /api/v1/scholarships/{id}` | Chi tiết học bổng |
| Scholarships | `PATCH /api/v1/scholarships/{id}/tracking` | Cập nhật `bookmarked` và trạng thái Kanban (`stage`) |
| Assessments | `GET /api/v1/assessments` | Đánh giá & lưu snapshot cho toàn bộ học bổng |
| Assessments | `GET /api/v1/assessments/{scholarship_id}` | Chi tiết tiêu chí, **Evidence Quote** & giải thích Agent |
| Assessments | `POST /api/v1/assessments/{scholarship_id}/rescan` | Chạy lại phân tích Agent & cập nhật `last_scanned_at` |
| Deadlines | `GET /api/v1/milestones` | Danh sách mốc deadline (lọc `scholarship_id`, `completed`) |
| Deadlines | `POST /api/v1/milestones` | Tạo mốc hành động mới |
| Deadlines | `PATCH /api/v1/milestones/{id}` | Đánh dấu hoàn thành hoặc chỉnh sửa mốc |
| Deadlines | `DELETE /api/v1/milestones/{id}` | Xóa mốc deadline |

> **Lưu ý:** Có thể di chuyển toàn bộ thư mục `backend/` sang repo khác độc lập. Chỉ cần giữ nguyên `DATABASE_URL` trỏ cùng database PostgreSQL và cấu hình `CORS_ORIGINS` chứa domain của frontend.
