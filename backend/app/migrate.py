"""Apply database/migrations/*.sql to an existing database. Every file may run more than once.

python -m app.migrate
"""

from pathlib import Path
import sys

from sqlalchemy.exc import SQLAlchemyError

from app.config import BACKEND_DIR
from app.database import engine

MIGRATIONS: Path = BACKEND_DIR.parent / "database" / "migrations"


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    files = sorted(MIGRATIONS.glob("*.sql"))
    try:
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as connection:
            for path in files:
                connection.exec_driver_sql(path.read_text(encoding="utf-8"))
                print(f"Xong {path.name}")
    except SQLAlchemyError as exc:
        print(f"Lỗi database: {getattr(exc, 'orig', None) or type(exc).__name__}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
