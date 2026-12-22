# ScholarLens — frontend + API + PostgreSQL

Đã nối mã nguồn của 6 màn hình React với FastAPI. Frontend không còn đọc dữ liệu mẫu/localStorage; dữ liệu được tải qua `/api/v1` và thay đổi được gửi về backend. Các tệp trong `src/data` vẫn giữ làm tài liệu demo, không được App sử dụng.

**Trạng thái bàn giao:** chỉ chỉnh sửa và rà soát mã nguồn. Chưa cài dependencies, chạy Docker/PostgreSQL, thực thi SQL, khởi động ứng dụng, build hoặc kiểm thử. Những lệnh bên dưới là hướng dẫn để chạy sau, chưa được thực hiện.

## Cấu hình đã chuẩn bị

- `compose.yaml`: PostgreSQL 16, chỉ mở `127.0.0.1:5433`, volume `scholarlens_pgdata` lưu dữ liệu.
- `.env`: cấu hình database cho Compose và `VITE_API_BASE_URL=/api/v1`.
- `backend/.env`: `DATABASE_URL` trỏ cùng database, CORS cho Vite dev/preview, hồ sơ mặc định khớp seed.
- `.env.example` và `backend/.env.example`: bản mẫu để tạo lại cấu hình. Các tệp `.env` thật được bỏ qua trong Git.
- Thông tin đăng nhập hiện tại chỉ dành cho môi trường local. Nếu đổi user/password/port, cập nhật đồng bộ ở hai tệp `.env`. Mật khẩu có ký tự đặc biệt cần URL-encode khi đặt trong `DATABASE_URL`.
- Backend đọc `.env` theo đường dẫn thư mục backend, không phụ thuộc thư mục gọi lệnh. File tải lên lưu mặc định tại `backend/uploads`.

## Khởi chạy sau khi muốn sử dụng

Cần Docker Compose, Node.js/npm và Python 3.10+.

Tại thư mục gốc dự án, khởi tạo database:

```powershell
docker compose up -d db
```

Docker tự chạy `database/schema.sql` rồi `database/seed.sql` **chỉ khi volume dữ liệu mới hoàn toàn**. Không chạy lại các SQL này trên database đã có bảng/dữ liệu. Thay đổi `.env` hoặc SQL không tự cập nhật một volume đã khởi tạo; giữ dữ liệu và dùng migration phù hợp nếu cần thay đổi database cũ.

Trong terminal backend:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Trong terminal khác, tại thư mục gốc:

```powershell
npm install
npm run dev
```

Frontend: `http://127.0.0.1:5173`. Vite proxy `/api` tới `http://127.0.0.1:8000`; cấu hình preview cũng dùng proxy này.

Nếu đã có PostgreSQL/Supabase: bỏ qua Compose, chuẩn bị một database riêng, áp dụng schema/seed một lần rồi thay `backend/.env` bằng chuỗi kết nối thực tế. Khi triển khai frontend riêng, đặt `VITE_API_BASE_URL` thành URL đầy đủ có `/api/v1` trước khi build, hoặc cấu hình reverse proxy `/api`; cập nhật `CORS_ORIGINS` của backend theo origin frontend. Không đưa `DATABASE_URL` vào biến `VITE_*`.

## Luồng API của các màn hình

| Màn hình | API sử dụng |
|---|---|
| Dashboard | `GET /dashboard/summary`, kết hợp danh sách học bổng, đánh giá và deadline |
| Hồ sơ | `GET/PUT /profile`, `POST /profile/achievements`, `DELETE /profile/achievements/{id}` |
| Tài liệu | `GET /documents`, `POST /documents/upload`, `PATCH/DELETE /documents/{id}`, `GET /documents/{id}/download` |
| Học bổng | `GET /scholarships`, `PATCH /scholarships/{id}/tracking`; tìm kiếm/lọc/sắp xếp trên dữ liệu đã tải |
| Đề xuất học bổng | `GET/POST /submissions` |
| Đánh giá | `GET /assessments`, `POST /assessments/{id}/rescan`, `PUT /assessments/{id}/answers/{criterion_id}` |
| Deadline/Kanban | `GET/POST /milestones`, `PATCH/DELETE /milestones/{id}`, cập nhật tracking |

Các đường dẫn trên có prefix `/api/v1`. Lớp `src/api/client.ts` đổi tên trường snake_case/camelCase, xử lý UUID, dữ liệu nullable, lỗi HTTP và timeout. App đợi đánh giá hoàn tất trước khi đọc summary để thống nhất điểm giữa các màn hình. Summary chỉ đọc snapshot, không tự ghi lại kết quả. Sau thao tác ghi, App tải lại dữ liệu; chỉ báo lưu thành công sau phản hồi server, giữ form khi yêu cầu bị từ chối và chặn gửi đồng thời.

