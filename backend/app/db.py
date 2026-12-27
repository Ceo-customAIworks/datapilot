from __future__ import annotations

import datetime
import math
import re
import threading
from decimal import Decimal
from pathlib import Path

import duckdb

_TABLE_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")
_FORBIDDEN = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|MERGE|REPLACE"
    r"|ATTACH|DETACH|COPY|EXPORT|INSTALL|LOAD|VACUUM|CHECKPOINT"
    r"|BEGIN|COMMIT|ROLLBACK|CALL|SET|RESET|PRAGMA)\b",
    re.IGNORECASE,
)
_READ_ONLY_START = re.compile(
    r"^(SELECT|WITH|VALUES|TABLE|SHOW|DESCRIBE|DESC|SUMMARIZE|EXPLAIN)\b",
    re.IGNORECASE,
)


def _quote_ident(name: str) -> str:
    """Double-quote a validated identifier so reserved words (order, select, …) work."""
    return f'"{name}"'


def _scan_quoted(sql: str, i: int) -> int:
    """Return the index just past the quoted region starting at sql[i] (a ' or ")."""
    quote = sql[i]
    j = i + 1
    n = len(sql)
    while j < n:
        if sql[j] == quote:
            if j + 1 < n and sql[j + 1] == quote:  # doubled quote = escaped
                j += 2
                continue
            return j + 1
        j += 1
    return n  # unterminated literal — swallow the rest


def _strip_comments(sql: str) -> str:
    """Remove -- and /* */ comments while preserving quoted strings.

    The read-only guard checks the cleaned form, so a comment prefix can never
    hide a forbidden keyword (e.g. "-- hi\\nDROP TABLE t").
    """
    out: list[str] = []
    i, n = 0, len(sql)
    while i < n:
        ch = sql[i]
        if ch in ("'", '"'):
            j = _scan_quoted(sql, i)
            out.append(sql[i:j])
            i = j
        elif ch == "-" and sql[i + 1 : i + 2] == "-":
            end = sql.find("\n", i)
            i = n if end == -1 else end  # keep the newline itself
        elif ch == "/" and sql[i + 1 : i + 2] == "*":
            end = sql.find("*/", i + 2)
            i = n if end == -1 else end + 2
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def _mask_quoted(sql: str) -> str:
    """Replace quoted strings and identifiers with spaces for keyword scanning."""
    out: list[str] = []
    i, n = 0, len(sql)
    while i < n:
        if sql[i] in ("'", '"'):
            j = _scan_quoted(sql, i)
            out.append(" " * (j - i))
            i = j
        else:
            out.append(sql[i])
            i += 1
    return "".join(out)


def _split_statements(sql: str) -> list[str]:
    """Split on top-level ';' (outside string literals and quoted identifiers)."""
    # A ';' inside 'a;b' must not count as a second statement (false positive),
    # while 'SELECT 1; DROP TABLE t' must (the actual attack). Scan, don't regex.
    stmts: list[str] = []
    buf: list[str] = []
    i, n = 0, len(sql)
    while i < n:
        ch = sql[i]
        if ch in ("'", '"'):
            j = _scan_quoted(sql, i)
            buf.append(sql[i:j])
            i = j
        elif ch == ";":
            s = "".join(buf).strip()
            if s:
                stmts.append(s)
            buf = []
            i += 1
        else:
            buf.append(ch)
            i += 1
    s = "".join(buf).strip()
    if s:
        stmts.append(s)
    return stmts


def _json_safe(v):
    """Make a DuckDB value JSON-serializable (JSONResponse rejects NaN/Inf outright)."""
    if v is None or isinstance(v, (bool, int, str)):
        return v
    if isinstance(v, Decimal):
        v = float(v)
    if isinstance(v, float):
        return v if math.isfinite(v) else None
    if isinstance(v, (datetime.datetime, datetime.date, datetime.time)):
        return v.isoformat()
    if isinstance(v, (list, tuple, set)):
        return [_json_safe(x) for x in v]
    if isinstance(v, dict):
        return {str(k): _json_safe(x) for k, x in v.items()}
    if isinstance(v, bytes):
        return v.decode("utf-8", "replace")
    return str(v)  # UUID, struct, anything else — degrade to text


