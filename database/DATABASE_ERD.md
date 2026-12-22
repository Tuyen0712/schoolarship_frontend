# Thiết kế Cơ sở dữ liệu & ERD — ScholarLens

Tài liệu thiết kế CSDL **PostgreSQL 15+ (tương thích Supabase)** được xây dựng bám sát 100% 6 màn hình của giao diện **ScholarLens**:
1. `Dashboard` — Tổng quan học bổng & kết quả phân tích
2. `My Profile` — Hồ sơ sinh viên & thành tích
3. `Documents` — Upload, phân loại & kết quả trích xuất OCR
4. `Scholarships` — Danh sách học bổng, bộ lọc & bookmark
5. `Assessment Detail` — Đánh giá điều kiện, **Evidence Quote** & giải thích của Agent
6. `Deadline Tracker` — Theo dõi hạn nộp, trạng thái Kanban & mốc tùy chỉnh

---

## 1. Sơ đồ ERD (Entity-Relationship Diagram)

```mermaid
erDiagram
    student_profiles ||--o{ academic_achievements : "has"
    student_profiles ||--o{ documents : "uploads"
    student_profiles ||--o{ student_scholarship_tracking : "tracks"
    student_profiles ||--o{ milestones : "plans"
    student_profiles ||--o{ assessments : "receives"

    scholarships ||--o{ scholarship_criteria : "defines"
    scholarships ||--o{ student_scholarship_tracking : "tracked_by"
    scholarships ||--o{ milestones : "has_deadlines"
    scholarships ||--o{ assessments : "evaluated_in"
    scholarships ||--o{ document_scholarship_links : "linked_in"

    documents ||--o{ document_scholarship_links : "tagged_to"
    documents ||--o{ assessment_criteria_results : "supports"

    assessments ||--o{ assessment_criteria_results : "contains"
    scholarship_criteria ||--o{ assessment_criteria_results : "scored_by"

    student_profiles {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar nationality
        varchar university
        varchar major
        smallint graduation_year
        enum target_degree
        numeric gpa
        numeric gpa_scale
        numeric ielts
        smallint toefl
        smallint gre
        numeric work_experience_years
        smallint research_months
        enum funding_preference
        text_array target_fields
        text_array preferred_countries
        text_array research_keywords
        text bio
        timestamptz updated_at
    }

    academic_achievements {
        uuid id PK
        uuid profile_id FK
        enum type "publication|award|leadership"
        varchar title
        varchar organization
        varchar year
        text note
    }

    scholarships {
        uuid id PK
        varchar code UK
        varchar name
        varchar organization
        varchar country
        varchar region
        enum_array degree_levels
        enum funding_type "Toan phan|Ban phan"
        varchar funding_value
        varchar stipend_monthly
        date deadline
        varchar cycle
        text_array fields
        enum_array required_docs
        text summary
        text official_url
        varchar acceptance_rate
        numeric median_gpa
        numeric median_ielts
        smallint agent_confidence
        timestamptz last_scanned_at
    }

    scholarship_criteria {
        uuid id PK
        uuid scholarship_id FK
        varchar criterion_key
        varchar label
        enum category "gpa|language|experience|degree|document"
        smallint weight
        text required_summary
        enum required_doc_category
        numeric min_gpa
        numeric min_ielts
        numeric min_experience_years
        enum_array allowed_degrees
        text quote_text
        varchar quote_source
        varchar quote_section
        text agent_reasoning_met
        text agent_reasoning_partial
        text agent_reasoning_missing
        text action_if_not_met
        smallint sort_order
    }

    documents {
        uuid id PK
        uuid profile_id FK
        varchar name
        enum category
        text storage_path
        bigint size_bytes
        varchar mime_type
        enum scan_status "verified|scanning|needs_review"
        smallint confidence
        text extracted_summary
        text extracted_quote
        timestamptz uploaded_at
    }

    document_scholarship_links {
        uuid document_id PK,FK
        uuid scholarship_id PK,FK
        timestamptz linked_at
    }

    student_scholarship_tracking {
        uuid profile_id PK,FK
        uuid scholarship_id PK,FK
        boolean bookmarked
        enum stage "not_started|preparing|reviewing|submitted"
        text notes
        timestamptz updated_at
    }

    milestones {
        uuid id PK
        uuid profile_id FK
        uuid scholarship_id FK
        varchar title
        date due_date
        enum priority "high|medium|low"
        boolean completed
        text owner_note
        timestamptz updated_at
    }

    assessments {
        uuid id PK
        uuid profile_id FK
        uuid scholarship_id FK
        smallint overall_score
        enum status "eligible|partial|ineligible"
        varchar verdict_label
        smallint met_count
        smallint partial_count
        smallint missing_count
        smallint verified_docs_count
        smallint agent_confidence
        timestamptz evaluated_at
    }

    assessment_criteria_results {
        uuid id PK
        uuid assessment_id FK
        uuid criterion_id FK
        uuid matched_document_id FK
        enum status "met|partial|missing"
        smallint score
        numeric weighted_points
        varchar student_value
        text reasoning
    }
```

