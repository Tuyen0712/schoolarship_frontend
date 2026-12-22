"""Read suggestions from certificates. Like transcripts, nothing here counts until the student confirms it."""

import re
from typing import Any, Dict, List, Optional, Tuple

SECTIONS = {"listening": "listening", "reading": "reading", "writing": "writing", "speaking": "speaking",
            "verbal": r"verbal(?:\s+reasoning)?", "quantitative": r"quantitative(?:\s+reasoning)?"}
TYPE_SECTIONS = {"IELTS": ("listening", "reading", "writing", "speaking"), "TOEFL iBT": ("listening", "reading", "writing", "speaking"),
                 "GRE": ("verbal", "quantitative"), "Khác": ()}
LIMITS = {"IELTS": (0, 9), "TOEFL iBT": (0, 30), "GRE": (130, 170)}
MONTHS = {name: number for number, name in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1)}


def _score(text: str, label: str, low: float, high: float) -> Optional[float]:
    """The first number right after the label; a number outside the scale is not guessed."""
    found = re.search(label + r"\s*(?:band)?\s*(?:score)?\s*[:=]?\s*(\d{1,3}(?:[.,]\d)?)(?![\d.,]*\d)", text, re.I)
    if not found:
        return None
    value = float(found.group(1).replace(",", "."))
    return value if low <= value <= high else None


def _date(text: str) -> Optional[str]:
    """Only the test date is useful, and only when its order is clear."""
    found = re.search(r"(?:test\s+date|date\s+of\s+test|ngày\s+thi|issue\s+date|date\s+of\s+issue|ngày\s+cấp|date)\s*[:=]?\s*(\d{1,2})[\s/.-]+([A-Za-z]{3,9}|\d{1,2})[\s/.-]+(\d{4})", text, re.I)
    if not found:
        return None
    day, month, year = found.groups()
    number = int(month) if month.isdigit() else MONTHS.get(month[:3].lower())
    if not number or not 1 <= number <= 12 or not 1 <= int(day) <= 31:
        return None
    return f"{year}-{number:02d}-{int(day):02d}"


def _name(lines: List[str]) -> str:
    family = given = ""
    for line in lines:
        full = re.search(r"(?:họ\s*(?:và\s*)?tên|full\s*name|candidate\s*name|student\s*name|test\s*taker\s*name|^name|awarded\s+to|presented\s+to|trao\s+cho)\s*[:：]?\s+(.+)", line, re.I)
        if full:
            return full.group(1).strip(" :.")[:150]
        family_found = re.search(r"(?:family\s*name|last\s*name|surname)(?:\s*\(s\))?\s*[:：]?\s+([^\d:]+?)(?=\s+(?:first|given)\b|$)", line, re.I)
        given_found = re.search(r"(?:first|given)\s*name(?:\s*\(s\)|s)?\s*[:：]?\s+([^\d:]+)$", line, re.I)
        family = family or (family_found.group(1).strip() if family_found else "")
        given = given or (given_found.group(1).strip() if given_found else "")
    return f"{family} {given}".strip()[:150]


def extract_certificate_fields(lines: List[str]) -> Tuple[Dict[str, Any], List[str]]:
    text = " ".join(" ".join(lines).split())
    kind = "IELTS" if re.search(r"\bIELTS\b", text, re.I) else "TOEFL iBT" if re.search(r"\bTOEFL\b", text, re.I) else (
        "GRE" if re.search(r"\bGRE\b|Graduate Record Examination", text) else "Khác")
    fields: Dict[str, Any] = {"full_name": _name(lines), "certificate_type": kind, "overall": None, "sections": {}, "issued_on": _date(text),
                              "title": "", "organization": "", "achievement_type": "award"}
    warnings = []
    if kind != "Khác":
        low, high = LIMITS[kind]
        fields["sections"] = {name: _score(text, SECTIONS[name], low, high) for name in TYPE_SECTIONS[kind]}
        if kind == "IELTS":
            fields["overall"] = _score(text, "overall", 0, 9)
        elif kind == "TOEFL iBT":
            fields["overall"] = _score(text, r"(?:total|mybest\s+total)", 7, 120)
        elif all(fields["sections"].values()):
            fields["overall"] = sum(fields["sections"].values())
        if fields["overall"] is None:
            warnings.append("Chưa đọc được điểm tổng trên thang điểm quen dùng. Hãy điền lại từ bản gốc." + (
                " Phiếu TOEFL từ năm 2026 có thể dùng thang 1–6; hãy nhập điểm tương đương trên thang 120 nếu phiếu có ghi." if kind == "TOEFL iBT" else ""))
        if any(value is None for value in fields["sections"].values()):
            warnings.append("Chưa đọc đủ điểm từng phần thi. Hãy bổ sung từ bản gốc.")
        if not fields["issued_on"]:
            warnings.append("Chưa đọc được ngày thi; cần ngày thi để biết chứng chỉ còn hạn hay không.")
    else:
        heading = next((line for line in lines if re.search(r"giải|chứng nhận|bằng khen|giấy khen|certificate|award|prize|diploma", line, re.I)), "")
        fields["title"] = heading.strip()[:300]
        warnings.append("Không phải IELTS, TOEFL hay GRE. Hãy ghi tên giải thưởng hoặc chứng nhận và đơn vị cấp theo bản gốc.")
    if not fields["full_name"]:
        warnings.append("Chưa nhận diện được họ tên; bạn cần điền lại từ bản gốc.")
    return fields, warnings
