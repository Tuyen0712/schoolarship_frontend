"""Publish scholarships approved by the admin tool (approved.json) to the website database.

python -m app.import_scholarships --file D:\\thanhtuyen\\agents\\data\\catalog\\approved.json --check
python -m app.import_scholarships --file D:\\thanhtuyen\\agents\\data\\catalog\\approved.json
Add --remove-demo to delete the sample scholarships that came with seed.sql.
"""

import argparse
from datetime import date, datetime
import json
from pathlib import Path
import re
import sys
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID, uuid5

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import Scholarship, ScholarshipCriterion
from app.services.rules import DEGREES, check_rule_set

# The id is derived from the admin's short name, so importing again updates the same row and keeps bookmarks and documents.
NAMESPACE = UUID("6f0f3c1e-6c0b-4c53-9a52-6f6a2f4f8d10")
CATEGORIES = {"gpa": "gpa", "class_rank_top_percent": "gpa", "uk_degree_class": "gpa", "ielts": "language", "ielts_min_section": "language",
              "toefl_ibt": "language", "toefl_ibt_min_section": "language", "toefl_essentials": "language", "duolingo": "language",
              "other_english_certificate_met": "language", "english_exemption": "language", "work_experience": "experience", "work_hours": "experience",
              "post_graduation_work_years": "experience", "target_degree": "degree", "bachelor_completed": "degree", "previous_level_graduated": "degree",
              "graduates_within_allowed_time": "degree", "relevant_postgraduate_degree": "degree"}
LEVELS = {"bachelor": "Cử nhân", "master": "Thạc sĩ", "phd": "Tiến sĩ"}
STAGES = {"university_application": "nộp hồ sơ vào trường", "scholarship_application": "nộp hồ sơ học bổng", "supporting_documents": "nộp giấy tờ bổ sung"}
# Extracted, worth knowing, but never used to accept or refuse a student.
NOTE_TYPES = ("obligation", "selection", "preference", "renewal", "informational")
COMMANDS = {"hạn nộp (--deadline, dạng 06/10/2026)": "deadline", "loại tài trợ (--funding full hoặc partial)": "funding", "bậc học (--level bachelor, master, phd, cách nhau bằng dấu phẩy)": "level"}


class ImportProblem(ValueError):
    """This scholarship cannot be published yet; the message tells the admin what to do."""


def parse_date(text: Any) -> Optional[date]:
    for pattern in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(str(text).strip(), pattern).date()
        except ValueError:
            pass
    return None


def extracted(record: Dict[str, Any], key: str) -> Optional[str]:
    """A value typed by the admin wins over the one the LLM extracted."""
    value = record.get("admin_fields", {}).get(key) or ((record.get("scholarship") or {}).get(key) or {}).get("value")
    return value.strip() if isinstance(value, str) and value.strip() else None


def only_deadline(record: Dict[str, Any]) -> Optional[date]:
    """Use an extracted date only when there is exactly one; with several, the admin must say which one counts."""
    typed = record.get("admin_fields", {}).get("deadlines")
    if typed:
        return parse_date(typed)
    items = ((record.get("scholarship") or {}).get("deadlines") or {}).get("value") or []
    return parse_date(items[0]["date_text"]) if len(items) == 1 else None


def points(text: Optional[str]) -> List[str]:
    """Separate points are divided by "; " or a new line; a single long sentence stays one point."""
    return [item[:1].upper() + item[1:] for item in (part.strip(" .;•-") for part in re.split(r";\s+|\n+", text or "")) if item][:20]


def key_dates(record: Dict[str, Any], deadline: date) -> List[Dict[str, str]]:
    """Every date a student should track: the main deadline, the admin's dates, and the extracted ones that are exact days."""
    found = {deadline: "Hạn nộp học bổng"}
    items = [(item["date"], item["title"]) for item in record.get("milestones") or []]
    for item in ((record.get("scholarship") or {}).get("deadlines") or {}).get("value") or []:
        items.append((item["date_text"], STAGES.get(item.get("stage")) or item.get("note") or "Mốc trong nguồn"))
    for text, title in items:
        day = parse_date(text)
        if day:
            found.setdefault(day, title[:1].upper() + title[1:200])
    return [{"date": day.isoformat(), "title": title} for day, title in sorted(found.items())]


