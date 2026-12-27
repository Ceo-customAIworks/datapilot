"""BYOK (bring-your-own-key) tests: a browser-supplied key unlocks the live
model path for one question, without touching server env or server logs."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.agent import ask_with_agent
from app.db import Database
from app.llm import complete

FIXTURE = Path(__file__).parent / "fixtures" / "sample.csv"

KEY_VARS = (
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
)


@pytest.fixture
def no_server_key(monkeypatch):
    for k in KEY_VARS + ("OLLAMA_API_BASE", "DATAPILOT_MODEL"):
        monkeypatch.delenv(k, raising=False)


@pytest.fixture
def client(tmp_path, monkeypatch):
    import app.main as main_mod
    from app.db import Database as DB

    mem = DB(":memory:")
    mem.load_csv("sample", str(FIXTURE))
    monkeypatch.setattr(main_mod, "db", mem)
    monkeypatch.setattr(main_mod, "DATA_DIR", tmp_path)
    with TestClient(main_mod.app) as c:
        yield c


def test_complete_forwards_api_key(monkeypatch):
    seen = {}

    class Usage:
        prompt_tokens = 1
        completion_tokens = 2

    class Choice:
        class Msg:
            content = "SELECT 1"
        message = Msg()

    class Resp:
        choices = [Choice()]
        usage = Usage()

    def fake_completion(**kwargs):
        seen.update(kwargs)
        return Resp()

    monkeypatch.setattr("app.llm.litellm.completion", fake_completion)
    out = complete("sys", "hi", model="gpt-4o-mini", api_key="sk-user-123")
    assert seen.get("api_key") == "sk-user-123"
    assert out.model == "gpt-4o-mini"


def test_complete_omits_api_key_when_none(monkeypatch):
    seen = {"api_key": "SENTINEL"}

    class Usage:
        prompt_tokens = 0
        completion_tokens = 0

    class Choice:
        class Msg:
            content = "SELECT 1"
        message = Msg()

    class Resp:
        choices = [Choice()]
        usage = Usage()

    def fake_completion(**kwargs):
        seen.clear()
        seen.update(kwargs)
        return Resp()

    monkeypatch.setattr("app.llm.litellm.completion", fake_completion)
    complete("sys", "hi", model="gpt-4o-mini")
    assert "api_key" not in seen


def test_agent_forwards_api_key(tmp_path, monkeypatch):
    calls = []

    class R:
        content = "SELECT 1 AS a"
        model = "m"
        prompt_tokens = 1
        completion_tokens = 1
        latency_ms = 5

    def fake(system, user, model=None, temperature=0.0, timeout=None, api_key=None):
        calls.append(api_key)
        return R()

    monkeypatch.setattr("app.agent.complete", fake)
    d = Database(str(tmp_path / "t.duckdb"))
    d.load_csv("sample", str(FIXTURE))
    out = ask_with_agent("q", d, api_key="sk-user-123")
    assert out["error"] is None
    assert calls == ["sk-user-123"]


def test_ask_with_browser_key_skips_offline_gate(client, no_server_key, monkeypatch):
    seen = {}

    def fake(question, db, model=None, max_attempts=3, api_key=None):
        seen["api_key"] = api_key
        seen["model"] = model
        return {
            "question": question,
            "sql": "SELECT 1 AS a",
            "result": {"columns": ["a"], "rows": [[1]], "truncated": False},
            "error": None,
            "attempts": [],
            "final_attempt": 1,
        }

    monkeypatch.setattr("app.main.ask_with_agent", fake)
    r = client.post("/ask", json={"question": "anything at all", "api_key": "sk-user-123"})
    assert r.status_code == 200
    assert seen["api_key"] == "sk-user-123"
    # The key unlocks the call but is never echoed back.
    assert "sk-user-123" not in r.text


def test_ask_blank_browser_key_stays_keyless(client, no_server_key):
    r = client.post("/ask", json={"question": "a brand-new freeform question", "api_key": "   "})
    assert r.status_code == 502
    assert "Model key (optional)" in r.json()["detail"]


def test_ask_browser_key_needs_table(client, no_server_key, monkeypatch):
    from app.db import Database as DB

    monkeypatch.setattr("app.main.db", DB(":memory:"))
    r = client.post("/ask", json={"question": "x", "api_key": "sk-user-123"})
    assert r.status_code == 400


def test_status_reports_demo_when_keyless(client, no_server_key):
    j = client.get("/status").json()
    assert j["status"] == "ok"
    assert j["demo_mode"] is True
    assert j["llm_configured"] is False
    assert isinstance(j["model"], str) and j["model"]


def test_status_reports_live_with_server_key(client, no_server_key, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "unit-test-key-for-status")
    j = client.get("/status").json()
    assert j["llm_configured"] is True
    assert j["demo_mode"] is False
