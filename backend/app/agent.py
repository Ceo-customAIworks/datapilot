"""Agent loop with self-correction for DataPilot."""
from __future__ import annotations

import logging
from typing import Any

from .db import Database
from .llm import complete
from .nl2sql import SYSTEM_PROMPT, build_schema_context, extract_sql, is_cannot_answer

log = logging.getLogger("datapilot.agent")

MAX_ATTEMPTS = 3

REPAIR_PROMPT = """You previously generated this SQL for the question, but it failed.

Question: {question}

Failed SQL:
{sql}

Error:
{error}

Schema:
{schema}

Write a corrected DuckDB SQL query that answers the question.
Return ONLY the SQL. No explanation, no markdown fences.
If it is still impossible, return exactly:
-- CANNOT_ANSWER: <short reason>
"""


def _run_sql(db: Database, sql: str) -> dict[str, Any]:
    return db.query(sql, read_only=True)


def ask_with_agent(
    question: str,
    db: Database,
    model: str | None = None,
    max_attempts: int = MAX_ATTEMPTS,
    api_key: str | None = None,
) -> dict[str, Any]:
    """Generate SQL, execute it, and self-correct on failure.

    api_key is a per-request browser-supplied key: used for this question
    only, never stored or logged.
    """
    schema = build_schema_context(db)
    attempts: list[dict[str, Any]] = []
    last_sql = ""
    last_error = ""

    # The repair prompt carries the database's verbatim error: it names the real
    # column/type, which is the highest-signal token for the fix. Every attempt
    # is returned to the caller — the audit trail is the product, not exhaust.
    for attempt in range(1, max_attempts + 1):
        if attempt == 1:
            user_msg = (
                f"Schema:\n{schema}\n\n"
                f"Question: {question}\n\n"
                "Write the SQL query."
            )
        else:
            user_msg = REPAIR_PROMPT.format(
                question=question,
                sql=last_sql,
                error=last_error,
                schema=schema,
            )

        try:
            resp = complete(SYSTEM_PROMPT, user_msg, model=model, api_key=api_key)
        except Exception as e:
            log.exception("LLM call failed on attempt %d", attempt)
            return {
                "question": question,
                "sql": last_sql or None,
                "error": f"LLM call failed: {e}",
                "result": None,
                "attempts": attempts,
                "final_attempt": attempt,
            }

        sql = extract_sql(resp.content)
        gen = {
            "sql": sql,
            "model": resp.model,
            "prompt_tokens": resp.prompt_tokens,
            "completion_tokens": resp.completion_tokens,
            "latency_ms": resp.latency_ms,
            "raw": resp.content,
        }

        if not sql.strip():
            attempts.append({**gen, "status": "empty"})
            last_sql, last_error = sql, "Model returned empty SQL"
            continue

        if is_cannot_answer(sql):
            attempts.append({**gen, "status": "cannot_answer"})
            return {
                "question": question,
                "sql": None,
                "error": sql,
                "result": None,
                "attempts": attempts,
                "final_attempt": attempt,
                "generation": gen,
            }

        try:
            result = _run_sql(db, sql)
            attempts.append({**gen, "status": "ok"})
            return {
                "question": question,
                "sql": sql,
                "result": result,
                "error": None,
                "attempts": attempts,
                "final_attempt": attempt,
                "generation": gen,
            }
        except Exception as e:
            err = str(e)
            log.warning("SQL failed (attempt %d): %s | SQL: %s", attempt, err, sql)
            attempts.append({**gen, "status": "error", "error": err})
            last_sql, last_error = sql, err

    return {
        "question": question,
        "sql": last_sql or None,
        "error": f"Failed after {max_attempts} attempts. Last error: {last_error}",
        "result": None,
        "attempts": attempts,
        "final_attempt": max_attempts,
    }