def other_deadlines(record: Dict[str, Any], chosen: date) -> str:
    """The table keeps one deadline; the remaining dates of the source are shown in the description."""
    items = ((record.get("scholarship") or {}).get("deadlines") or {}).get("value") or []
    rest = [f"{item['date_text']} ({STAGES.get(item.get('stage')) or item.get('note') or 'xem trang chính thức'})" for item in items if parse_date(item["date_text"]) != chosen]
    return f" Các mốc khác trong nguồn: {'; '.join(rest)}." if rest else ""


def read_levels(record: Dict[str, Any]) -> Tuple[List[str], bool]:
    """Return the degree levels and whether the rules already check them."""
    rules = [rule for rule in record["rules"] if rule["field"] == "target_degree" and rule["condition_type"] == "mandatory" and rule["operator"] in {"equals", "in"}]
    codes = [value for rule in rules for value in rule["values"]]
    typed = record.get("admin_fields", {}).get("level")
    if typed:
        codes = [item.strip() for item in typed.split(",") if item.strip()]
    unknown = sorted(set(codes) - set(LEVELS))
    if unknown:
        raise ImportProblem(f"website chưa có bậc: {', '.join(unknown)}")
    return [LEVELS[code] for code in LEVELS if code in codes], bool(rules)


def mandatory_tree(record: Dict[str, Any], mandatory: set) -> List[Dict[str, Any]]:
    """Leave preferences and other non-mandatory rules out of the tree, then groups that became empty."""
    others = {rule["id"] for rule in record["rules"]} - mandatory
    groups = [{**group, "members": [member for member in group["members"] if member not in others]} for group in record["groups"]]
    while True:
        empty = {group["id"] for group in groups if not group["members"]}
        if not empty:
            return groups
        groups = [{**group, "members": [member for member in group["members"] if member not in empty]} for group in groups if group["id"] not in empty]


def build_rule_set(record: Dict[str, Any], levels: List[str], level_is_checked: bool) -> Dict[str, Any]:
    texts, translations = record.get("short_texts", {}), record.get("quote_translations", {})
    mandatory = [rule for rule in record["rules"] if rule["condition_type"] == "mandatory"]
    keys = {rule["id"]: f"r{number}" for number, rule in enumerate(mandatory, 1)}
    source_groups = mandatory_tree(record, set(keys))
    groups = {group["id"]: f"g{number}" for number, group in enumerate(source_groups, 1)}
    rules = [{"key": keys[rule["id"]], "field": rule["field"], "operator": rule["operator"], "values": rule["values"], "gpa_scale": rule["gpa_scale"],
              "short": texts.get(rule["id"]) or rule["description"], "quote": rule["evidence_quote"],
              "quote_vi": translations.get(rule["id"])} for rule in mandatory]
    try:
        tree = [{"id": groups[group["id"]], "operator": group["operator"], "members": [{**keys, **groups}[member] for member in group["members"]]} for group in source_groups]
        root = groups[record["root_group"]]
    except KeyError as exc:
        raise ImportProblem(f"cây điều kiện tham chiếu {exc} không tồn tại") from exc
    if not level_is_checked:
        # The source did not give a usable rule for the level, so the admin's answer is checked instead.
        rules.insert(0, {"key": "level", "field": "target_degree", "operator": "in", "values": [DEGREES[level] for level in levels], "gpa_scale": None,
                         "short": f"Dành cho bậc {' hoặc '.join(levels)}", "quote": "Do quản trị viên nhập khi duyệt, không phải trích từ trang nguồn."})
        tree.append({"id": "with_level", "operator": "AND", "members": ["level", root]})
        root = "with_level"
        inner = next(group for group in tree if group["id"] == tree[-1]["members"][1])
        if inner["operator"] == "AND":  # Keep one flat list of requirements for the score.
            tree[-1]["members"] = ["level", *inner["members"]]
            tree.remove(inner)
    notes = [{"type": rule["condition_type"], "text": texts.get(rule["id"]) or rule["description"], "quote": rule["evidence_quote"], "quote_vi": translations.get(rule["id"])}
             for kind in NOTE_TYPES for rule in record["rules"] if rule["condition_type"] == kind]
    rule_set = {"notes": notes, "key_dates": key_dates(record, only_deadline(record)), "source_id": record["id"], "approved_at": record["approved_at"], "approved_by": record["approved_by"], "rules": rules, "groups": tree, "root_group": root}
    try:
        check_rule_set(rule_set)
    except ValueError as exc:
        raise ImportProblem(str(exc)) from exc
    return rule_set


