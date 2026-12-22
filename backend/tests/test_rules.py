"""Offline checks of the rule engine and the import preparation. No database is opened.

cd backend
python -m unittest tests.test_rules
"""

from datetime import date
from types import SimpleNamespace
import unittest

from app.import_scholarships import ImportProblem, prepare
from app.services.rules import check_rule_set, evaluate_rule_set, rule_hash

TODAY = date(2026, 12, 20)
SCHOLARSHIP = SimpleNamespace(country="Vương quốc Anh", deadline=date(2027, 10, 6))


def profile(**changes):
    values = {"target_degree": "Thạc sĩ", "nationality": "Việt Nam", "gpa": 3.2, "gpa_scale": 4, "ielts": 7.0, "toefl": None, "gre": None,
              "work_experience_years": 2, "graduation_year": 2024, "achievements": [],
              "birth_date": None, "extra_facts": {}}
    return SimpleNamespace(**{**values, **changes})


def rule(key, field, operator="equals", values=("true",), **more):
    return {"key": key, "field": field, "operator": operator, "values": list(values), "gpa_scale": None, "short": key, "quote": key, **more}


def rule_set(rules, *groups):
    groups = groups or ({"id": "root", "operator": "AND", "members": [item["key"] for item in rules]},)
    return {"rules": rules, "groups": list(groups), "root_group": "root"}


def evaluate(rules, student=None, *groups):
    return evaluate_rule_set(rule_set(rules, *groups), student or profile(), SCHOLARSHIP, TODAY)


