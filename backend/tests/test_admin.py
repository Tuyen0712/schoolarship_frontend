"""Admin page checks without a database, the network or the language model.

cd backend
python -m unittest tests.test_admin
"""

from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.dependencies import admin_account
from app.main import app
from app.routers import admin as admin_routes
from app.services import admin, submissions


class AdminTests(unittest.TestCase):
    def test_every_admin_route_needs_an_admin(self):
        """A signed-in student gets 403 on every admin route, before anything runs."""
        from fastapi.testclient import TestClient
        from app.dependencies import current_account
        routes = [(method, route.path) for route in admin_routes.router.routes for method in route.methods]
        self.assertGreaterEqual(len(routes), 7)
        app.dependency_overrides[current_account] = lambda: SimpleNamespace(is_admin=False, id=None, email="sv@x.vn")
        self.addCleanup(app.dependency_overrides.clear)
        with patch.object(admin, "run_tool", side_effect=AssertionError("must not run")):
            client = TestClient(app)
            for method, path in routes:
                with self.subTest(path=path, method=method):
                    response = client.request(method, path.replace("{draft_id}", "demo").replace("{rule_id}", "age"))
                    self.assertEqual(response.status_code, 403, response.text)

    def test_students_are_refused(self):
        with self.assertRaises(HTTPException) as caught:
            admin_account(SimpleNamespace(is_admin=False))
        self.assertEqual(caught.exception.status_code, 403)
        account = SimpleNamespace(is_admin=True)
        self.assertIs(admin_account(account), account)

    def test_draft_ids_cannot_leave_the_drafts_folder(self):
        for bad in ("../approved", "-x", "A", "a/b", ""):
            with self.subTest(bad=bad), self.assertRaises(admin.AdminToolError):
                admin.checked_id(bad)
        self.assertEqual(admin.checked_id("sv-0a1b2c3d4e5f"), "sv-0a1b2c3d4e5f")

    def test_the_tool_message_reaches_the_admin(self):
        with TemporaryDirectory() as folder:
            tool = Path(folder) / "scholarship_admin"
            tool.mkdir()
            (tool / "__init__.py").write_text("", encoding="utf-8")
            (tool / "__main__.py").write_text("import sys\nif sys.argv[1:] == ['list', '--json']:\n    print('[]')\n    sys.exit(0)\n"
                                              "print('Lỗi: Còn 2 điểm cần xem (lệnh show)', file=sys.stderr)\nsys.exit(1)\n", encoding="utf-8")
            with patch.object(admin, "agents_python", return_value=Path(sys.executable)), patch.object(admin.settings, "agents_dir", folder):
                self.assertEqual(admin.run_tool("list", "--json").strip(), "[]")
                with self.assertRaises(admin.AdminToolError) as caught:
                    admin.run_tool("approve", "demo")
        self.assertEqual(str(caught.exception), "Còn 2 điểm cần xem (lệnh show)")

    def test_only_students_need_the_source_checked(self):
        row = SimpleNamespace(source_url="https://example.org/a", storage_path=None, draft_id="x")
        self.assertIn("--submitted", submissions.command(SimpleNamespace(**vars(row), added_by_admin=False)))
        self.assertNotIn("--submitted", submissions.command(SimpleNamespace(**vars(row), added_by_admin=True)))

    def fake_tool(self, folder: str, body: str) -> None:
        tool = Path(folder) / "scholarship_admin"
        tool.mkdir()
        (tool / "__init__.py").write_text("", encoding="utf-8")
        (tool / "__main__.py").write_text(body, encoding="utf-8")

    def test_progress_is_kept_and_a_stop_is_explained(self):
        row = SimpleNamespace(source_url="https://example.org/a", storage_path=None, draft_id="qt-0a1b2c3d4e5f", added_by_admin=True)
        with TemporaryDirectory() as folder:
            self.fake_tool(folder, "import sys, time\nprint('Đọc nguồn...')\nprint('  Chọn phần liên quan...')\n"
                                   "print('  A2 phản biện bộ luật · lần 1...')\nprint('      HTTP 429: chờ 20 giây rồi gọi lại (1/5)')\n"
                                   "time.sleep(1 if sys.argv[-1] == '--replace' and 'slow' in sys.argv[-2] else 0)\n"
                                   "print('Lỗi: Không mở được trang', file=sys.stderr)\nsys.exit(3)\n")
            with patch.object(submissions, "agents_python", return_value=Path(sys.executable)), \
                    patch.object(submissions.settings, "agents_dir", folder), patch.object(submissions.settings, "upload_dir", folder):
                self.assertEqual(submissions.extract(row), ("failed", "Không mở được trang"))
                seen = submissions.progress(row.draft_id)
                self.assertEqual(seen["step"], "A2 phản biện bộ luật · lần 1")
                self.assertIn("mã 3", seen["stopped"])
                slow = SimpleNamespace(**{**vars(row), "draft_id": "qt-slow00000000"})
                with patch.object(submissions.settings, "extraction_timeout_minutes", 0.005):
                    self.assertEqual(submissions.extract(slow), ("needs_admin", ""))
                self.assertIn("quá", submissions.progress(slow.draft_id)["stopped"])


if __name__ == "__main__":
    unittest.main()