class Database:
    """DuckDB layer. All access is serialized with a lock: FastAPI runs sync
    endpoints in a threadpool and DuckDB keeps result state on the connection."""

    def __init__(self, path: str):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = duckdb.connect(path)
        self._lock = threading.Lock()

    def _safe(self, name: str) -> str:
        if not _TABLE_RE.match(name):
            raise ValueError(f"Invalid table name: {name!r}")
        return name

    def load_csv(self, table_name: str, csv_path: str) -> dict:
        table_name = self._safe(table_name)
        ident = _quote_ident(table_name)
        safe_path = csv_path.replace("'", "''")
        with self._lock:
            self.conn.execute(
                f"CREATE OR REPLACE TABLE {ident} AS "
                f"SELECT * FROM read_csv_auto('{safe_path}')"
            )
            cols = self.conn.execute(f"DESCRIBE {ident}").fetchall()
            rc = self.conn.execute(f"SELECT COUNT(*) FROM {ident}").fetchone()[0]
        return {
            "table": table_name,
            "columns": [{"name": c[0], "type": c[1]} for c in cols],
            "row_count": int(rc),
        }

    def list_tables(self) -> list[str]:
        with self._lock:
            return [r[0] for r in self.conn.execute("SHOW TABLES").fetchall()]

    def describe_table(self, table_name: str) -> dict:
        table_name = self._safe(table_name)
        ident = _quote_ident(table_name)
        with self._lock:
            cols = self.conn.execute(f"DESCRIBE {ident}").fetchall()
            rc = self.conn.execute(f"SELECT COUNT(*) FROM {ident}").fetchone()[0]
            cur = self.conn.execute(f"SELECT * FROM {ident} LIMIT 3")
            sample = cur.fetchall()
            scols = [d[0] for d in cur.description] if cur.description else []
        return {
            "table": table_name,
            "columns": [{"name": c[0], "type": c[1]} for c in cols],
            "row_count": int(rc),
            "sample_rows": [{k: _json_safe(v) for k, v in zip(scols, r)} for r in sample],
        }

    def query(self, sql: str, limit: int = 1000, read_only: bool = False) -> dict:
        if read_only:
            self._guard(sql)
        with self._lock:
            cur = self.conn.execute(sql)
            columns = [d[0] for d in cur.description] if cur.description else []
            if not columns:
                rows, truncated = [], False
            else:
                fetched = cur.fetchmany(limit + 1)  # +1 tells us if more exist
                truncated = len(fetched) > limit
                rows = [[_json_safe(c) for c in r] for r in fetched[:limit]]
        return {
            "columns": columns,
            "rows": rows,
            "truncated": truncated,
        }

    @staticmethod
    def _guard(sql: str) -> None:
        """Allow only one statement with an explicitly read-only SQL shape."""
        cleaned = _strip_comments(sql)
        stmts = _split_statements(cleaned)
        if not stmts:
            raise ValueError("Read-only mode: empty query")
        if len(stmts) > 1:
            raise ValueError("Read-only mode: multiple statements not allowed")
        statement = stmts[0].strip()
        if not _READ_ONLY_START.match(statement):
            word = statement.split()[0].upper() if statement else "EMPTY"
            raise ValueError(f"Read-only mode: {word} not allowed")
        # Quoted text and identifiers are data names, not executable SQL.
        # Mask them before scanning so SELECT 'DROP TABLE' remains valid.
        forbidden = _FORBIDDEN.search(_mask_quoted(statement))
        if forbidden:
            raise ValueError(
                f"Read-only mode: {forbidden.group(1).upper()} not allowed"
            )