`GET /assessments` kế thừa hành vi tính và lưu snapshot vào database; đây không phải endpoint chỉ đọc. Nút tải lại dữ liệu cũng gọi endpoint này. Nếu mất mạng/timeout trong thao tác ghi, tải lại để kiểm tra trước khi gửi lại vì server có thể đã lưu.

## Các endpoint kiểm tra có sẵn, chưa gọi thử

- `/health`: tiến trình API đang phản hồi; không chứng minh database kết nối được.
- `/ready`: kiểm tra kết nối PostgreSQL và sự tồn tại của hồ sơ mặc định; trả 503 nếu chưa sẵn sàng. Không thay thế kiểm thử toàn bộ schema/API.
- `/docs`: tài liệu API tương tác của FastAPI.

## Giới hạn hiện tại

- Chưa có đăng nhập/phân quyền; ứng dụng local dùng `DEFAULT_PROFILE_ID` chung. Chưa triển khai lên Internet.
- Upload gửi file thật, lưu metadata vào PostgreSQL và nội dung xuống `backend/uploads`. Tối đa 20 MB/tệp; hỗ trợ PDF, DOC/DOCX, PNG/JPG. Các tài liệu seed chỉ có metadata nên không có file gốc để tải xuống.
- Đã thêm mã OCR cục bộ và bước người dùng xác nhận cho bảng điểm; xem [thiết lập OCR](docs/OCR.md). Chưa cài hoặc chạy bộ OCR trong lần bàn giao này. Các loại tài liệu khác vẫn kiểm tra thủ công, chưa có LLM. Đánh giá học bổng dùng quy tắc hiện có trên backend.
- Seed hiện có 8 học bổng nhưng chỉ có bộ tiêu chí chi tiết cho Erasmus. Các học bổng còn lại cần bổ sung tiêu chí trước khi sử dụng điểm đánh giá; dữ liệu và trích dẫn seed vẫn là dữ liệu minh họa.
- Dữ liệu cũ trong localStorage không được tự chuyển sang database. Nút đặt lại demo đã thay bằng tải lại dữ liệu, không xóa database.
- Deadline trên frontend tính theo ngày hiện tại thay vì ngày cố định của bản demo.

## Kết nối với hệ thống Multi-Agent (thư mục `agents`)

Website không tự gọi LLM. Mọi việc trích luật đều do công cụ `scholarship_admin` trong `D:\thanhtuyen\agents` làm: Extractor (LLM), Python kiểm tra và Critic (LLM). Backend chỉ chạy công cụ này như một chương trình con, đọc kết quả từ file, rồi đưa bản đã duyệt vào PostgreSQL. Frontend chỉ nói chuyện với backend qua `/api/v1`, không bao giờ gọi thẳng vào `agents`.

```
Frontend (React)  ──/api/v1──▶  Backend (FastAPI)  ──subprocess──▶  agents: python -m scholarship_admin
      ▲                              │   ▲                               │ Extractor → Python → Critic
      │                              │   └──── đọc draft.json, log ◀─────┘ ghi data/catalog/drafts/<id>/
      └──── GET /scholarships ◀── PostgreSQL ◀── duyệt: approved.json → import_scholarships
```

### Cấu hình

Trong `backend/.env` (chỉ cần khi `agents` không nằm cạnh thư mục `antigravity`):

```env
AGENTS_DIR=D:\thanhtuyen\agents
AGENTS_PYTHON=D:\thanhtuyen\agents\.venv\Scripts\python.exe
EXTRACTION_TIMEOUT_MINUTES=45
```

- Mặc định backend tìm `agents` cạnh `antigravity` và dùng `agents/.venv`.
- Khóa Gemini nằm trong `agents/.env`, không nằm trong backend. Backend xóa `DATABASE_URL`, `PYTHONPATH` khỏi môi trường trước khi chạy công cụ.
- Cài `agents` một lần: `cd D:\thanhtuyen\agents`, tạo `.venv`, cài theo README của `agents`.
- Kiểm tra nhanh: `D:\thanhtuyen\agents\.venv\Scripts\python.exe -m scholarship_admin list`. Lệnh chạy được thì backend cũng gọi được.

### Luồng một học bổng, từ lúc gửi đến lúc sinh viên thấy

