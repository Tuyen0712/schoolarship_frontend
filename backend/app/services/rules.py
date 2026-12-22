"""Judge a student by the AND/OR rules an admin approved. No database and no LLM here.

Every rule is "pass", "fail" or "unknown". Missing information is unknown, never a failure.
"""

from datetime import date, timedelta
import hashlib
import json
import re
from typing import Any, Dict, List, Optional, Tuple
import unicodedata

PASS, FAIL, UNKNOWN = "pass", "fail", "unknown"
DEGREES = {"Cử nhân": "bachelor", "Thạc sĩ": "master", "Tiến sĩ": "phd"}
HOME = "Việt Nam"
# Current level of study, lowest first. "Đang học đại học" has finished high school but holds no degree yet.
CURRENT_RANK = {"THPT": 0, "Đang học đại học": 1, "Cử nhân": 2, "Thạc sĩ": 3, "Tiến sĩ": 4}
# Level that must be finished before each target level.
NEEDED_BEFORE = {"bachelor": CURRENT_RANK["THPT"], "master": CURRENT_RANK["Cử nhân"], "phd": CURRENT_RANK["Thạc sĩ"]}
MAX_SCORE_WHEN_INELIGIBLE = 49
FIELD_NAMES = {"medicine": "Y khoa", "dentistry": "Nha khoa", "pharmacy": "Dược", "nursing": "Điều dưỡng", "public_health": "Y tế công cộng", "law": "Luật",
               "business": "Kinh doanh", "economics": "Kinh tế", "education": "Giáo dục", "engineering": "Kỹ thuật", "computer_science": "Khoa học máy tính",
               "agriculture": "Nông nghiệp", "arts": "Nghệ thuật", "other": "Ngành khác"}
# Conditions the student can settle for every scholarship at once by filling in the profile.
IN_PROFILE = {"age": "ngày sinh", "bachelor_completed": "trình độ hiện tại", "previous_level_graduated": "trình độ hiện tại", "program_field": "ngành dự tuyển", "ielts": "điểm IELTS", "ielts_min_section": "kỹ năng IELTS thấp nhất", "toefl_ibt": "điểm TOEFL iBT",
              "toefl_ibt_min_section": "kỹ năng TOEFL thấp nhất", "gre_score": "điểm GRE", "work_hours": "tổng số giờ làm việc",
              "class_rank_top_percent": "thứ hạng trong khóa", "permanent_residence_country": "nước thường trú", "resident_in_home_country": "nơi đang cư trú"}
# "Has work experience" must not be accepted as met when the source asks for an amount.
AMOUNT = re.compile(r"\d|\b(years?|months?|hours?|năm|tháng|giờ)\b", re.IGNORECASE)


def norm(value: Any) -> str:
    return " ".join(unicodedata.normalize("NFC", str(value)).casefold().split())


def country_name(text: Any) -> str:
    """Students also write the home country without accents; the rules always use the Vietnamese name."""
    name = " ".join(str(text or "").split())
    return HOME if norm(name) in {"việt nam", "vietnam", "viet nam", "vn", "việtnam"} else name


def rule_hash(rule: Dict[str, Any]) -> str:
    """Same rule after another import: same hash. A changed requirement or quote asks the student again."""
    parts = [rule["field"], rule["operator"], rule["values"], rule.get("gpa_scale"), norm(rule["quote"])]
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode("utf-8")).hexdigest()[:32]


def age_on(birth: date, day: date) -> float:
    return float(day.year - birth.year - ((day.month, day.day) < (birth.month, birth.day)))


