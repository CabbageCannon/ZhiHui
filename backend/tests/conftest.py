import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# 导入应用前指定隔离数据库，测试不接触本地演示数据。
os.environ["DATABASE_URL"] = (
    "sqlite:///"
    + (Path(tempfile.mkdtemp(prefix="conference-import-")) / "import.db").as_posix()
)
os.environ["MAIL_MODE"] = "local"

from app import config, seed as seed_module
from app.db import get_db
from app.main import app


@pytest.fixture
def clients(tmp_path, monkeypatch):
    engine = create_engine(
        "sqlite:///" + (tmp_path / "test.db").as_posix(),
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    factory = sessionmaker(bind=engine, expire_on_commit=False)
    uploads = tmp_path / "uploads"
    uploads.mkdir()
    monkeypatch.setattr(config, "UPLOAD_DIR", uploads)
    monkeypatch.setattr(seed_module, "engine", engine)
    monkeypatch.setattr(seed_module, "SessionLocal", factory)
    seed_module.seed()

    def test_db():
        with factory() as db:
            yield db

    app.dependency_overrides[get_db] = test_db
    opened = []

    def make(account=None):
        client = TestClient(app)
        opened.append(client)
        if account:
            prefix = account if account.startswith("expert") else account
            password = (
                "Expert123!"
                if account.startswith("expert")
                else "Admin123!"
                if account == "admin"
                else "Author123!"
            )
            result = client.post(
                "/api/auth/login",
                json={
                    "email": prefix + "@conference.example.com",
                    "password": password,
                },
            )
            assert result.status_code == 200, result.text
        return client

    yield make
    for client in opened:
        client.close()
    app.dependency_overrides.clear()
    engine.dispose()
