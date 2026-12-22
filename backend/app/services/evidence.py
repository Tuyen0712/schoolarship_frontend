"""Check a confirmed document against its scan and its owner, and copy parts of it to the profile on request.

These checks find wrong files, typing mistakes and expired results. They cannot prove that a document is genuine.
"""

from datetime import date
from difflib import SequenceMatcher
import math
import re
from typing import Any, Dict, List, Optional
import unicodedata
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import AcademicAchievement, Document, StudentProfile

REVIEWED_CATEGORIES = {"Bảng điểm", "Chứng chỉ"}
VALID_YEARS = {"IELTS": 2, "TOEFL iBT": 2, "GRE": 5}


def words(text: Any) -> List[str]:
    plain = unicodedata.normalize("NFD", str(text or "").replace("đ", "d").replace("Đ", "D"))
    return re.findall(r"[a-z0-9]+", "".join(char for char in plain if not unicodedata.combining(char)).lower())


def same_person(left: str, right: str) -> bool:
    """English certificates change the order of a Vietnamese name and drop its accents."""
    return bool(words(left)) and sorted(words(left)) == sorted(words(right))


def misread_name(read: str, name: str) -> bool:
    """One or two wrong letters are an OCR mistake; more than that is another person."""
    return SequenceMatcher(None, " ".join(sorted(words(read))), " ".join(sorted(words(name)))).ratio() >= 0.85


def number_in(value: Optional[float], text: str) -> bool:
    if value is None:
        return False
    numbers = {float(item.replace(",", ".")) for item in re.findall(r"(?<![\d.,])\d{1,3}(?:[.,]\d{1,3})?(?![\d])", text)}
    return any(abs(value - item) < 0.001 for item in numbers)


def add_years(day: date, years: int) -> date:
    try:
        return day.replace(year=day.year + years)
    except ValueError:  # 29 February
        return day.replace(year=day.year + years, day=28)


def check_document(category: str, fields: Dict[str, Any], raw_text: str, profile: StudentProfile, today: Optional[date] = None,
                   read_name: str = "") -> List[Dict[str, Any]]:
    """Every check: label, ok, detail, and blocking (the document cannot be used while it fails).

    read_name is the name the machine read, before the student edited it.
    """
    today, checks = today or date.today(), []

    def add(label: str, ok: bool, detail: str, blocking: bool = False) -> None:
        checks.append({"label": label, "ok": ok, "detail": detail, "blocking": blocking and not ok})

    matched = same_person(fields["full_name"], profile.full_name)
    add("Tên người nhận", matched, "Khớp với tên trong hồ sơ" if matched else
        f"Tên trên tài liệu là \"{fields['full_name']}\", tên trong hồ sơ là \"{profile.full_name}\". Kiểm tra lại tệp, hoặc sửa họ tên trong Hồ sơ", True)
    in_scan = set(words(profile.full_name)) <= set(words(raw_text))
    someone_else = bool(words(read_name)) and not in_scan and not misread_name(read_name, profile.full_name)
    add("Tên có trong bản quét", in_scan, "Tìm thấy tên trong chữ đọc được từ tệp" if in_scan else
        f"Tệp ghi tên \"{read_name}\", không phải tên trong hồ sơ. Nếu máy đọc sai, hãy tải bản rõ hơn" if someone_else else
        "Không tìm thấy tên này trong chữ đọc được từ tệp", someone_else)

    if category == "Bảng điểm":
        found = number_in(fields["gpa"], raw_text)
        add("GPA có trong bản quét", found, f"GPA {fields['gpa']:g}/{fields['gpa_scale']:g}" + ("" if found else " không thấy trong chữ đọc được từ tệp"))
        found = set(words(fields["university"])) <= set(words(raw_text))
        add("Trường có trong bản quét", found, fields["university"] if found else "Tên trường không thấy trong chữ đọc được từ tệp")
        return checks

    kind, sections = fields["certificate_type"], {name: value for name, value in (fields.get("sections") or {}).items() if value is not None}
    if kind == "Khác":
        found = set(words(fields["title"])) <= set(words(raw_text))
        add("Nội dung có trong bản quét", found, fields["title"] if found else "Tên giải thưởng không thấy trong chữ đọc được từ tệp")
        return checks

    values = [fields["overall"], *sections.values()] if kind != "GRE" else list(sections.values())
    found = bool(values) and all(number_in(value, raw_text) for value in values)
    add("Điểm có trong bản quét", found, "Mọi điểm đã nhập đều có trong tệp" if found else "Có điểm đã nhập không thấy trong chữ đọc được từ tệp")
    if len(sections) == (2 if kind == "GRE" else 4):
        total = sum(sections.values())
        expected = math.floor(total / 4 * 2 + 0.5) / 2 if kind == "IELTS" else total
        ok = abs(expected - fields["overall"]) < 0.001
        add("Điểm tổng khớp điểm từng phần", ok, f"Tổng {fields['overall']:g}" if ok else f"Từng phần cho ra {expected:g} nhưng điểm tổng là {fields['overall']:g}", True)
    issued = date.fromisoformat(str(fields["issued_on"]))
    expires = add_years(issued, VALID_YEARS[kind])
    ok = expires >= today
    add("Còn hiệu lực", ok, f"Đến {expires:%d/%m/%Y}" if ok else f"Đã hết hạn ngày {expires:%d/%m/%Y}", True)
    return checks