def known_values(profile, scholarship, today: Optional[date] = None) -> Dict[str, Tuple[Any, str]]:
    """Profile facts under the names used by the rules: name -> (value, text shown to the student).

    Only what the profile really says is included. Zero in an optional number means "not filled in".
    """
    today = today or date.today()
    facts: Dict[str, Tuple[Any, str]] = {}
    degree = DEGREES.get(profile.target_degree)
    if degree:
        facts["target_degree"] = (degree, profile.target_degree)
    nationality = country_name(profile.nationality)
    if nationality:
        facts["citizenship"] = (nationality, nationality)
        if norm(nationality) == norm(HOME):
            facts["citizenship_outside_eu_eea"] = facts["citizenship_outside_eu_eea_efta"] = (True, nationality)
            if norm(scholarship.country) != norm(HOME):
                facts["has_host_country_nationality"] = (False, f"Quốc tịch {nationality}")
    if profile.gpa:
        facts["gpa"] = (float(profile.gpa), f"{float(profile.gpa):.2f} / {float(profile.gpa_scale):g}")
    for name, value, label in (("ielts", profile.ielts, "IELTS"), ("toefl_ibt", profile.toefl, "TOEFL iBT"), ("gre_score", profile.gre, "GRE")):
        if value:
            facts[name] = (float(value), f"{label} {float(value):g}")
    if profile.work_experience_years:
        facts["work_experience"] = (True, f"{float(profile.work_experience_years):g} năm kinh nghiệm")
    current = (profile.extra_facts or {}).get("current_degree")
    if current in CURRENT_RANK:
        # What the student says they hold now decides, so a student still at university is not taken for a graduate.
        rank, text = CURRENT_RANK[current], f"Trình độ hiện tại: {current}"
        facts["bachelor_completed"] = (rank >= CURRENT_RANK["Cử nhân"], text)
        if degree in NEEDED_BEFORE:
            facts["previous_level_graduated"] = (rank >= NEEDED_BEFORE[degree], text)
    elif profile.graduation_year and profile.graduation_year != today.year:
        graduated = profile.graduation_year < today.year
        text = f"Tốt nghiệp năm {profile.graduation_year}"
        facts["bachelor_completed"] = (graduated, text)
        if degree == "master":
            facts["previous_level_graduated"] = (graduated, text)
    kinds = [item.type for item in (profile.achievements or [])]
    if "publication" in kinds:
        facts["publications_count"] = (float(kinds.count("publication")), f"{kinds.count('publication')} công bố")
    if "leadership" in kinds:
        facts["leadership"] = (True, "Có hoạt động lãnh đạo")
    if profile.birth_date:
        # Sources count age on different days, so keep the youngest and oldest age from now until a year after the deadline.
        last_day = max(today, scholarship.deadline) + timedelta(days=365)
        facts["age"] = ((age_on(profile.birth_date, min(today, scholarship.deadline)), age_on(profile.birth_date, last_day)),
                        f"{age_on(profile.birth_date, today):g} tuổi")
    extra = profile.extra_facts or {}
    for name, text in (("ielts_min_section", "Kỹ năng IELTS thấp nhất {:g}"), ("toefl_ibt_min_section", "Kỹ năng TOEFL thấp nhất {:g}"),
                       ("work_hours", "{:g} giờ làm việc"), ("class_rank_top_percent", "Nhóm {:g}% đứng đầu khóa")):
        if extra.get(name) is not None:
            facts[name] = (float(extra[name]), text.format(float(extra[name])))
    if extra.get("program_field"):
        facts["program_field"] = (extra["program_field"], FIELD_NAMES.get(extra["program_field"], extra["program_field"]))
    if extra.get("permanent_residence_country"):
        facts["permanent_residence_country"] = (country_name(extra["permanent_residence_country"]), f"Thường trú tại {country_name(extra['permanent_residence_country'])}")
    if extra.get("resident_in_home_country") is not None:
        facts["resident_in_home_country"] = (extra["resident_in_home_country"], "Đang cư trú ở nước mình" if extra["resident_in_home_country"] else "Đang cư trú ở nước khác")
    return facts


def compare(rule: Dict[str, Any], value: Any) -> str:
    operator, values = rule["operator"], rule["values"]
    try:
        if isinstance(value, bool):
            expected = {"true": True, "false": False}[norm(values[0])]
            if len(values) != 1 or operator not in {"equals", "in", "not_equals", "not_in"}:
                return UNKNOWN
            return PASS if (value is expected) == (operator in {"equals", "in"}) else FAIL
        if isinstance(value, float):
            numbers = [float(item.replace(",", ".")) for item in values]
            if operator == "minimum":
                passed = value >= numbers[0]
            elif operator == "maximum":
                passed = value <= numbers[0]
            elif operator == "between":
                passed = numbers[0] <= value <= numbers[1]
            elif operator in {"equals", "in"}:
                passed = value in numbers
            elif operator in {"not_equals", "not_in"}:
                passed = value not in numbers
            else:
                return UNKNOWN
            return PASS if passed else FAIL
        if not values or operator not in {"equals", "in", "not_equals", "not_in"}:
            return UNKNOWN
        return PASS if (norm(value) in {norm(item) for item in values}) == (operator in {"equals", "in"}) else FAIL
    except (KeyError, ValueError, IndexError):
        return UNKNOWN


