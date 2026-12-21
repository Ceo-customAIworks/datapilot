from __future__ import annotations

import pytest

from app.nl2sql import extract_sql, is_cannot_answer


@pytest.mark.parametrize("raw,expected", [
    ("SELECT 1", "SELECT 1"),
    ("SELECT 1;", "SELECT 1"),
    ("```sql\nSELECT 1\n```", "SELECT 1"),
    ("```\nSELECT 1\n```", "SELECT 1"),
    ("  SELECT 1  ", "SELECT 1"),
    ("SELECT 1\n\n", "SELECT 1"),
    ("SELECT 1;\n", "SELECT 1"),
])
def test_extract_sql(raw, expected):
    assert extract_sql(raw) == expected


def test_cannot_answer_detected():
    assert is_cannot_answer("-- CANNOT_ANSWER: no such table")
    assert is_cannot_answer("  -- CANNOT_ANSWER: bad schema")
    assert not is_cannot_answer("SELECT 1")
    assert not is_cannot_answer("")
