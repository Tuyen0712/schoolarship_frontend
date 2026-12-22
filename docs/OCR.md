# Đọc tài liệu và đối chiếu với hồ sơ

## Bổ sung: chứng chỉ và đối chiếu

1. Loại **Chứng chỉ** được đọc như bảng điểm. Hệ thống nhận ra IELTS, TOEFL iBT, GRE; loại khác nhập tên giải thưởng và đơn vị cấp.
2. PDF có sẵn chữ (bôi đen được) được đọc trực tiếp, không cần Tesseract. Ảnh và PDF quét vẫn cần Tesseract.
3. `POST /{id}/confirm-certificate` nhận `run_id`, `fields`, `acknowledged`. Cả hai loại đều qua `services/evidence.py`:

| Kiểm tra | Không đạt thì |
|---|---|
| Tên trên tài liệu giống tên hồ sơ (bỏ dấu, không xét thứ tự) | Chặn |
| Tên máy đọc được là của người khác, dù đã gõ lại ô họ tên | Chặn |
| Điểm tổng khớp điểm từng phần | Chặn |
| Chứng chỉ còn hạn | Chặn |
| Tên, điểm, GPA, trường có trong chữ đọc được từ tệp | Vẫn nhận, ghi "cần xem lại" |

4. Sau khi xác nhận, giao diện so từng mục với hồ sơ (`src/utils/evidence.ts`): trùng khớp, khác nhau, hoặc mới. Xác nhận không tự đổi hồ sơ. `POST /{id}/apply` với `part` là `university`, `gpa`, `score` hoặc `achievement` mới chép mục đó vào hồ sơ. `ocr_result` lưu `checks`, `evidence_level`, `achievement_id`.
5. Quét lại, thay tệp hoặc xóa tài liệu thì mục đó trở lại "chưa có tài liệu", và thành tích do nó tạo bị gỡ. Điểm số đã ghi vào hồ sơ không tự hoàn tác.

Các kiểm tra này phát hiện nhầm tệp, gõ sai và hết hạn. Chúng **không chứng minh tài liệu là thật**; muốn vậy phải tra cứu với đơn vị cấp.

Phần bên dưới mô tả luồng bảng điểm ban đầu.

---

# OCR bảng điểm và xác nhận của người dùng

Trạng thái bàn giao: chỉ viết/rà soát mã nguồn. Chưa cài thư viện hoặc Tesseract, chưa chạy OCR, SQL, build, ứng dụng hay kiểm thử. Chưa đo độ chính xác với bảng điểm thực tế.

## Luồng sử dụng

1. Tải tài liệu với phân loại **Bảng điểm**. Server lưu file rồi chạy OCR cục bộ. Không gửi tài liệu đến dịch vụ bên ngoài.
2. PNG/JPG được đọc trực tiếp; PDF được dựng thành ảnh từng trang. PDF tối đa 3 trang/tệp, file tối đa 20 MB, ảnh đầu vào tối đa 24 megapixel. DOC/DOCX cần xuất thành PDF.
3. Kết quả chỉ là bản nháp. Nếu ảnh nhỏ, ít chữ, tương phản thấp, nhiều từ/chữ số không chắc chắn, trạng thái là `retake_required`. Giao diện hiển thị lý do theo trang và hướng dẫn chụp lại; không cho xác nhận dữ liệu từ lượt đọc đó.
4. Ảnh đọc được chuyển sang `awaiting_review`. Người dùng xem bản gốc và văn bản OCR, sửa họ tên, trường, GPA/thang điểm, bổ sung/xóa/sửa dòng môn học, tín chỉ và điểm.
5. Bắt buộc đánh dấu đã đối chiếu rồi nhấn **Xác nhận thông tin bảng điểm**. Khi đó mới chuyển tài liệu sang `verified`. Hồ sơ không tự bị ghi đè.
6. Chụp/tải lại giữ ID tài liệu và các liên kết học bổng. Kết quả OCR và xác nhận trước đó của tài liệu bị hủy. GPA đã xác nhận vào hồ sơ từ trước không tự hoàn tác; cần xác nhận lại nếu muốn đổi.

Kết quả OCR gốc (`fields`, `raw_text`) được giữ riêng với dữ liệu đã sửa (`reviewed_fields`), thời điểm xác nhận và ID hồ sơ. Kết quả cũ không được xác nhận sau khi đã có lượt quét/file mới. Gửi lại cùng xác nhận sau mất kết nối không ghi GPA lần nữa. Để sửa một kết quả đã xác nhận, quét lại rồi xác nhận mới.

## Chuẩn bị môi trường khi muốn chạy sau này

