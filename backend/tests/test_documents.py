"""Offline checks of certificate reading and evidence rules. No database, no OCR engine.

cd backend
python -m unittest tests.test_documents
"""

from datetime import date
from types import SimpleNamespace
import unittest

from fastapi import HTTPException
from pydantic import ValidationError

from app.schemas import CertificateFields
from app.services.certificate_ocr import extract_certificate_fields
from app.services.evidence import check_document, number_in, require_usable, same_person

TODAY = date(2026, 12, 20)
PROFILE = SimpleNamespace(full_name="Nguyễn Minh Anh")
IELTS = ["IELTS Test Report Form ACADEMIC", "Date 12/05/2026", "Family Name NGUYEN", "First Name(s) MINH ANH",
         "Listening 8.0 Reading 8.0 Writing 7.0 Speaking 7.0 Overall Band Score 7.5 CEFR Level C1"]


def confirmed(lines=IELTS, **changes):
    fields, _ = extract_certificate_fields(lines)
    return CertificateFields.model_validate({**fields, **changes}).model_dump(mode="json")


def failed(fields, lines=IELTS):
    return [item["label"] for item in check_document("Chứng chỉ", fields, "\n".join(lines), PROFILE, TODAY) if not item["ok"]]


class CertificateTests(unittest.TestCase):
    def test_reads_an_ielts_form(self):
        fields, warnings = extract_certificate_fields(IELTS)
        self.assertEqual((fields["certificate_type"], fields["full_name"], fields["overall"], fields["issued_on"]), ("IELTS", "NGUYEN MINH ANH", 7.5, "2026-05-12"))
        self.assertEqual(fields["sections"], {"listening": 8, "reading": 8, "writing": 7, "speaking": 7})
        self.assertEqual(warnings, [])

    def test_reads_toefl_and_gre(self):
        fields, _ = extract_certificate_fields(["TOEFL iBT Score Report", "Name: Minh Anh Nguyen", "Test Date: 3 Mar 2026", "Reading 28", "Listening 27", "Speaking 24", "Writing 26", "Total Score 105"])
        self.assertEqual((fields["certificate_type"], fields["overall"], fields["issued_on"]), ("TOEFL iBT", 105, "2026-03-03"))
        fields, _ = extract_certificate_fields(["GRE General Test", "Verbal Reasoning 157", "Quantitative Reasoning 167"])
        self.assertEqual(fields["overall"], 324)

    def test_a_value_outside_the_scale_is_left_empty(self):
        fields, warnings = extract_certificate_fields(["TOEFL iBT", "Reading 5.5", "Total Score 5.5"])
        self.assertIsNone(fields["overall"])
        self.assertTrue(any("1–6" in item for item in warnings))

    def test_matching_certificate_passes_every_check(self):
        self.assertEqual(failed(confirmed()), [])

    def test_problems_are_found(self):
        cases = [({"full_name": "TRAN VAN BINH"}, "Tên người nhận", True), ({"overall": 8.5}, "Điểm tổng khớp điểm từng phần", True),
                 ({"issued_on": "2024-01-02"}, "Còn hiệu lực", True), ({"overall": 8, "sections": {}}, None, False), ({"overall": 6.5, "sections": {}}, "Điểm có trong bản quét", False)]
        for changes, label, blocked in cases:
            with self.subTest(changes=changes):
                fields = confirmed(**changes)
                self.assertIn(label, [*failed(fields), None])
                checks = check_document("Chứng chỉ", fields, "\n".join(IELTS), PROFILE, TODAY)
                if blocked:
                    with self.assertRaises(HTTPException):
                        require_usable(checks)
                else:
                    require_usable(checks)

    def test_typing_your_own_name_on_another_persons_certificate(self):
        lines = [line.replace("MINH ANH", "VAN BINH") for line in IELTS]
        for read_name, blocked in (("NGUYEN VAN BINH", True), ("NGUYEN MlNH ANH", False), ("", False)):
            with self.subTest(read_name=read_name):
                checks = check_document("Chứng chỉ", confirmed(lines, full_name="Nguyễn Minh Anh"), "\n".join(lines), PROFILE, TODAY, read_name=read_name)
                self.assertEqual(any(item["blocking"] for item in checks), blocked)
                self.assertFalse(all(item["ok"] for item in checks))

    def test_values_are_limited_by_the_kind_of_test(self):
        for changes in ({"overall": 7.3}, {"overall": None}, {"issued_on": "2090-01-01"}, {"certificate_type": "GRE", "overall": 324}, {"certificate_type": "Khác"}):
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                confirmed(**changes)

    def test_names_and_numbers(self):
        self.assertTrue(same_person("ANH MINH NGUYEN", "Nguyễn Minh Anh"))
        self.assertFalse(same_person("Nguyen Minh", "Nguyễn Minh Anh"))
        self.assertFalse(same_person("", ""))
        self.assertTrue(number_in(3.78, "CGPA: 3,78/4.00"))
        self.assertFalse(number_in(7.5, "mã 17.5 và 7.55"))


if __name__ == "__main__":
    unittest.main()