class RuleTests(unittest.TestCase):
    def test_all_conditions_met(self):
        result = evaluate([rule("level", "target_degree", "in", ["master"]), rule("ielts", "ielts", "minimum", ["6.5"]), rule("uk", "has_host_country_nationality", values=["false"])])
        self.assertEqual((result["status"], result["score"]), ("eligible", 100))

    def test_one_failed_requirement_decides_and_lowers_the_score(self):
        rules = [rule(f"ok{number}", "bachelor_completed") for number in range(9)] + [rule("level", "target_degree", "in", ["phd"])]
        result = evaluate(rules)
        self.assertEqual((result["status"], result["score"]), ("ineligible", 49))

    def test_missing_information_is_never_a_failure(self):
        student = profile(ielts=None, graduation_year=2026, work_experience_years=0)
        result = evaluate([rule("ielts", "ielts", "minimum", ["6.5"]), rule("degree", "bachelor_completed"), rule("work", "work_experience"), rule("age", "age", "maximum", ["35"])], student)
        self.assertEqual(result["status"], "partial")
        self.assertEqual({item["status"] for item in result["items"].values()}, {"partial"})

    def test_current_level_decides_the_previous_degree(self):
        degree = [rule("bachelor", "bachelor_completed"), rule("before", "previous_level_graduated")]
        still_studying = profile(graduation_year=2024, extra_facts={"current_degree": "Đang học đại học"})
        self.assertEqual(evaluate(degree, still_studying)["status"], "ineligible")
        self.assertEqual(evaluate(degree, profile(extra_facts={"current_degree": "Cử nhân"}))["status"], "eligible")
        phd = profile(target_degree="Tiến sĩ", extra_facts={"current_degree": "Cử nhân"})
        self.assertEqual(evaluate([rule("before", "previous_level_graduated")], phd)["status"], "ineligible")
        self.assertIn("Trình độ hiện tại: Cử nhân", evaluate([rule("before", "previous_level_graduated")], phd)["items"]["before"]["reasoning"])

    def test_without_current_level_the_graduation_year_is_used(self):
        self.assertEqual(evaluate([rule("bachelor", "bachelor_completed")])["status"], "eligible")
        unknown = evaluate([rule("bachelor", "bachelor_completed")], profile(graduation_year=None))
        self.assertIn("trình độ hiện tại", unknown["items"]["bachelor"]["reasoning"])

    def test_gpa_is_compared_only_on_the_same_scale(self):
        gpa = [rule("gpa", "gpa", "minimum", ["3.0"], gpa_scale=4)]
        self.assertEqual(evaluate(gpa)["status"], "eligible")
        self.assertEqual(evaluate(gpa, profile(gpa=8.5, gpa_scale=10))["status"], "partial")
        self.assertEqual(evaluate([rule("gpa", "gpa", "minimum", ["3.0"])])["status"], "partial")

    def test_alternatives(self):
        rules = [rule("ielts", "ielts", "minimum", ["6.5"]), rule("toefl", "toefl_ibt", "minimum", ["80"])]
        either = {"id": "root", "operator": "OR", "members": ["ielts", "toefl"]}
        low = profile(ielts=5.5)
        result = evaluate(rules, low, either)
        self.assertEqual((result["status"], result["items"]["ielts"]["status"]), ("partial", "partial"))
        result = evaluate(rules, profile(ielts=5.5, toefl=90), either)
        self.assertEqual((result["status"], result["items"]["ielts"]["status"]), ("eligible", "met"))
        result = evaluate(rules, profile(ielts=5.5, toefl=60), either)
        self.assertEqual((result["status"], {item["status"] for item in result["items"].values()}), ("ineligible", {"missing"}))

    def test_options_of_an_or_group_are_marked(self):
        """The screen groups the options; a rule outside any OR group carries no option."""
        rules = [rule("degree", "target_degree", "equals", ["master"]), rule("ielts", "ielts", "minimum", ["6.5"]),
                 rule("ielts_section", "ielts_min_section", "minimum", ["6.0"]), rule("toefl", "toefl_ibt", "minimum", ["90"]),
                 rule("exempt", "english_exemption")]
        groups = ({"id": "root", "operator": "AND", "members": ["degree", "english"]},
                  {"id": "english", "operator": "OR", "members": ["ielts_path", "toefl", "exempt"]},
                  {"id": "ielts_path", "operator": "AND", "members": ["ielts", "ielts_section"]})
        items = evaluate(rules, profile(ielts=7.0), *groups)["items"]
        self.assertEqual(items["degree"]["alternative_group"], None)
        self.assertEqual([(items[key]["alternative_group"], items[key]["alternative_option"], items[key]["alternative_options"])
                          for key in ("ielts", "ielts_section", "toefl", "exempt")],
                         [("english", 1, 3), ("english", 1, 3), ("english", 2, 3), ("english", 3, 3)])
        self.assertEqual(items["toefl"]["alternative_status"], "partial")  # IELTS sections are still missing.
        self.assertFalse(items["toefl"]["not_needed"])
        items = evaluate(rules, profile(ielts=7.0, toefl=100), *groups)["items"]
        self.assertEqual([items[key]["not_needed"] for key in ("ielts", "ielts_section", "toefl", "exempt")], [False, True, False, True])  # A met rule stays met.

    def test_amount_of_experience_is_not_ignored(self):
        plain = rule("work", "work_experience", quote="có kinh nghiệm làm việc", short="Có kinh nghiệm")
        self.assertEqual(evaluate([plain])["status"], "eligible")
        self.assertEqual(evaluate([{**plain, "quote": "at least two years' work experience"}])["status"], "partial")

    def test_manual_rule_and_unexpected_value_stay_unknown(self):
        self.assertEqual(evaluate([rule("manual", "other", "manual", [])])["status"], "partial")
        self.assertEqual(evaluate([rule("odd", "ielts", "minimum", ["sáu"])])["status"], "partial")

    def test_age_near_the_limit_is_not_decided(self):
        limit = [rule("age", "age", "maximum", ["35"])]
        for birth, status in ((date(2000, 1, 1), "eligible"), (date(1980, 1, 1), "ineligible"), (date(1991, 6, 1), "partial"), (None, "partial")):
            with self.subTest(birth=birth):
                self.assertEqual(evaluate(limit, profile(birth_date=birth))["status"], status)

    def test_extra_facts(self):
        student = profile(extra_facts={"ielts_min_section": 5.5, "work_hours": 3000, "class_rank_top_percent": 10, "program_field": "arts", "resident_in_home_country": True,
                                       "permanent_residence_country": "Việt Nam"})
        cases = [(("ielts_min_section", "minimum", ["6"]), "ineligible"), (("work_hours", "minimum", ["2800"]), "eligible"), (("class_rank_top_percent", "maximum", ["20"]), "eligible"),
                 (("program_field", "not_in", ["medicine", "arts"]), "ineligible"), (("program_field", "in", ["engineering"]), "partial"),
                 (("resident_in_home_country", "equals", ["true"]), "eligible"), (("permanent_residence_country", "in", ["Việt Nam"]), "eligible")]
        for (field, operator, values), status in cases:
            with self.subTest(field=field, operator=operator):
                self.assertEqual(evaluate([rule("r", field, operator, values)], student)["status"], status)

    def test_answers_settle_only_what_the_profile_cannot(self):
        rules = [rule("ielts", "ielts", "minimum", ["8"]), rule("offer", "admission_offer")]
        tree = rule_set(rules)
        yes = {rule_hash(item): True for item in rules}
        result = evaluate_rule_set(tree, profile(), SCHOLARSHIP, TODAY, yes)
        self.assertEqual((result["status"], result["items"]["ielts"]["status"], result["items"]["offer"]["status"]), ("ineligible", "missing", "met"))
        self.assertEqual((result["items"]["ielts"]["can_answer"], result["items"]["ielts"]["answer"], result["items"]["offer"]["answer"]), (False, None, True))
        result = evaluate_rule_set(tree, profile(ielts=8), SCHOLARSHIP, TODAY, yes)
        self.assertEqual((result["status"], "tự xác nhận" in result["verdict"]), ("eligible", True))
        result = evaluate_rule_set(tree, profile(ielts=8), SCHOLARSHIP, TODAY, {rule_hash(rules[1]): False})
        self.assertEqual((result["status"], result["items"]["offer"]["can_answer"]), ("ineligible", True))

    def test_home_country_written_without_accents(self):
        rules = [rule("country", "citizenship", "in", ["Việt Nam"]), rule("uk", "has_host_country_nationality", values=["false"])]
        for name in ("Vietnam", " viet  nam ", "VN", "Việt Nam"):
            with self.subTest(name=name):
                self.assertEqual(evaluate(rules, profile(nationality=name))["status"], "eligible")

    def test_changed_rule_drops_the_old_answer(self):
        old, same, new = rule("r1", "other", "manual", [], quote="Nộp hai thư"), rule("r7", "other", "manual", [], quote="Nộp hai  thư"), rule("r1", "other", "manual", [], quote="Nộp ba thư")
        self.assertEqual(rule_hash(old), rule_hash(same))
        self.assertNotEqual(rule_hash(old), rule_hash(new))

    def test_broken_trees_are_refused(self):
        one = [rule("a", "ielts", "minimum", ["6"])]
        for groups in ([{"id": "root", "operator": "AND", "members": ["a", "b"]}], [{"id": "root", "operator": "AND", "members": ["root"]}],
                       [{"id": "root", "operator": "AND", "members": ["a", "a"]}], [{"id": "other", "operator": "AND", "members": ["a"]}]):
            with self.subTest(groups=groups), self.assertRaises(ValueError):
                check_rule_set({"rules": one, "groups": groups, "root_group": "root"})


