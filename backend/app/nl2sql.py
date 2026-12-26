from __future__ import annotations

import re

from .db import Database

SYSTEM_PROMPT = """You are a SQL expert working with DuckDB.
Given a database schema and a question, write a single DuckDB SQL query that answers it.

Rules:
- Return ONLY the SQL query. No explanation, no markdown fences, no commentary.
- Use DuckDB SQL syntax (QUALIFY, list_*, struct_pack are all available).
- Always alias computed columns (e.g. COUNT(*) AS n, AVG(tip) AS avg_tip).
- If a table or column name collides with a SQL keyword (order, select, group, …),
  reference it in double quotes (e.g. FROM "order").
- Never invent tables or columns. Use only what is in the schema.
- Do not modify data (no INSERT/UPDATE/DELETE/DROP/ALTER/CREATE).
- Use LIMIT 1000 for detail queries; omit LIMIT for aggregates.
- If the question cannot be answered from the schema, return exactly:
  -- CANNOT_ANSWER: <short reason>
"""


def build_schema_context(db: Database) -> str:
    tables = db.list_tables()
    if not tables:
        return "(no tables available)"
    parts: list[str] = []
    for t in tables:
        info = db.describe_table(t)
        cols = ", ".join(f"{c['name']} ({c['type']})" for c in info["columns"])
        sample = info["sample_rows"][:3]
        parts.append(
            f"Table: {t}\n"
            f"  Rows: {info['row_count']}\n"
            f"  Columns: {cols}\n"
            f"  Sample: {sample}"
        )
    return "\n\n".join(parts)


_SQL_FENCE_RE = re.compile(r"```(?:sql)?\s*(.*?)```", re.DOTALL | re.IGNORECASE)


def extract_sql(text: str) -> str:
    # Models wrap SQL in fences despite being told not to. Parse, don't trust.
    text = text.strip()
    m = _SQL_FENCE_RE.search(text)
    if m:
        text = m.group(1).strip()
    return text.rstrip(";").strip()


def is_cannot_answer(sql: str) -> bool:
    # The sentinel is a SQL comment so that even if it ever reached the
    # executor, it runs as a no-op instead of a query. Declining is safe.
    upper = sql.upper()
    return "CANNOT_ANSWER" in upper and upper.lstrip().startswith("--")
