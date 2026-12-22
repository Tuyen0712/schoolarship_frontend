"""Local OCR: machine suggestions are never treated as user-confirmed data."""
import logging
import re
from collections import OrderedDict
from pathlib import Path
from threading import Lock

from app.config import settings

logger = logging.getLogger(__name__)
# PDFium is not thread-safe; serialize all rendering and OCR work in this process.
_OCR_LOCK = Lock()


def _number(value):
    return float(value.replace(",", ".")) if value else None


def _extract_fields(lines):
    fields = {"full_name": "", "university": "", "gpa": None, "gpa_scale": None, "courses": []}
    warnings = []
    candidates = []
    for line in lines:
        name = re.search(r"(?:họ\s*(?:và\s*)?tên|full\s*name|student\s*name)\s*[:：]\s*(.+)", line, re.I)
        if name and not fields["full_name"]:
            fields["full_name"] = name.group(1).strip()[:150]
        school = re.search(r"(?:trường|university|institution)\s*[:：]\s*(.+)", line, re.I)
        if school and not fields["university"]:
            fields["university"] = school.group(1).strip()[:255]
        # Do not infer a scale from the value, or calculate a GPA from partial rows.
        gpa = re.search(
            r"(?:cumulative\s+gpa|cgpa|gpa|điểm\s*trung\s*bình\s*(?:tích\s*lũy)?)\s*[:=：]?\s*"
            r"(\d{1,2}(?:[.,]\d{1,3})?)(?:\s*(?:/|trên|out\s+of)\s*(10|4)(?:[.,]0+)?)?",
            line, re.I,
        )
        if gpa:
            candidates.append((_number(gpa.group(1)), int(gpa.group(2)) if gpa.group(2) else None))
        # Conservative supported row layout: course code, title, credits, grade.
        # Other layouts remain in raw text for manual entry, never silently guessed.
        row = re.match(
            r"^([A-Z]{2,8}[- ]?\d{2,5})\s+(.+?)\s+(\d(?:[.,]\d)?)\s+"
            r"(10(?:[.,]0+)?|[0-9](?:[.,]\d{1,2})?|[A-F][+-]?)$", line,
        )
        if row and len(fields["courses"]) < 200:
            fields["courses"].append({"name": f"{row.group(1)} {row.group(2)}"[:200],
                                      "credits": _number(row.group(3)), "score": row.group(4)})
    unique = list(dict.fromkeys(candidates))
    if len(unique) == 1 and unique[0][0] <= (unique[0][1] or 10):
        fields["gpa"], fields["gpa_scale"] = unique[0]
    elif unique:
        warnings.append("Có nhiều giá trị GPA hoặc điểm không hợp lệ. Hãy nhập GPA tích lũy và thang điểm từ bản gốc.")
    if not fields["full_name"]:
        warnings.append("Chưa nhận diện được họ tên; bạn cần điền lại từ bản gốc.")
    if not fields["university"]:
        warnings.append("Chưa nhận diện được trường; bạn cần điền lại từ bản gốc.")
    if fields["gpa"] is None or fields["gpa_scale"] is None:
        warnings.append("GPA/thang điểm chưa rõ. Hãy đối chiếu và bổ sung; hệ thống không tự suy đoán thang điểm.")
    warnings.append("Danh sách môn có thể chưa đầy đủ hoặc lệch cột. Đối chiếu từng môn, tín chỉ và điểm với tất cả trang gốc.")
    return fields, warnings


# A PDF exported from software already contains its text; a scan has none or almost none.
MIN_PDF_TEXT = 60