---

## 2. Ánh xạ Bảng ↔ Màn hình UI

| Bảng / View | Màn hình sử dụng | Vai trò chính |
|---|---|---|
| `student_profiles` | My Profile, Sidebar, Dashboard | Lưu chỉ số GPA, IELTS, GRE, kinh nghiệm, định hướng nghiên cứu |
| `academic_achievements` | My Profile | Danh sách công bố khoa học, giải thưởng, hoạt động lãnh đạo |
| `scholarships` | Scholarships, Dashboard, Deadline Tracker | Danh mục học bổng, mức tài trợ, hạn chót, chuẩn trung vị |
| `scholarship_criteria` | Assessment Detail | Quy tắc chấm điểm theo trọng số & **Evidence Quote** gốc |
| `documents` | Documents, Assessment Detail | Siêu dữ liệu tệp tải lên, trạng thái quét OCR & trích dẫn |
| `document_scholarship_links` | Documents, Assessment Detail | Gắn thẻ N-N: một tài liệu (CV/IELTS) dùng cho nhiều học bổng |
| `student_scholarship_tracking` | Scholarships, Deadline Tracker | Lưu bookmark và trạng thái Kanban riêng cho từng sinh viên |
| `milestones` | Deadline Tracker, Dashboard | Các mốc hành động tùy chỉnh, mức độ ưu tiên & trạng thái hoàn thành |
| `assessments` | Dashboard, Scholarships, Assessment Detail | Cache kết quả chấm điểm tổng & độ tin cậy Agent |
| `assessment_criteria_results` | Assessment Detail | Chi tiết điểm/nhận xét từng tiêu chí và tệp minh chứng khớp |
| `v_dashboard_overview` *(View)* | Dashboard | Truy vấn nhanh bảng học bổng ưu tiên, điểm khớp & số ngày còn lại |

---

## 3. Tệp triển khai

- `database/schema.sql` — Tạo toàn bộ ENUM, 10 bảng, khóa ngoại, index, trigger `updated_at` và view `v_dashboard_overview`.
- `database/seed.sql` — Dữ liệu mẫu khớp với giao diện hiện tại (`Nguyễn Minh Anh`, 3 thành tích, 6 tài liệu, 8 học bổng, 6 tiêu chí Evidence Quote mẫu cho EMJM, 10 mốc deadline).

## 4. Cách chạy trên PostgreSQL / Supabase

```powershell
psql -U postgres -d scholarlens -f database/schema.sql
psql -U postgres -d scholarlens -f database/seed.sql
```

Hoặc trên **Supabase**: mở **SQL Editor**, dán nội dung `schema.sql` rồi nhấn **Run**, sau đó chạy tiếp `seed.sql`.