1. **Gửi nguồn.** Sinh viên bấm **Đề xuất học bổng** (`POST /submissions`), hoặc quản trị viên bấm **Thêm học bổng** trên trang Quản trị (`POST /admin/drafts`). Gửi một link hoặc một file PDF. Backend lưu vào bảng `scholarship_submissions` với trạng thái `queued`.
2. **Chạy Multi-Agent ở nền.** Một luồng nền của backend lấy từng học bổng theo thứ tự và chạy:
   ```
   python -m scholarship_admin add --url=<link> | --file=<pdf> --id=<mã> [--submitted] --replace
   ```
   trong thư mục `agents`. Công cụ tự chọn số agent (`--critic auto`):
   - Học bổng đơn giản: Extractor trích luật, Python kiểm tra và nhắc lại tối đa 2 vòng.
   - Học bổng phức tạp (từ 2 câu điều kiện có “hoặc”, “trừ”, “nếu”, “or”, “unless”, “except”… trở lên): chạy thêm Critic đọc độc lập và phản biện, Extractor trả lời từng góp ý.
3. **Theo dõi tiến trình.** Mọi dòng công cụ in ra được ghi vào `backend/uploads/extraction_logs/<mã>.log`. Trang Quản trị gọi `GET /admin/drafts` 10 giây một lần và hiện bước đang chạy (Extractor, Python kiểm tra, Critic đối chiếu…). Quá `EXTRACTION_TIMEOUT_MINUTES` thì dừng và báo lỗi, có nút **Chạy lại** (`POST /admin/drafts/{id}/retry`). Tắt server giữa chừng thì lần chạy sau tự làm tiếp.
4. **Bản nháp.** Chạy xong, công cụ ghi `agents/data/catalog/drafts/<mã>/draft.json`, gồm bộ luật, cây AND/OR, câu trích, cuộc trao đổi giữa hai agent và các điểm cần xem. Backend đọc bản nháp qua lệnh `scholarship_admin export <mã>` (`GET /admin/drafts/{id}`), nên trang Quản trị và dòng lệnh luôn thấy cùng một dữ liệu. Ở bước này chưa có gì hiện cho sinh viên.
5. **Quản trị viên kiểm tra và sửa.** Trang Quản trị (`#quan-tri`, chỉ tài khoản admin) hiện luật cạnh câu nguồn, cuộc trò chuyện giữa hai agent và các điểm cần xem. Mỗi thao tác sửa là một lệnh của công cụ:
   - Nhập thông tin nguồn không có (hạn nộp, loại tài trợ, quốc gia…): `POST /admin/drafts/{id}/fields` → `scholarship_admin set`.
   - Chuyển một luật sang “người xét” hoặc xóa luật: `POST /admin/drafts/{id}/rules/{rule_id}` → `scholarship_admin rule`.
6. **Duyệt và đưa lên website.** `POST /admin/drafts/{id}/approve`:
   - Backend kiểm tra trước học bổng có đủ thông tin để hiện không (tên, đơn vị, quốc gia, hạn nộp, loại tài trợ, bậc học). Thiếu thì từ chối duyệt và báo ô nào cần điền.
   - Đủ thì chạy `scholarship_admin approve`; công cụ chặn nếu bản nháp còn lỗi, còn điểm cần xem chưa đánh dấu đã đọc, hoặc học bổng do sinh viên gửi mà chưa đánh dấu đã kiểm tra nguồn.
   - Công cụ ghi bản duyệt vào `agents/data/catalog/approved.json`, rồi backend nhập ngay bản đó vào bảng `scholarships` (cùng mã với `python -m app.import_scholarships`). Sinh viên thấy học bổng ở lần tải dữ liệu tiếp theo.
7. **Từ chối.** `POST /admin/drafts/{id}/reject` ghi lý do vào bản nháp và gỡ học bổng khỏi website nếu đang hiện. Sinh viên đã gửi học bổng đọc được lý do ở mục **Đề xuất học bổng**.

Mọi thao tác duyệt, sửa, từ chối được ghi vào bảng `admin_actions` (ai làm, lúc nào, làm gì) và hiện ở mục **Lịch sử thao tác**.