def check_rule(rule: Dict[str, Any], facts: Dict[str, Tuple[Any, str]], gpa_scale: float) -> Tuple[str, str]:
    """Return the result and the text shown as "your profile"."""
    if rule["operator"] == "manual":
        return UNKNOWN, "Cần xác nhận"
    if rule["field"] not in facts:
        return UNKNOWN, "Chưa có thông tin"
    value, text = facts[rule["field"]]
    if rule["field"] == "gpa" and (not rule.get("gpa_scale") or float(rule["gpa_scale"]) != gpa_scale):
        return UNKNOWN, f"{text} (khác thang điểm, không tự quy đổi)"
    if rule["field"] == "work_experience" and AMOUNT.search(f"{rule['quote']} {rule['short']}"):
        return UNKNOWN, f"{text}, cần đối chiếu với mức yêu cầu"
    if rule["field"] == "age":
        results = {compare(rule, item) for item in value}
        return (results.pop(), text) if len(results) == 1 else (UNKNOWN, f"{text}, sát ngưỡng nên cần xem ngày tính tuổi")
    result = compare(rule, value)
    if rule["field"] == "program_field" and result == FAIL and rule["operator"] in {"equals", "in"}:
        return UNKNOWN, f"{text}, cần xem ngành của bạn có thuộc nhóm được nhận không"  # These codes are too broad to refuse someone.
    return result, text


STATUS_VIEW = {PASS: "met", UNKNOWN: "partial", FAIL: "missing"}
NO_ALTERNATIVE = {"alternative_group": None, "alternative_option": None, "alternative_options": 0, "alternative_status": None}


def combine(operator: str, results: List[str]) -> str:
    if operator == "AND":
        return FAIL if FAIL in results else UNKNOWN if UNKNOWN in results else PASS
    return PASS if PASS in results else UNKNOWN if UNKNOWN in results else FAIL


