"""Cover POST /upload and _table_name_from_filename (isolated tmp DATA_DIR)."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import _table_name_from_filename, app

FIXTURE = Path(__file__).parent / "fixtures" / "sample.csv"
BAD_BYTES = b"\xff\xfe\x00\x01 not csv \x00\xff"


@pytest.fixture
def isolated_client(tmp_path, monkeypatch):
    import app.main as main_mod
    from app.db import Database

    mem = Database(":memory:")
    monkeypatch.setattr(main_mod, "db", mem)
    monkeypatch.setattr(main_mod, "DATA_DIR", tmp_path)
    with TestClient(app) as c:
        yield c


@pytest.mark.parametrize(
    ("filename", "expected"),
    [
        ("upload.csv", "upload"),
        ("My Data-2024.CSV", "my_data_2024"),
        ("a-b.csv", "a_b"),
        ("a_b.csv", "a_b"),  # collides with a-b.csv on purpose
        ("123.csv", "t_123"),
        ("9lives.csv", "t_9lives"),
        ("---.csv", "t_table"),
        ("", "t_table"),
        ("../../etc/passwd.csv", "passwd"),
        ("My__File  Name!.csv", "my_file_name"),
    ],
)
def test_table_name_from_filename(filename, expected):
    assert _table_name_from_filename(filename) == expected


def test_upload_success_writes_table_and_cleans_tmp(isolated_client, tmp_path):
    data = FIXTURE.read_bytes()
    r = isolated_client.post(
        "/upload", files={"file": ("My Data-2024.CSV", data, "text/csv")}
    )
    assert r.status_code == 200
    body = r.json()
    assert body["table"] == "my_data_2024"
    assert body["row_count"] == 5
    assert list(tmp_path.glob("*.csv")) == []
    assert "my_data_2024" in isolated_client.get("/tables").json()["tables"]
    q = isolated_client.post(
        "/query", json={"sql": "SELECT COUNT(*) FROM my_data_2024"}
    )
    assert q.status_code == 200
    assert q.json()["rows"] == [[5]]


def test_upload_size_cap_returns_413_without_staging(
    isolated_client, tmp_path, monkeypatch
):
    monkeypatch.setenv("MAX_UPLOAD_MB", "0")
    r = isolated_client.post(
        "/upload",
        files={"file": ("sample.csv", FIXTURE.read_bytes(), "text/csv")},
    )
    assert r.status_code == 413
    assert "max 0 MB" in r.json()["detail"]
    assert list(tmp_path.glob("*.csv")) == []


def test_upload_bad_csv_returns_400_and_cleans_tmp(isolated_client, tmp_path):
    r = isolated_client.post(
        "/upload", files={"file": ("bad.csv", BAD_BYTES, "text/csv")}
    )
    assert r.status_code == 400
    assert r.json()["detail"]
    assert list(tmp_path.glob("*.csv")) == []
    assert "bad" not in isolated_client.get("/tables").json()["tables"]


def test_upload_colliding_names_overwrite_same_table(isolated_client):
    data = FIXTURE.read_bytes()
    for name in ("a-b.csv", "a_b.csv"):
        r = isolated_client.post(
            "/upload", files={"file": (name, data, "text/csv")}
        )
        assert r.status_code == 200
        assert r.json()["table"] == "a_b"
    tables = isolated_client.get("/tables").json()["tables"]
    assert tables.count("a_b") == 1