### Khi có lỗi

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| “Không tìm thấy công cụ trích xuất” | Sai `AGENTS_DIR` hoặc `AGENTS_PYTHON` | Sửa `backend/.env`, khởi động lại backend |
| Đứng lâu ở một bước rồi báo quá giờ | Tài liệu dài, Gemini đang bận (429/503) | Bấm **Chạy lại**, hoặc tăng `EXTRACTION_TIMEOUT_MINUTES` |
| “Không đọc được nguồn” | Trang chặn tải tự động, PDF là ảnh quét | Tải trang về thành PDF rồi gửi file |
| Không duyệt được, báo thiếu thông tin | Nguồn không ghi hạn nộp, tài trợ hoặc quốc gia | Điền ở mục **Thông tin nguồn không có**, Lưu, rồi duyệt lại |
| Trạng thái “Đã duyệt” nhưng có nhãn **Chưa hiện cho sinh viên** | Bản duyệt cũ chưa nhập được vào database | Mở học bổng, điền phần còn thiếu, duyệt lại |
| Sinh viên chưa thấy học bổng vừa duyệt | Trang sinh viên đang mở từ trước | Bấm nút tải lại dữ liệu hoặc tải lại trang |

## Học bổng do admin duyệt

Cách thường dùng là duyệt trên trang Quản trị: bấm duyệt là học bổng lên website ngay (xem mục trên). Vẫn có thể trích và duyệt bằng dòng lệnh `scholarship_admin` (thư mục `D:\thanhtuyen\agents`), rồi đưa vào database bằng lệnh. Chạy trong `backend`:

```powershell
# Một lần, cho database đã có dữ liệu. Chạy lại nhiều lần cũng không sao
.\.venv\Scripts\python.exe -m app.migrate

# Kiểm tra trước, không ghi gì
.\.venv\Scripts\python.exe -m app.import_scholarships --file D:\thanhtuyen\agents\data\catalog\approved.json --check

# Đưa lên website; chạy lại sau mỗi lần duyệt
.\.venv\Scripts\python.exe -m app.import_scholarships --file D:\thanhtuyen\agents\data\catalog\approved.json
```

- Phải chạy `app.migrate` trước khi khởi động bản backend này với database cũ. Nếu không, các API học bổng trả lỗi 503.
- Học bổng loại này được xét theo cây và/hoặc trong `scholarships.rule_set`, không theo trọng số. Thiếu thông tin là "cần xác nhận", không phải "không đạt". GPA chỉ so khi cùng thang điểm.
- Điểm là tỷ lệ điều kiện đã đạt. Có một điều kiện bắt buộc không đạt thì kết luận "không đủ" và điểm tối đa 49.
- Học bổng chưa có tiêu chí nào hiện "Chưa có dữ liệu tiêu chí" và không tính vào điểm trung bình.
- Nhập lại cùng một học bổng sẽ cập nhật đúng dòng cũ, giữ đánh dấu, mốc và tài liệu. Học bổng bị gỡ duyệt chỉ bị xóa khỏi website khi thêm `--remove-missing`.
- Bậc học nhận `bachelor`, `master`, `phd` (Cử nhân, Thạc sĩ, Tiến sĩ). Mỗi học bổng lưu một hạn chính; các mốc khác của nguồn được ghi trong phần mô tả.
- Thông tin tùy chọn để xét luật nằm ở `student_profiles.birth_date` và `student_profiles.extra_facts` (nhập trong màn hình Hồ sơ). Tuổi sát ngưỡng là "cần xác nhận" vì mỗi nguồn tính tuổi vào một ngày khác nhau.
- Điều kiện hồ sơ không đủ thông tin để xét có nút **Có đáp ứng / Không đáp ứng** ở màn hình Đánh giá, lưu trong bảng `student_answers`. Câu trả lời là tự xác nhận và không ghi đè kết luận từ hồ sơ. Luật đổi nội dung hoặc trích dẫn thì câu trả lời cũ không còn dùng.
- Nghĩa vụ, tiêu chí xét chọn, ưu tiên và điều kiện gia hạn hiện ở khung **Cần biết thêm**, không ảnh hưởng kết quả. Các mốc của học bổng hiện ở trang Đánh giá và thêm được vào Deadline Tracker (`POST /milestones/from-scholarship/{id}`).
- Học bổng "đang quan tâm" là học bổng đã lưu hoặc có trạng thái khác "Chưa bắt đầu". Khi bắt đầu quan tâm, các mốc chưa qua tự thêm vào Deadline Tracker; khi bỏ quan tâm, các mốc tự thêm chưa hoàn thành được gỡ, mốc tự tạo vẫn giữ. Dashboard tổng hợp theo các học bổng này.
- `--remove-demo` xóa các học bổng mẫu của `seed.sql` (học bổng không có `rule_set`), cùng mốc và đánh dấu của chúng.
- Trang Đánh giá chỉ hiện từng điều kiện đạt hay chưa và một link nguồn. Câu trích dẫn, bản dịch và lời giải thích vẫn được lưu và trả về trong API để quản trị viên kiểm tra.
- Kiểm thử không cần database: `python -m unittest tests.test_rules`.