class ImportTests(unittest.TestCase):
    def record(self, rules=None, **typed):
        rules = rules or [{"id": "ielts", "description": "IELTS", "condition_type": "mandatory", "field": "ielts", "operator": "minimum", "values": ["6.5"],
                           "gpa_scale": None, "evidence_quote": "IELTS 6.5"}]
        fields = {"name": "Demo", "provider": "Test", "country": "Testland", "deadlines": "06/10/2026", "funding": "full", "level": "master", **typed}
        return {"id": "demo", "approved_at": "2026-12-20T00:00:00+00:00", "approved_by": "admin", "source": {"location": "https://example.org"}, "scholarship": None, "rules": rules,
                "groups": [{"id": "root", "operator": "AND", "members": [item["id"] for item in rules if item["condition_type"] == "mandatory"]}], "root_group": "root",
                "admin_fields": {key: value for key, value in fields.items() if value}, "short_texts": {}}

    def test_values_typed_by_the_admin(self):
        values = prepare(self.record())
        self.assertEqual((values["deadline"], values["funding_type"], values["degree_levels"]), (date(2026, 10, 6), "Toàn phần", ["Thạc sĩ"]))
        self.assertEqual([item["key"] for item in values["rule_set"]["rules"]], ["level", "r1"])

    def test_missing_information_names_the_command_option(self):
        with self.assertRaisesRegex(ImportProblem, "--deadline.*--funding"):
            prepare(self.record(deadlines="tháng 10", funding=None))

    def test_unsupported_level(self):
        self.assertEqual(prepare(self.record(level="bachelor"))["degree_levels"], ["Cử nhân"])
        with self.assertRaisesRegex(ImportProblem, "college"):
            prepare(self.record(level="college"))

    def test_other_deadlines_are_kept_in_the_description(self):
        record = self.record()
        record["scholarship"] = {"deadlines": {"value": [{"date_text": "06/10/2026", "stage": "scholarship_application"}, {"date_text": "15/01/2027", "stage": "university_application"}]}}
        summary = prepare(record)["summary"]
        self.assertIn("15/01/2027 (nộp hồ sơ vào trường)", summary)
        self.assertNotIn("06/10/2026", summary)

    def test_preference_inside_the_tree_is_left_out(self):
        record = self.record()
        record["rules"].append({**record["rules"][0], "id": "nice", "condition_type": "preference"})
        record["groups"][0]["members"].append("only_nice")
        record["groups"].append({"id": "only_nice", "operator": "OR", "members": ["nice"]})
        rule_set = prepare(record)["rule_set"]
        self.assertEqual(([item["key"] for item in rule_set["rules"]], len(rule_set["groups"])), (["level", "r1"], 1))

    def test_notes_and_dates_for_the_student(self):
        record = self.record()
        record["rules"].append({**record["rules"][0], "id": "work", "condition_type": "obligation", "description": "Làm việc 3 năm", "evidence_quote": "work for three years"})
        record["milestones"] = [{"date": "15/09/2026", "title": "Nộp hồ sơ vào trường"}]
        rule_set = prepare(record)["rule_set"]
        self.assertEqual([(note["type"], note["text"]) for note in rule_set["notes"]], [("obligation", "Làm việc 3 năm")])
        self.assertNotIn("work for three years", [rule["quote"] for rule in rule_set["rules"]])
        self.assertEqual([item["date"] for item in rule_set["key_dates"]], ["2026-09-15", "2026-10-06"])

    def test_benefits_are_split_into_points(self):
        values = prepare(self.record(benefits="Toàn bộ học phí; trợ cấp 1.712 GBP/tháng; vé máy bay.", remarks="Không gồm người thân"))
        self.assertEqual(values["rule_set"]["benefits"], ["Toàn bộ học phí", "Trợ cấp 1.712 GBP/tháng", "Vé máy bay"])
        self.assertEqual(values["summary"], "Toàn bộ học phí. Trợ cấp 1.712 GBP/tháng. Vé máy bay. Không gồm người thân.")
        self.assertIn("trang chính thức", prepare(self.record())["summary"])

    def test_plain_description_is_published(self):
        values = prepare(self.record(intro="Học bổng cho thạc sĩ.", benefits="Học phí: trả hết", not_covered="Visa: tự trả; Bảo hiểm: hỏi trường",
                                     steps="Nộp vào trường; Nộp học bổng", terms="UCAS: cổng nộp đơn", info_sources="https://a.org/x; javascript:alert(1)"))
        self.assertEqual(values["summary"], "Học bổng cho thạc sĩ.")
        self.assertEqual(values["rule_set"]["info"], {"intro": "Học bổng cho thạc sĩ.", "not_covered": ["Visa: tự trả", "Bảo hiểm: hỏi trường"],
                                                      "steps": ["Nộp vào trường", "Nộp học bổng"], "terms": ["UCAS: cổng nộp đơn"], "sources": ["https://a.org/x"]})

    def test_level_rule_from_the_source_is_kept(self):
        rules = [{"id": "level", "description": "Thạc sĩ", "condition_type": "mandatory", "field": "target_degree", "operator": "equals", "values": ["master"],
                  "gpa_scale": None, "evidence_quote": "Master's"}]
        values = prepare(self.record(rules, level=None))
        self.assertEqual(([item["key"] for item in values["rule_set"]["rules"]], values["degree_levels"]), (["r1"], ["Thạc sĩ"]))


if __name__ == "__main__":
    unittest.main()
