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


def test_readonly_allows_forbidden_words_in_quoted_values(db):
    r = db.query("SELECT 'DROP TABLE' AS label", read_only=True)
    assert r["rows"] == [["DROP TABLE"]]


# --- read-only guard: multi-statement and comment-prefix bypasses ---


def test_readonly_blocks_multi_statement(db):
    with pytest.raises(ValueError, match="multiple statements"):
        db.query("SELECT 1; DROP TABLE sample", read_only=True)


def test_readonly_blocks_line_comment_prefix(db):
    with pytest.raises(ValueError, match="Read-only"):
        db.query("-- innocuous header\nDROP TABLE sample", read_only=True)


def test_readonly_blocks_block_comment_prefix(db):
    with pytest.raises(ValueError, match="Read-only"):
        db.query("/* harmless note */DELETE FROM sample", read_only=True)


def test_readonly_blocks_comment_prefixes_before_write(db):
    for bad in [
        "-- c\nALTER TABLE sample ADD COLUMN x INTEGER",
        "/* x */ CREATE TABLE ev AS SELECT 1",
        "-- c\nINSERT INTO sample VALUES (9, 'z', 'z', 1)",
    ]:
        with pytest.raises(ValueError, match="Read-only"):
            db.query(bad, read_only=True)


def test_readonly_blocks_extra_db_commands(db):
    for bad in ["EXPORT DATABASE '/tmp/x'", "INSTALL 'httpfs'", "LOAD 'something'"]:
        with pytest.raises(ValueError, match="Read-only"):
            db.query(bad, read_only=True)


def test_readonly_blocks_database_maintenance_commands(db):
    for bad in [
        "VACUUM",
        "CHECKPOINT",
        "BEGIN",
        "COMMIT",
        "ROLLBACK",
        "PRAGMA disable_checkpoint_on_shutdown",
    ]:
        with pytest.raises(ValueError, match="Read-only"):
            db.query(bad, read_only=True)


def test_readonly_allows_select_with_comments(db):
    """Real, inoffensive comments must still pass — DuckDB ignores them when running."""
    r = db.query("-- a comment\nSELECT id FROM sample WHERE id = 3", read_only=True)
    assert r["rows"] == [[3]]


# --- reserved-word table names ---


def test_reserved_word_table_loads_and_queries(tmp_path):
    d = Database(str(tmp_path / "t.duckdb"))
    d.load_csv("order", str(FIXTURE))
    info = d.describe_table("order")
    assert info["table"] == "order"
    r = d.query('SELECT COUNT(*) FROM "order"', read_only=True)
    assert r["rows"] == [[5]]


# --- JSON safety: NaN / Decimal / date / bytes never 500 the API ---


def test_json_safe_values(tmp_path):
    d = Database(str(tmp_path / "t.duckdb"))
    d.conn.execute(
        "CREATE TABLE v AS SELECT "
        "'NaN'::DOUBLE AS nan, 'Infinity'::DOUBLE AS inf, "
        "DATE '2024-01-02' AS dt, TIMESTAMP '2024-01-02 15:30' AS ts, "
        "3.5 AS dec, 1 AS i"
    )
    r = d.query("SELECT * FROM v", read_only=True)
    assert r["rows"] == [[None, None, "2024-01-02", "2024-01-02T15:30:00", 3.5, 1]]
    import json

    json.dumps(r)  # must not raise


# --- truncation flag is truthful ---


def test_truncated_false_when_exactly_limit_rows_returned(db):
    d = Database(":memory:")
    d.conn.execute("CREATE TABLE s AS SELECT range AS i FROM range(5)")
    r = d.query("SELECT i FROM s ORDER BY i", read_only=True, limit=5)
    assert len(r["rows"]) == 5
    assert r["truncated"] is False


def test_truncated_true_when_more_rows_exist(db):
    d = Database(":memory:")
    d.conn.execute("CREATE TABLE s AS SELECT range AS i FROM range(10)")
    r = d.query("SELECT i FROM s ORDER BY i", read_only=True, limit=3)
    assert len(r["rows"]) == 3
    assert r["truncated"] is True


def test_non_select_query_returns_empty_rows(db):
    r = db.query("CREATE TABLE temp_t AS SELECT 1 AS a", read_only=False)
    assert r["rows"] == [[1]]
    assert r["truncated"] is False
