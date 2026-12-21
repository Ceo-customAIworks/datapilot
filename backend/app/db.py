from __future__ import annotations

import re
from pathlib import Path

import duckdb

_TABLE_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")
_FORBIDDEN = re.compile(
    r"^\s*(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|MERGE|REPLACE|ATTACH|DETACH|COPY)\b",
    re.IGNORECASE,
)


class Database:
    def __init__(self, path: str):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = duckdb.connect(path)

    def _safe(self, name: str) -> str:
        if not _TABLE_RE.match(name):
            raise ValueError(f"Invalid table name: {name!r}")
        return name

    def load_csv(self, table_name: str, csv_path: str) -> dict:
        table_name = self._safe(table_name)
        safe_path = csv_path.replace("'", "''")
        self.conn.execute(
            f"CREATE OR REPLACE TABLE {table_name} AS "
            f"SELECT * FROM read_csv_auto('{safe_path}')"
        )
        cols = self.conn.execute(f"DESCRIBE {table_name}").fetchall()
        rc = self.conn.execute(f"SELECT COUNT(*) FROM {table_name}").fetchone()[0]
        return {
            "table": table_name,
            "columns": [{"name": c[0], "type": c[1]} for c in cols],
            "row_count": int(rc),
        }

    def list_tables(self) -> list[str]:
        return [r[0] for r in self.conn.execute("SHOW TABLES").fetchall()]

    def describe_table(self, table_name: str) -> dict:
        table_name = self._safe(table_name)
        cols = self.conn.execute(f"DESCRIBE {table_name}").fetchall()
        rc = self.conn.execute(f"SELECT COUNT(*) FROM {table_name}").fetchone()[0]
        cur = self.conn.execute(f"SELECT * FROM {table_name} LIMIT 3")
        sample = cur.fetchall()
        scols = [d[0] for d in cur.description] if cur.description else []
        return {
            "table": table_name,
            "columns": [{"name": c[0], "type": c[1]} for c in cols],
            "row_count": int(rc),
            "sample_rows": [dict(zip(scols, r)) for r in sample],
        }

    def query(self, sql: str, limit: int = 1000, read_only: bool = False) -> dict:
        if read_only and _FORBIDDEN.match(sql):
            word = sql.strip().split()[0].upper()
            raise ValueError(f"Read-only mode: {word} not allowed")
        cur = self.conn.execute(sql)
        columns = [d[0] for d in cur.description] if cur.description else []
        rows = cur.fetchmany(limit) if columns else []
        return {
            "columns": columns,
            "rows": [list(r) for r in rows],
            "truncated": len(rows) == limit,
        }