- Cài các dependency trong `backend/requirements.txt` như hướng dẫn README.
- Cài ứng dụng **Tesseract OCR** riêng, kèm dữ liệu ngôn ngữ `vie` và `eng`. Gói Python `pytesseract` chỉ là lớp gọi Tesseract, không cài thay engine.
- `backend/.env` đã có `TESSERACT_CMD=tesseract`, `OCR_LANGUAGES=vie+eng`. Nếu Tesseract chưa nằm trong PATH, đặt đường dẫn executable, ví dụ `TESSERACT_CMD='C:/Program Files/Tesseract-OCR/tesseract.exe'`.
- `OCR_MIN_CONFIDENCE=75`: ngưỡng điểm OCR trung bình trên mỗi trang. Đây là heuristic, không phải xác suất đúng. `OCR_MAX_PAGES=3`, `OCR_PAGE_TIMEOUT=10` giây mỗi trang; giới hạn hiện tại của cấu hình là 3 trang và 10 giây/trang.
- Database mới: schema đã có cột JSONB `documents.ocr_result`. Database đã khởi tạo: áp dụng `database/migrations/001_document_ocr.sql` trước khi dùng backend mới. Migration thêm cột, không xóa tài liệu cũ. Không chạy lại toàn bộ schema/seed lên database đã có dữ liệu.
- Các bản ghi tài liệu seed không có file gốc. Cần tải bảng điểm thật lên hoặc dùng chức năng thay file.

Không có lệnh nào trong các bước trên được thực hiện trong lần chỉnh sửa này.

Tài liệu tham khảo: [pytesseract — cài engine, image_to_data và timeout](https://pypi.org/project/pytesseract/), [pypdfium2 — dựng trang PDF và giới hạn luồng xử lý](https://pypdfium2.readthedocs.io/en/stable/python_api.html).

## API

Các endpoint có prefix `/api/v1/documents`:

| Endpoint | Hành vi |
|---|---|
| `POST /upload` | Tự OCR nếu category là Bảng điểm; loại khác vẫn kiểm tra thủ công |
| `POST /{id}/ocr` | Đọc lại file hiện tại; hủy xác nhận trước đó của tài liệu |
| `POST /{id}/replace` | Multipart `file`; thay tệp, giữ liên kết rồi OCR lại |
| `POST /{id}/confirm-transcript` | Nhận `run_id`, `fields`, `acknowledged: true` |
| `GET /{id}/preview` | Xem ảnh/PDF gốc trong giao diện |

GET danh sách tài liệu trả thêm `ocr_result`: `status`, `run_id`, `raw_text`, `fields`, `warnings`, `pages`, `confidence`; sau xác nhận có `reviewed_fields`, `confirmed_at`.

`fields` gồm `full_name`, `university`, `gpa`, `gpa_scale` (4 hoặc 10), `courses` (tối đa 200 dòng; mỗi dòng có `name`, `score`, `credits` có thể null). GPA phải hữu hạn, không âm và không vượt thang điểm. Điểm môn lưu dạng chuỗi để hỗ trợ cả điểm chữ và số; không tự quy đổi sang GPA.

PATCH tài liệu thông thường không được xác minh bảng điểm hoặc ghi đè kết quả OCR. Thao tác xác nhận từ lượt quét cũ, ảnh yêu cầu chụp lại hoặc lượt OCR lỗi trả 409. Thiếu engine/ngôn ngữ, timeout hoặc PDF lỗi được lưu ở trạng thái `failed`, với hướng xử lý riêng; không coi đó là bằng chứng ảnh mờ.

## Giới hạn cần biết

- Trích xuất trường dùng nhãn và quy tắc đơn giản. Chỉ tự tách dòng môn có cấu trúc mã môn + tên môn + tín chỉ + điểm. Bố cục khác cần sửa/thêm từ văn bản OCR và bản gốc. Không suy đoán thang điểm hoặc tự tính GPA từ danh sách môn có thể thiếu.
- Chất lượng dựa trên độ phân giải, tương phản, lượng chữ và độ tin cậy OCR. Chưa có mô hình chuyên phát hiện mất góc, thiếu trang, giả mạo hoặc chữ viết tay. Ảnh đủ ngưỡng vẫn có thể đọc sai; luôn cần người dùng đối chiếu.
- Camera phụ thuộc thiết bị/trình duyệt; máy tính có thể hiển thị hộp chọn file. PNG/JPG được hỗ trợ, ảnh HEIC cần chuyển định dạng.
- OCR chạy đồng bộ, có giới hạn thời gian mỗi trang. Trong một tiến trình, chỉ một lượt OCR được xử lý để bảo vệ PDFium; yêu cầu khác nhận trạng thái bận để thử lại. Không có hàng đợi nền. Nếu request bị ngắt, tải lại dữ liệu trước khi gửi lại; sau 90 giây có thể thử lại trạng thái `processing` bị treo.
- Khi thay tệp, file cũ tạm được giữ trên đĩa để không xung đột với lượt xử lý cũ; chưa có cơ chế dọn phiên bản tự động. API chỉ phục vụ tệp hiện tại.
- Ứng dụng vẫn dùng hồ sơ local mặc định, chưa bổ sung xác thực danh tính hay phân quyền đa người dùng.
