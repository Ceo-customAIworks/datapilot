"""Agent loop (self-correction) tests — LLM is faked so no key is needed."""

from __future__ import annotations

from pathlib import Path

from app.agent import ask_with_agent
from app.db import Database

FIXTURE = Path(__file__).parent / "fixtures" / "sample.csv"

OK_SQL = "SELECT name FROM sample ORDER BY id LIMIT 2"
BAD_SQL = "SELECT nope FROM sample"


class FakeLLM:
    """Programmable stand-in for litellm.completion."""

    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def __call__(self, system, user, model=None, temperature=0.0, timeout=None,
                 api_key=None):
        self.calls.append((system, user, model, api_key))
        return self.responses.pop(0)


def _fake_complete(monkeypatch, responses):
    fake = FakeLLM(responses)
    monkeypatch.setattr("app.agent.complete", fake)
    return fake


def _db_with_sample(tmp_path):
    d = Database(str(tmp_path / "t.duckdb"))
    d.load_csv("sample", str(FIXTURE))
    return d


def _resp(content, model="fake-model"):
    class Resp:
        def __init__(self):
            self.content = content
            self.model = model
            self.prompt_tokens = 10
            self.completion_tokens = 4
            self.latency_ms = 123

    return Resp()


def test_agent_one_attempt_happy_path(tmp_path, monkeypatch):
    fake = _fake_complete(monkeypatch, [_resp(OK_SQL)])
    out = ask_with_agent("whoever", _db_with_sample(tmp_path))
    assert out["error"] is None
    assert out["sql"] == OK_SQL
    assert out["result"]["rows"] == [["alpha"], ["beta"]]
    assert out["final_attempt"] == 1
    assert len(out["attempts"]) == 1
    assert out["attempts"][0]["status"] == "ok"
    assert len(fake.calls) == 1


def test_agent_self_corrects_on_failure(tmp_path, monkeypatch):
    fake = _fake_complete(
        monkeypatch,
        [_resp(BAD_SQL), _resp(OK_SQL)],
    )
    out = ask_with_agent("x", _db_with_sample(tmp_path), max_attempts=3)
    assert out["error"] is None
    assert out["final_attempt"] == 2
    statuses = [a["status"] for a in out["attempts"]]
    assert statuses == ["error", "ok"]
    # repair prompt contains the error and the failed SQL
    assert BAD_SQL in fake.calls[1][1]
    assert "no such column" in fake.calls[1][1].lower() or "nope" in fake.calls[1][1]


def test_agent_cannot_answer_sentinel(tmp_path, monkeypatch):
    _fake_complete(monkeypatch, [_resp("-- CANNOT_ANSWER: no weather data")])
    out = ask_with_agent("weather", _db_with_sample(tmp_path))
    assert out["sql"] is None
    assert out["result"] is None
    assert out["final_attempt"] == 1
    assert out["attempts"][0]["status"] == "cannot_answer"


def test_agent_fails_after_max_attempts(tmp_path, monkeypatch):
    _fake_complete(
        monkeypatch, [_resp(BAD_SQL), _resp(BAD_SQL), _resp(BAD_SQL)]
    )
    out = ask_with_agent("x", _db_with_sample(tmp_path), max_attempts=3)
    assert out["error"] is not None
    assert "Failed after 3 attempts" in out["error"]
    assert out["final_attempt"] == 3
    assert len(out["attempts"]) == 3
    assert all(a["status"] == "error" for a in out["attempts"])


def test_agent_empty_sql_retried(tmp_path, monkeypatch):
    _fake_complete(
        monkeypatch,
        [_resp("   "), _resp(OK_SQL)],
    )
    out = ask_with_agent("x", _db_with_sample(tmp_path))
    assert out["error"] is None
    assert [a["status"] for a in out["attempts"]] == ["empty", "ok"]


def test_agent_llm_down(tmp_path, monkeypatch):
    def boom(system, user, model=None, temperature=0.0, timeout=None, api_key=None):
        raise RuntimeError("down")

    monkeypatch.setattr("app.agent.complete", boom)
    out = ask_with_agent("x", _db_with_sample(tmp_path))
    assert out["error"] is not None
    assert "LLM call failed" in out["error"]
    assert out["result"] is None