## Học bổng do sinh viên đề xuất

Sinh viên bấm **Đề xuất học bổng** ở trang Học bổng, gửi link hoặc PDF. Backend lưu vào `scholarship_submissions` rồi gọi hệ thống Multi-Agent của thư mục `agents` chạy nền, từng cái một (xem mục **Kết nối với hệ thống Multi-Agent**). Học bổng chỉ lên trang sau khi quản trị viên tự kiểm tra nguồn là thật và bấm duyệt trên trang Quản trị.

- Mặc định tìm `agents` cạnh thư mục `antigravity` và dùng `agents/.venv`. Đặt ở chỗ khác thì thêm `AGENTS_DIR`, `AGENTS_PYTHON` vào `backend/.env`. Khóa Gemini vẫn nằm trong `agents/.env`.
- Mỗi sinh viên gửi tối đa 5 học bổng một ngày. Link hoặc tệp trùng bị từ chối.
- Tắt server giữa chừng thì lần chạy sau tự làm tiếp.
- Database cũ cần chạy `python -m app.migrate`.

## Đăng nhập

Trang mở đầu → **Bắt đầu** → đăng nhập hoặc đăng ký bằng email, Google hoặc Facebook. Mỗi tài khoản có hồ sơ, tài liệu, học bổng quan tâm và mốc hạn nộp riêng. Cách bật Google và Facebook, lấy lại hồ sơ cũ, đặt lại mật khẩu: [docs/DANG_NHAP.md](docs/DANG_NHAP.md).

- Database cũ cần chạy `python -m app.migrate`.
- Mật khẩu lưu dạng băm scrypt. Phiên đăng nhập dài 30 ngày, nằm trong cookie HttpOnly. Sai mật khẩu 5 lần thì email đó phải chờ 10 phút.
- Ảnh đại diện được cắt vuông 512×512, lưu lại thành JPG và bỏ thông tin ẩn như vị trí chụp.
- Chưa có: xác minh email, tự đặt lại mật khẩu qua email.
- Kiểm thử không cần database: `python -m unittest tests.test_accounts`.

## Đối chiếu tài liệu với hồ sơ

Bảng điểm và chứng chỉ (IELTS, TOEFL iBT, GRE, giải thưởng) đi theo một luồng: tải lên, hệ thống đọc, sinh viên xác nhận, rồi so với những gì đã khai trong hồ sơ: **Trùng khớp**, **Khác nhau** hoặc **Mới**. Chi tiết ở [docs/OCR.md](docs/OCR.md).

- Bị chặn: tên trên tài liệu khác tên trong hồ sơ, điểm tổng không khớp điểm từng phần, chứng chỉ hết hạn (IELTS và TOEFL 2 năm, GRE 5 năm).
- Hồ sơ không tự thay đổi. Sinh viên bấm nút để sửa theo tài liệu hoặc thêm thông tin mới (`POST /documents/{id}/apply`). Trang Hồ sơ có khung **Đối chiếu với tài liệu**, liệt kê cả những mục chưa có tài liệu.
- Hệ thống không phát hiện được tài liệu giả.
- Kiểm thử: `python -m unittest tests.test_documents`.

## Bổ sung OCR bảng điểm

Chọn phân loại **Bảng điểm** rồi tải PNG/JPG/PDF. Server đọc OCR và lưu bản nháp; giao diện mở màn hình đối chiếu bản gốc, chỉnh họ tên, trường, GPA/thang điểm và các dòng môn học. Không tự xác minh ngay cả khi điểm tin cậy cao. Chỉ khi người dùng xác nhận rõ ràng mới chuyển sang `verified`; cập nhật GPA hồ sơ là lựa chọn riêng, mặc định tắt.

Ảnh khó đọc có trạng thái yêu cầu chụp lại; có thể chụp bằng camera trên thiết bị hỗ trợ hoặc tải bản rõ hơn. Việc thay file giữ ID và liên kết học bổng, hủy kết quả xác nhận cũ của tài liệu. Không tự hoàn tác GPA đã được người dùng cập nhật trước đó.

Database mới dùng schema đã bổ sung `documents.ocr_result`. Database đã có dữ liệu cần áp dụng **một lần** `database/migrations/001_document_ocr.sql` trước khi chạy bản backend này. Tệp migration chỉ được viết, chưa được thực thi.
