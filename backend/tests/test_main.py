"""API layer tests against the FastAPI app (no LLM needed — /ask is mocked)."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app

FIXTURE = Path(__file__).parent / "fixtures" / "sample.csv"


@pytest.fixture
def client(tmp_path, monkeypatch):
    import app.main as main_mod
    from app.db import Database

    mem = Database(":memory:")
    mem.load_csv("sample", str(FIXTURE))
    monkeypatch.setattr(main_mod, "db", mem)
    monkeypatch.setattr(main_mod, "DATA_DIR", tmp_path)
    with TestClient(app) as c:
        yield c


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_version(client):
    j = client.get("/version").json()
    assert j["name"] == "DataPilot"


def test_tables(client):
    assert "sample" in client.get("/tables").json()["tables"]


def test_describe(client):
    j = client.get("/tables/sample").json()
    assert j["table"] == "sample"
    assert j["row_count"] == 5


def test_query_read_only_by_default(client):
    r = client.post("/query", json={"sql": "SELECT id FROM sample WHERE id = 1"})
    assert r.status_code == 200
    assert r.json()["rows"] == [[1]]


def test_query_blocks_write_by_default(client):
    r = client.post("/query", json={"sql": "DROP TABLE sample"})
    assert r.status_code == 400
    assert "Read-only" in r.json()["detail"]


def test_query_blocks_multi_statement_by_default(client):
    r = client.post(
        "/query", json={"sql": "SELECT 1; DROP TABLE sample"}
    )
    assert r.status_code == 400
    assert "multiple statements" in r.json()["detail"]


def test_query_comment_prefix_blocked(client):
    r = client.post(
        "/query", json={"sql": "-- hi\nDROP TABLE sample"}
    )
    assert r.status_code == 400


def test_query_opts_into_write(client):
    r = client.post("/query", json={"sql": "CREATE TABLE t AS SELECT 1 AS a", "read_only": False})
    assert r.status_code == 200


def test_ask_returns_structured_response(client, monkeypatch):

    def fake(question, db, model=None, max_attempts=3, api_key=None):
        return {
            "question": question,
            "sql": "SELECT 1 AS a",
            "result": {"columns": ["a"], "rows": [[1]], "truncated": False},
            "error": None,
            "attempts": [
                {
                    "sql": "SELECT 1 AS a",
                    "status": "ok",
                    "model": "m",
                    "prompt_tokens": 1,
                    "completion_tokens": 1,
                    "latency_ms": 5,
                }
            ],
            "final_attempt": 1,
        }

    monkeypatch.setattr("app.main.ask_with_agent", fake)
    # Pin a (fake) key so /ask takes the live-agent path even in keyless CI.
    monkeypatch.setenv("OPENAI_API_KEY", "unit-test-key-for-live-path")
    r = client.post("/ask", json={"question": "whatever"})
    assert r.status_code == 200
    j = r.json()
    assert j["sql"] == "SELECT 1 AS a"
    assert j["result"]["rows"] == [[1]]


def test_ask_unknown_question_without_key_is_502(client, monkeypatch):
    for var in (
        "OPENAI_API_KEY",
        "ANTHROPIC_API_KEY",
        "XAI_API_KEY",
        "OPENROUTER_API_KEY",
        "GEMINI_API_KEY",
        "GROQ_API_KEY",
        "MISTRAL_API_KEY",
        "COHERE_API_KEY",
        "TOGETHER_API_KEY",
        "FIREWORKS_API_KEY",
        "DEEPSEEK_API_KEY",
        "OLLAMA_API_BASE",
        "DATAPILOT_MODEL",
    ):
        monkeypatch.delenv(var, raising=False)
    r = client.post("/ask", json={"question": "whatever"})
    assert r.status_code == 502
    assert "No LLM key configured" in r.json()["detail"]


def test_ask_tour_question_without_key_runs_offline(client, monkeypatch):
    for var in (
        "OPENAI_API_KEY",
        "ANTHROPIC_API_KEY",
        "XAI_API_KEY",
        "OPENROUTER_API_KEY",
        "GEMINI_API_KEY",
        "GROQ_API_KEY",
        "MISTRAL_API_KEY",
        "COHERE_API_KEY",
        "TOGETHER_API_KEY",
        "FIREWORKS_API_KEY",
        "DEEPSEEK_API_KEY",
        "OLLAMA_API_BASE",
        "DATAPILOT_MODEL",
    ):
        monkeypatch.delenv(var, raising=False)
    r = client.post(
        "/ask", json={"question": "What was the weather like on Sunday?"}
    )
    assert r.status_code == 200
    j = r.json()
    assert j["sql"] is None
    assert "CANNOT_ANSWER" in j["error"]
    assert j["generation"]["model"].startswith("offline-demo")


def test_ask_needs_table(client, monkeypatch):
    from app.db import Database

    empty_db = Database(":memory:")
    monkeypatch.setattr("app.main.db", empty_db)
    r = client.post("/ask", json={"question": "x"})
    assert r.status_code == 400
    assert "No tables loaded" in r.json()["detail"]