def extract_transcript(path: Path, extract=_extract_fields):
    """extract: turns the lines of text into (fields, warnings). Certificates pass their own function."""
    result = {"status": "failed", "message": "", "raw_text": "", "fields": {},
              "warnings": [], "pages": [], "confidence": 0}
    if not _OCR_LOCK.acquire(blocking=False):
        return {**result, "message": "Bộ đọc tài liệu đang bận. Vui lòng thử quét lại sau."}
    try:
        try:
            from PIL import Image, ImageOps, ImageStat, UnidentifiedImageError
            import pytesseract
            import pypdfium2 as pdfium
        except Exception:
            logger.exception("OCR dependencies could not be loaded")
            return {**result, "message": "Server chưa cài đủ thư viện OCR. Liên hệ người quản lý để cài dependencies OCR."}
        pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd
        all_lines = []
        page_results = []

        def read_image(source, page_number):
            if source.width * source.height > 24_000_000:
                raise ValueError("Ảnh quá lớn để xử lý. Xuất lại mỗi trang tối đa 24 megapixel.")
            with ImageOps.exif_transpose(source) as oriented:
                with oriented.convert("RGB") as rgb:
                    rgb.thumbnail((2600, 2600))
                    with ImageOps.grayscale(rgb) as gray:
                        contrast = ImageStat.Stat(gray).stddev[0]
                        data = pytesseract.image_to_data(
                            gray, lang=settings.ocr_languages,
                            config="--psm 6", output_type=pytesseract.Output.DICT,
                            timeout=settings.ocr_page_timeout,
                        )
                    groups = OrderedDict()
                    scores = []
                    uncertain_numbers = False
                    for index, word in enumerate(data["text"]):
                        word = word.strip()
                        confidence = float(data["conf"][index])
                        if not word or confidence < 0:
                            continue
                        scores.append(confidence)
                        if confidence < 50 and re.fullmatch(r"\d{1,2}(?:[.,]\d{1,3})?(?:/(?:4|10))?", word):
                            uncertain_numbers = True
                        key = (data["block_num"][index], data["par_num"][index], data["line_num"][index])
                        groups.setdefault(key, []).append(word)
                    lines = [" ".join(words) for words in groups.values()]
                    average = round(sum(scores) / len(scores)) if scores else 0
                    reasons = []
                    if min(rgb.size) < 700:
                        reasons.append("Ảnh có độ phân giải thấp.")
                    if contrast < 12:
                        reasons.append("Chữ và nền có độ tương phản thấp.")
                    if len(scores) < 12:
                        reasons.append("Đọc được quá ít chữ để đối chiếu.")
                    if uncertain_numbers:
                        reasons.append("Có chữ số có thể là điểm/tín chỉ được nhận dạng với độ tin cậy thấp.")
                    if average < settings.ocr_min_confidence or (scores and sum(s < 50 for s in scores) / len(scores) > 0.35):
                        reasons.append("Nhiều chữ/điểm được nhận dạng không chắc chắn; ảnh có thể mờ, nghiêng hoặc bị lóa.")
                    page_results.append({"page": page_number, "confidence": average, "issues": reasons})
                    all_lines.extend(lines)

        suffix = path.suffix.lower()
        if suffix == ".pdf":
            pdf = pdfium.PdfDocument(str(path))
            try:
                if not 1 <= len(pdf) <= settings.ocr_max_pages:
                    raise ValueError(f"Chỉ xử lý tối đa {settings.ocr_max_pages} trang mỗi tệp. Hãy chia PDF thành các tệp nhỏ hơn.")
                for index in range(len(pdf)):
                    page = pdf[index]
                    try:
                        textpage = page.get_textpage()
                        try:
                            text = textpage.get_text_range()
                        finally:
                            textpage.close()
                        if len("".join(text.split())) >= MIN_PDF_TEXT:
                            all_lines.extend(line.strip() for line in text.splitlines() if line.strip())
                            page_results.append({"page": index + 1, "confidence": 100, "issues": []})
                            continue
                        width, height = page.get_size()
                        if width <= 0 or height <= 0:
                            raise ValueError("Kích thước trang PDF không hợp lệ. Hãy xuất lại PDF.")
                        scale = min(2.5, 2600 / max(width, height))
                        bitmap = page.render(scale=scale)
                        try:
                            with bitmap.to_pil() as image:
                                read_image(image, index + 1)
                        finally:
                            bitmap.close()
                    finally:
                        page.close()
            finally:
                pdf.close()
        elif suffix in {".png", ".jpg", ".jpeg"}:
            with Image.open(path) as image:
                read_image(image, 1)
        else:
            return {**result, "message": "Chỉ đọc được PNG, JPG hoặc PDF. Hãy xuất DOC/DOCX sang PDF rồi tải lại."}

        fields, warnings = extract(all_lines)
        retake = any(page["issues"] for page in page_results)
        return {**result, "status": "retake_required" if retake else "awaiting_review",
                "message": "Ảnh chưa đủ rõ. Vui lòng chụp lại đủ trang, đặt máy thẳng, lấy nét chữ và tránh bóng/lóa."
                if retake else "Đã đọc xong. Hãy kiểm tra, sửa và xác nhận thông tin trước khi sử dụng.",
                "raw_text": "\n".join(all_lines)[:60000], "fields": fields, "warnings": warnings,
                "pages": page_results, "confidence": min((p["confidence"] for p in page_results), default=0)}
    except (FileNotFoundError, pytesseract.pytesseract.TesseractNotFoundError):
        return {**result, "message": "Ảnh chụp và PDF quét cần phần mềm Tesseract, server chưa tìm thấy. Cài Tesseract rồi đặt TESSERACT_CMD, hoặc tải bản PDF gốc có thể bôi đen chữ."}
    except pytesseract.pytesseract.TesseractError:
        return {**result, "message": "Bộ OCR chưa đọc được tài liệu. Kiểm tra gói ngôn ngữ vie/eng và cấu hình Tesseract."}
    except RuntimeError:
        return {**result, "message": "OCR vượt thời gian xử lý hoặc PDF không đọc được. Thử lại, chia nhỏ hoặc xuất lại PDF không khóa."}
    except (ValueError, UnidentifiedImageError, Image.DecompressionBombError) as exc:
        return {**result, "message": str(exc) if isinstance(exc, ValueError) else "Tệp ảnh không đọc được. Hãy tải lại ảnh PNG/JPG rõ nét."}
    except Exception:
        logger.exception("Transcript OCR failed")
        return {**result, "message": "Không xử lý được tài liệu. Vui lòng thử lại hoặc tải bản PDF/ảnh khác."}
    finally:
        _OCR_LOCK.release()
