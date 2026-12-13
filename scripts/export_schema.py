"""从同一份 ORM 模型导出 SQLite / MySQL DDL，避免手写文档与代码漂移。"""

import sys
from pathlib import Path

from sqlalchemy import create_mock_engine

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.db import Base
from app import models  # noqa: F401


for dialect in ["sqlite", "mysql"]:
    statements = []

    def collect(sql, *args, **kwargs):
        statements.append(str(sql.compile(dialect=mock.dialect)).strip() + ";")

    mock = create_mock_engine(dialect + "://", collect)
    Base.metadata.create_all(mock)
    destination = ROOT / "docs" / f"schema-{dialect}.sql"
    destination.write_text(
        "-- Generated from backend/app/models.py\n-- MySQL requires 8.0.16+ for enforced CHECK constraints.\n\n"
        + "\n\n".join(statements)
        + "\n",
        encoding="utf-8",
    )
    print(f"{dialect}: {len(Base.metadata.tables)} tables -> {destination}")