def require_usable(checks: List[Dict[str, Any]]) -> None:
    problems = [item["detail"] for item in checks if item["blocking"]]
    if problems:
        raise HTTPException(status_code=422, detail="Chưa dùng được tài liệu này: " + ". ".join(problems) + ".")


def apply_to_profile(db: Session, doc: Document, part: str, profile: StudentProfile) -> Dict[str, Any]:
    """Copy one part of a confirmed document. Returns what withdraw_evidence needs later. The caller commits."""
    result, fields = doc.ocr_result, doc.ocr_result["reviewed_fields"]
    kind = "Bảng điểm" if doc.category == "Bảng điểm" else fields["certificate_type"]
    allowed = {"Bảng điểm": {"university", "gpa"}, "Khác": {"achievement"}}.get(kind, {"score"})
    if part not in allowed:
        raise HTTPException(status_code=422, detail="Tài liệu này không có thông tin đó")
    if part == "university":
        profile.university = fields["university"]
    elif part == "gpa":
        profile.gpa, profile.gpa_scale = fields["gpa"], fields["gpa_scale"]
    elif part == "achievement":
        if result.get("achievement_id") and db.get(AcademicAchievement, UUID(result["achievement_id"])):
            return {}  # Pressed twice.
        item = AcademicAchievement(profile_id=profile.id, type=fields["achievement_type"], title=fields["title"], organization=fields["organization"],
                                   year=str(fields["issued_on"])[:4], note="")
        db.add(item)
        db.flush()
        return {"achievement_id": str(item.id)}
    elif kind == "GRE":
        profile.gre = int(fields["overall"])
    else:
        sections = [value for value in (fields.get("sections") or {}).values() if value is not None]
        extra = dict(profile.extra_facts or {})
        key = "ielts_min_section" if kind == "IELTS" else "toefl_ibt_min_section"
        if kind == "IELTS":
            profile.ielts = fields["overall"]
        else:
            profile.toefl = int(fields["overall"])
        extra.pop(key, None)  # The old lowest section belongs to another test.
        if len(sections) == 4:
            extra[key] = min(sections)
        profile.extra_facts = extra
    return {}


def withdraw_evidence(db: Session, doc: Document) -> None:
    """The document is read again, replaced or deleted: remove the achievement it created. Scores in the profile stay. The caller commits."""
    item_id = (doc.ocr_result or {}).get("achievement_id")
    item = db.get(AcademicAchievement, UUID(item_id)) if item_id else None
    if item:
        db.delete(item)