def prepare(record: Dict[str, Any]) -> Dict[str, Any]:
    """Check one approved scholarship and return the column values."""
    typed = record.get("admin_fields", {})
    levels, level_is_checked = read_levels(record)
    deadline, funding = only_deadline(record), {"full": "Toàn phần", "partial": "Bán phần"}.get(typed.get("funding"))
    present = {"deadline": deadline, "funding": funding, "level": levels}
    missing = [text for text, key in COMMANDS.items() if not present[key]]
    missing += [text for text, value in (("tên (--name)", extracted(record, "name")), ("đơn vị (--provider)", extracted(record, "provider")),
                                         ("quốc gia (--country)", extracted(record, "country"))) if not value]
    if missing:
        raise ImportProblem("còn thiếu " + ", ".join(missing))
    location = record["source"]["location"]
    benefits, remarks = points(extracted(record, "benefits")), points(typed.get("remarks"))
    rule_set = build_rule_set(record, levels, level_is_checked)
    intro = " ".join((typed.get("intro") or "").split())
    rule_set.update(benefits=benefits, remarks=remarks, info={
        "intro": intro, "not_covered": points(typed.get("not_covered")), "steps": points(typed.get("steps")), "terms": points(typed.get("terms")),
        "sources": [link for link in re.split(r"[;\s]+", typed.get("info_sources") or "") if re.match(r"https?://\S+$", link)]})
    return {
        "name": extracted(record, "name")[:255], "organization": extracted(record, "provider")[:255], "country": extracted(record, "country")[:100],
        "region": (typed.get("region") or extracted(record, "country"))[:100], "degree_levels": levels, "funding_type": funding,
        "funding_value": (typed.get("funding_value") or "Xem trang chính thức")[:100], "deadline": deadline, "cycle": str(deadline.year),
        "summary": intro or (". ".join([*benefits, *remarks]) + "." if benefits else f"Học bổng của {extracted(record, 'provider')}. Xem quyền lợi trên trang chính thức.") + other_deadlines(record, deadline),
        "official_url": location if location.startswith(("http://", "https://")) else None,
        # The rules were read and approved by a person; this is not a measured accuracy.
        "agent_confidence": 100, "rule_set": rule_set,
    }


def free_code(db: Session, source_id: str, wanted: Optional[str], own_id: UUID) -> str:
    base = re.sub(r"[^A-Z0-9]", "", (wanted or source_id).upper())[:5 if not wanted else 16] or "HB"
    taken = {code for code, row_id in db.query(Scholarship.code, Scholarship.id) if row_id != own_id}
    return next(code for code in (base, *(f"{base[:13]}{number}" for number in range(2, 1000))) if code not in taken)


