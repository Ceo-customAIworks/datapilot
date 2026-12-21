from __future__ import annotations

from pathlib import Path

import pytest

from app.db import Database

FIXTURE = Path(__file__).parent / "fixtures" / "sample.csv"


@pytest.fixture
def db(tmp_path):
    d = Database(str(tmp_path / "test.duckdb"))
    d.load_csv("sample", str(FIXTURE))
    return d


def test_load_csv(db):
    assert "sample" in db.list_tables()
    info = db.describe_table("sample")
    assert info["row_count"] == 5
    assert {c["name"] for c in info["columns"]} == {"id", "name", "category", "value"}


def test_query(db):
    r = db.query("SELECT name FROM sample ORDER BY id LIMIT 2")
    assert r["columns"] == ["name"]
    assert r["rows"] == [["alpha"], ["beta"]]


def test_invalid_table_name_rejected():
    d = Database(":memory:")
    with pytest.raises(ValueError):
        d.load_csv("bad name!", str(FIXTURE))


def test_readonly_blocks_ddl(db):
    with pytest.raises(ValueError, match="Read-only"):
        db.query("DROP TABLE sample", read_only=True)


def test_readonly_blocks_dml(db):
    with pytest.raises(ValueError, match="Read-only"):
        db.query("DELETE FROM sample WHERE id = 1", read_only=True)


def test_readonly_allows_select(db):
    r = db.query("SELECT COUNT(*) FROM sample", read_only=True)
    assert r["rows"] == [[5]]
