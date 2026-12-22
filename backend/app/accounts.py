"""Help for accounts, run by the admin.

python -m app.accounts list
python -m app.accounts claim you@gmail.com           Give the old default profile, with its data, to this account
python -m app.accounts reset-password you@gmail.com  Set a new password and sign this account out everywhere
python -m app.accounts make-admin you@gmail.com      Let this account open the admin page (remove-admin takes it back)
"""

import argparse
import getpass
import sys
from uuid import UUID

from sqlalchemy.exc import SQLAlchemyError

from app.config import settings
from app.database import SessionLocal
from app.models import StudentProfile, UserAccount, UserSession
from app.services.accounts import clean_email, hash_password


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=("list", "claim", "reset-password", "make-admin", "remove-admin"))
    parser.add_argument("email", nargs="?", default="")
    args = parser.parse_args()
    try:
        with SessionLocal() as db:
            if args.command == "list":
                for account in db.query(UserAccount).order_by(UserAccount.created_at):
                    ways = [name for name, value in (("mật khẩu", account.password_hash), ("Google", account.google_id), ("Facebook", account.facebook_id)) if value]
                    print(f"{account.email}: {', '.join(ways)}{' | quản trị viên' if account.is_admin else ''}")
                return 0
            account = db.query(UserAccount).filter(UserAccount.email == clean_email(args.email)).first()
            if not account:
                print(f"Chưa có tài khoản {args.email}. Hãy đăng ký trên website trước.", file=sys.stderr)
                return 1
            if args.command in {"make-admin", "remove-admin"}:
                account.is_admin = args.command == "make-admin"
                # Signing out everywhere makes the change take effect at once, also on other devices.
                db.query(UserSession).filter(UserSession.account_id == account.id).delete()
                db.commit()
                print(f"{account.email}: {'đã là' if account.is_admin else 'không còn là'} quản trị viên. Hãy đăng nhập lại.")
                return 0
            if args.command == "claim":
                old_id = UUID(settings.default_profile_id)
                if not db.get(StudentProfile, old_id):
                    print("Không có hồ sơ cũ trong database", file=sys.stderr)
                    return 1
                owner = db.query(UserAccount).filter(UserAccount.profile_id == old_id).first()
                if owner:
                    print(f"Hồ sơ cũ đã thuộc về {owner.email}", file=sys.stderr)
                    return 0 if owner.id == account.id else 1
                left = account.profile_id
                account.profile_id = old_id
                db.commit()
                print(f"Đã chuyển hồ sơ cũ cho {account.email}. Hồ sơ vừa tạo khi đăng ký vẫn còn trong database: {left}")
                return 0
            password = getpass.getpass("Mật khẩu mới (không hiện khi gõ): ")
            if not 8 <= len(password) <= 128 or password != getpass.getpass("Nhập lại: "):
                print("Mật khẩu cần từ 8 ký tự và hai lần nhập phải giống nhau", file=sys.stderr)
                return 1
            account.password_hash = hash_password(password)
            db.query(UserSession).filter(UserSession.account_id == account.id).delete()
            db.commit()
            print("Đã đổi mật khẩu")
            return 0
    except SQLAlchemyError as exc:
        print(f"Lỗi database: {getattr(exc, 'orig', None) or type(exc).__name__}\nNếu báo thiếu bảng, chạy trước: python -m app.migrate", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