def save(db: Session, record: Dict[str, Any], values: Dict[str, Any]) -> str:
    row_id = uuid5(NAMESPACE, record["id"])
    row = db.get(Scholarship, row_id)
    action = "cập nhật" if row else "thêm mới"
    code = free_code(db, record["id"], record.get("admin_fields", {}).get("code"), row_id)
    if row is None:
        row = Scholarship(id=row_id, code=code)
        db.add(row)
    for name, value in {**values, "code": code}.items():
        setattr(row, name, value)
    row.criteria.clear()
    db.flush()
    rules, host = values["rule_set"]["rules"], re.sub(r"^https?://(www\.)?", "", record["source"]["location"])
    if record["source"].get("summary"):  # The quote is from a Vietnamese summary of that page, not from the page itself.
        host = f"Bản tóm tắt tiếng Việt từ {host}"
    host = host[:255]
    weight = max(1, min(100, round(100 / len(rules))))
    for order, rule in enumerate(rules, 1):
        row.criteria.append(ScholarshipCriterion(
            criterion_key=rule["key"], label=rule["short"][:255], category=CATEGORIES.get(rule["field"], "other"), weight=weight, required_summary=rule["short"],
            quote_text=rule["quote"], quote_source=host, quote_section=f"Duyệt ngày {record['approved_at'][:10]}",
            agent_reasoning_met="Hồ sơ đạt điều kiện.", agent_reasoning_partial="Cần xác nhận thêm.", agent_reasoning_missing="Hồ sơ không đạt điều kiện.",
            action_if_not_met=f"Kiểm tra điều kiện: {rule['short']}", sort_order=order))
    return f"{action} ({code})"


def run(db: Session, records: List[Dict[str, Any]], *, check_only: bool, remove_missing: bool, remove_demo: bool = False) -> Tuple[List[str], int]:
    lines, problems = [], 0
    demo = db.query(Scholarship).filter(Scholarship.rule_set.is_(None)).all() if remove_demo else []
    for row in demo:
        lines.append(f"{row.code} {row.name}: học bổng mẫu, {'sẽ xóa' if check_only else 'đã xóa'}")
        if not check_only:
            db.delete(row)
    if demo and not check_only:
        db.flush()  # Frees their codes for the real scholarships below.
    for record in records:
        try:
            values = prepare(record)
            lines.append(f"{record['id']}: " + ("sẵn sàng" if check_only else save(db, record, values)))
        except ImportProblem as exc:
            problems += 1
            lines.append(f"{record['id']}: CHƯA ĐƯA LÊN, {exc}")
    approved = {uuid5(NAMESPACE, record["id"]) for record in records}
    for row in db.query(Scholarship).filter(Scholarship.rule_set.isnot(None)).all():
        if row.id not in approved:
            if remove_missing and not check_only:
                db.delete(row)
                lines.append(f"{row.name}: đã gỡ khỏi website")
            else:
                lines.append(f"{row.name}: không còn trong danh sách duyệt nhưng vẫn ở trên website. Thêm --remove-missing để gỡ (xóa cả mốc và theo dõi của nó)")
    return lines, problems


def main(argv: Optional[List[str]] = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--file", type=Path, required=True, help="approved.json của công cụ admin")
    parser.add_argument("--check", action="store_true", help="Chỉ kiểm tra, không ghi database")
    parser.add_argument("--remove-missing", action="store_true", help="Gỡ học bổng không còn được duyệt")
    parser.add_argument("--remove-demo", action="store_true", help="Xóa học bổng mẫu của seed.sql, cùng mốc và đánh dấu của chúng")
    args = parser.parse_args(argv)
    try:
        records = json.loads(args.file.read_text(encoding="utf-8-sig"))
        with SessionLocal() as db:
            lines, problems = run(db, records, check_only=args.check, remove_missing=args.remove_missing, remove_demo=args.remove_demo)
            if not args.check:
                db.commit()
    except SQLAlchemyError as exc:
        print(f"Lỗi database: {getattr(exc, 'orig', None) or type(exc).__name__}\nNếu báo thiếu cột rule_set, chạy trước: python -m app.migrate", file=sys.stderr)
        return 2
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Không đọc được {args.file}: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 2
    print("\n".join(lines) or "Danh sách duyệt đang trống")
    if problems:
        print("\nNhập phần thiếu bằng: python -m scholarship_admin set MA ..., rồi approve lại và chạy lệnh này lần nữa")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