def evaluate_rule_set(rule_set: Dict[str, Any], profile, scholarship, today: Optional[date] = None, answers: Optional[Dict[str, bool]] = None) -> Dict[str, Any]:
    """Result for the whole tree and for every rule, ready to fill the assessment screen.

    answers: rule_hash -> the student's own answer. It is used only where the profile cannot decide.
    """
    facts = known_values(profile, scholarship, today)
    rules = {rule["key"]: rule for rule in rule_set["rules"]}
    groups = {group["id"]: group for group in rule_set["groups"]}
    checked = {key: check_rule(rule, facts, float(profile.gpa_scale or 0)) for key, rule in rules.items()}
    open_rules = {key for key, (status, _) in checked.items() if status == UNKNOWN}
    answered = {key: answers[rule_hash(rules[key])] for key in open_rules if rule_hash(rules[key]) in (answers or {})}
    for key, satisfied in answered.items():
        checked[key] = (PASS, "Bạn xác nhận có đáp ứng") if satisfied else (FAIL, "Bạn xác nhận không đáp ứng")

    def result(node: str) -> str:
        if node in rules:
            return checked[node][0]
        return combine(groups[node]["operator"], [result(member) for member in groups[node]["members"]])

    items: Dict[str, Dict[str, Any]] = {}

    def show(node: str, settled: Optional[str], alternative: Optional[Dict[str, Any]] = None) -> None:
        """settled: an OR group above already decides this branch ("enough") or still has an open alternative ("open").

        alternative: the outermost OR group above this rule, so the screen can show its options together
        ("one of these is enough") instead of a list that reads as if every option were required.
        """
        if node in groups:
            own = result(node)
            members = groups[node]["members"]
            for number, member in enumerate(members, 1):
                state = settled
                if groups[node]["operator"] == "OR" and settled is None and len(members) > 1:
                    if own == PASS and result(member) != PASS:
                        state = "enough"
                    elif own == UNKNOWN and result(member) == FAIL:
                        state = "open"
                inside = alternative
                if alternative is None and groups[node]["operator"] == "OR" and len(members) > 1:
                    inside = {"alternative_group": node, "alternative_option": number, "alternative_options": len(members),
                              "alternative_status": STATUS_VIEW[own]}
                show(member, state, inside)
            return
        status, text = checked[node]
        short = rules[node]["short"]
        if settled == "enough" and status != PASS:
            text = "Không cần, bạn đã đạt điều kiện thay thế"
            view = ("met", "Không bắt buộc với bạn, vì bạn đã đạt một điều kiện thay thế.")
        elif settled == "open" and status == FAIL:
            view = ("partial", f"Hồ sơ không đạt phương án này ({text}), nhưng còn phương án thay thế chưa đủ thông tin.")
        elif node in answered:
            view = ("met", "Bạn đã xác nhận đáp ứng điều kiện này. Hệ thống chưa kiểm chứng, hãy chuẩn bị giấy tờ chứng minh.") if status == PASS else (
                "missing", "Bạn đã xác nhận không đáp ứng điều kiện này.")
        elif status == PASS:
            view = ("met", f"Hồ sơ đạt điều kiện: {text}.")
        elif status == FAIL:
            view = ("missing", f"Hồ sơ không đạt điều kiện: {text}.")
        elif rules[node]["operator"] == "manual":
            view = ("partial", f"Hệ thống không tự kết luận được. Bạn cần tự đối chiếu với nguồn: {short}")
        else:
            view = ("partial", "Chưa đủ thông tin để xét điều kiện này" + ("." if text == "Chưa có thông tin" else f": {text}."))
            if text == "Chưa có thông tin" and rules[node]["field"] in IN_PROFILE:
                view = ("partial", f"{view[1]} Bổ sung {IN_PROFILE[rules[node]['field']]} trong Hồ sơ để hệ thống tự xét.")
        items[node] = {"status": view[0], "student_value": text[:255], "reasoning": view[1], "answer": answered.get(node),
                       "can_answer": node in open_rules and (settled != "enough" or node in answered),
                       "not_needed": settled == "enough" and status != PASS and node not in answered, **(alternative or NO_ALTERNATIVE)}

    root = rule_set["root_group"]
    show(root, None)
    overall = result(root)
    blocks = [result(member) for member in groups[root]["members"]] if groups[root]["operator"] == "AND" else [overall]
    score = round(100 * blocks.count(PASS) / len(blocks))
    if overall == PASS:
        status, verdict = "eligible", "Đạt, có phần do bạn tự xác nhận" if answered else "Đạt mọi điều kiện đã kiểm tra"
    elif overall == FAIL:
        # One failed requirement is enough to be refused, so a high share of met conditions must not rank it on top.
        status, verdict, score = "ineligible", "Có điều kiện bắt buộc chưa đạt", min(score, MAX_SCORE_WHEN_INELIGIBLE)
    else:
        status, verdict = "partial", "Cần xác nhận thêm thông tin"
    return {"status": status, "verdict": verdict, "score": score, "items": items}


def check_rule_set(rule_set: Dict[str, Any]) -> None:
    """Refuse a broken tree before it is stored."""
    rules, groups = {rule["key"] for rule in rule_set["rules"]}, {group["id"]: group for group in rule_set["groups"]}
    used: List[str] = []

    def walk(node: str, path: frozenset) -> None:
        if node in path:
            raise ValueError("Cây điều kiện bị lặp vòng")
        if node in groups:
            if groups[node]["operator"] not in {"AND", "OR"} or not groups[node]["members"]:
                raise ValueError(f"Nhóm {node} bị rỗng hoặc sai toán tử")
            for member in groups[node]["members"]:
                walk(member, path | {node})
        elif node in rules:
            used.append(node)
        else:
            raise ValueError(f"Cây điều kiện tham chiếu luật không tồn tại: {node}")

    if rule_set["root_group"] not in groups:
        raise ValueError("Thiếu nhóm gốc của cây điều kiện")
    walk(rule_set["root_group"], frozenset())
    if sorted(used) != sorted(rules):
        raise ValueError("Có luật nằm ngoài cây điều kiện hoặc xuất hiện hai lần")
