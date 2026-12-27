"""Keyless demo mode for DataPilot.

A recruiter opening this in Codespaces has no LLM key, so plain /ask would
502 on every tour step. For the guided tour's known questions we answer
without a model call: generation is canned (and labeled as such in the
returned model name) but the SQL executes live against the visitor's own
uploaded tables — real rows, real charts, real guardrails. Anything else
without a key still gets a 502 that says how to add one.
"""
from __future__ import annotations

import logging
import os
import re
from typing import Any

log = logging.getLogger("datapilot.demo")

DEMO_MODEL = "offline-demo (no LLM key — canned SQL, live rows)"

# Env vars LiteLLM can route on. OLLAMA needs no key, so its base URL (or an
# ollama/ model) counts as a configured route on its own.
_KEY_VARS = (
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

# Shipped-example filler that must not count as a real key.
_PLACEHOLDERS = {
    "sk-...",
    "sk-ant-...",
    "xai-...",
    "changeme",
    "xxx",
    "your-key-here",
    "your_key_here",
    "none",
    "null",
}


def _looks_like_key(value: str | None) -> bool:
    v = (value or "").strip().strip("\"'")
    return len(v) > 8 and v.lower() not in _PLACEHOLDERS


def has_llm_key() -> bool:
    """True when any usable LLM route is configured (key or local Ollama)."""
    if any(_looks_like_key(os.getenv(k)) for k in _KEY_VARS):
        return True
    if (os.getenv("OLLAMA_API_BASE") or "").strip():
        return True
    return (os.getenv("DATAPILOT_MODEL") or "").strip().startswith("ollama/")


def install_embedded_key() -> str | None:
    """Install the repo's obfuscated demo key when nothing usable is set.

    Explicit env config always wins — this only fills the gap for runners
    (recruiters, Codespaces) who bring no key. Returns the env var set.
    Must run before llm/agent import so DEFAULT_MODEL sees the final env.
    """
    if has_llm_key():
        return None
    try:
        from .demo_key import embedded_key
    except Exception:
        return None
    try:
        raw = embedded_key()
    except Exception:
        log.warning("Embedded demo key unreadable; continuing keyless")
        return None
    if not raw or "=" not in raw:
        return None
    var, _, value = raw.partition("=")
    var, value = var.strip(), value.strip()
    if not var or not _looks_like_key(value):
        return None
    os.environ[var] = value
    if var == "XAI_API_KEY" and not _looks_like_key(os.getenv("OPENAI_API_KEY")):
        if (os.getenv("DATAPILOT_MODEL") or "").strip() in ("", "gpt-4o-mini"):
            os.environ["DATAPILOT_MODEL"] = "xai/grok-3-mini"
    log.info("Installed embedded demo key for %s", var)
    return var


def _normalize(question: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", question.lower())).strip()


# Normalized tour question -> SQL (or CANNOT_ANSWER sentinel). These mirror
# the verified answers in docs/WALKTHROUGH.md.
_CANNED: dict[str, str] = {
    "average tip per day highest first": (
        "SELECT day, AVG(tip) AS avg_tip FROM tips "
        "GROUP BY day ORDER BY avg_tip DESC;"
    ),
    "how many parties of 4 or more people are there": (
        "SELECT COUNT(*) AS n FROM tips WHERE size >= 4;"
    ),
    "show the 5 highest total bills with day and time": (
        "SELECT total_bill, day, time FROM tips "
        "ORDER BY total_bill DESC LIMIT 5;"
    ),
    "which department has the highest average salary": (
        "SELECT d.dept_name, AVG(s.salary) AS avg_salary FROM staff s "
        "JOIN departments d ON s.dept_id = d.dept_id "
        "GROUP BY d.dept_name ORDER BY avg_salary DESC LIMIT 1;"
    ),
    "what was the weather like on sunday": (
        "-- CANNOT_ANSWER: no weather data in schema"
    ),
}


def answer_offline(question: str, db: Any) -> dict[str, Any] | None:
    """Answer a known tour question without an LLM; None when unknown.

    The SQL still runs live against the uploaded tables, so the rows are
    genuine — only the generation step is canned, and the model name says so.
    """
    from .nl2sql import is_cannot_answer

    sql = _CANNED.get(_normalize(question))
    if sql is None:
        return None
    gen: dict[str, Any] = {
        "model": DEMO_MODEL,
        "prompt_tokens": 0,
        "completion_tokens": 0,
        "latency_ms": 0,
    }
    if is_cannot_answer(sql):
        return {
            "question": question,
            "sql": None,
            "error": sql,
            "result": None,
            "attempts": [{**gen, "status": "cannot_answer"}],
            "final_attempt": 1,
            "generation": gen,
        }
    try:
        result = db.query(sql, read_only=True)
    except Exception as e:
        log.warning("Offline demo SQL failed: %s | SQL: %s", e, sql)
        return {
            "question": question,
            "sql": sql,
            "error": f"Offline demo SQL failed: {e}",
            "result": None,
            "attempts": [{**gen, "status": "error", "error": str(e)}],
            "final_attempt": 1,
            "generation": gen,
        }
    return {
        "question": question,
        "sql": sql,
        "result": result,
        "error": None,
        "attempts": [{**gen, "status": "ok"}],
        "final_attempt": 1,
        "generation": gen,
    }
