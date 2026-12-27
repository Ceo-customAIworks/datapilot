from __future__ import annotations

import pytest

from app import demo
from app.db import Database
from app.demo import answer_offline, has_llm_key, install_embedded_key
from app.demo_key import decrypt_blob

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
def clean_env(monkeypatch):
    for k in KEY_VARS + ("OLLAMA_API_BASE", "DATAPILOT_MODEL"):
        monkeypatch.delenv(k, raising=False)


def test_decrypt_blob_vector():
    assert (
        decrypt_blob(
            "LjKhuoo+I+vRM7lv0sKLQ6IbmCOs5uoblKqX4C3DnQ4kP5Q=",
            "unit-test-salt",
            "alpha",
            "beta",
        )
        == "XAI_API_KEY=xai-unit-test-key-12345"
    )


def test_decrypt_blob_rejects_garbage():
    with pytest.raises(Exception):
        decrypt_blob("!!!not-base64!!!", "s", "a", "b")


def test_has_llm_key_empty(clean_env):
    assert not has_llm_key()


def test_has_llm_key_placeholder(clean_env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-...")
    assert not has_llm_key()


def test_has_llm_key_real(clean_env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-live-value-1234567890")
    assert has_llm_key()


def test_has_llm_key_ollama(clean_env, monkeypatch):
    monkeypatch.setenv("OLLAMA_API_BASE", "http://localhost:11434")
    assert has_llm_key()


def test_install_embedded_key_env_wins(clean_env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-live-value-1234567890")
    assert install_embedded_key() is None
    assert demo.os.getenv("XAI_API_KEY") is None


def test_install_embedded_key_placeholder_blob(clean_env):
    # No blob shipped yet -> nothing installed, no crash.
    assert install_embedded_key() is None


TIPS = """total_bill,tip,smoker,day,time,size
50.81,10.0,No,Sun,Dinner,3
10.34,1.66,No,Sun,Dinner,3
21.01,3.5,No,Sun,Dinner,3
48.33,1.0,No,Sat,Dinner,4
15.0,2.0,Yes,Fri,Lunch,2
"""


@pytest.fixture
def tips_db(tmp_path):
    csv = tmp_path / "tips.csv"
    csv.write_text(TIPS)
    d = Database(str(tmp_path / "demo.duckdb"))
    d.load_csv("tips", str(csv))
    return d


def test_offline_money_question_runs_live(tips_db):
    r = answer_offline("Average tip per day, highest first.", tips_db)
    assert r is not None
    assert r["error"] is None
    assert r["sql"] and "GROUP BY" in r["sql"]
    assert r["result"]["rows"][0][0] == "Sun"
    assert r["generation"]["model"].startswith("offline-demo")
    assert r["attempts"][0]["status"] == "ok"


def test_offline_honesty_sentinel(tips_db):
    r = answer_offline("What was the weather like on Sunday?", tips_db)
    assert r is not None
    assert r["sql"] is None
    assert r["error"] and "CANNOT_ANSWER" in r["error"]
    assert r["result"] is None


def test_offline_unknown_question_is_none(tips_db):
    assert answer_offline("Tell me a joke about databases", tips_db) is None


def test_offline_missing_table_is_error(tmp_path):
    d = Database(str(tmp_path / "empty.duckdb"))
    r = answer_offline("Average tip per day, highest first.", d)
    assert r is not None
    assert r["result"] is None
    assert r["error"] is not None
