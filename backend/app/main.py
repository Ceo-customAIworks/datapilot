from __future__ import annotations

import logging
import os
import re
import uuid
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .db import Database

load_dotenv()

# Embedded demo key (if any) must land before the agent import, because
# llm.DEFAULT_MODEL is read from the env at import time. Env config wins.
from .demo import answer_offline, has_llm_key, install_embedded_key  # noqa: E402

install_embedded_key()

from .agent import ask_with_agent  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
log = logging.getLogger("datapilot")

DATA_DIR = Path(os.getenv("DATA_DIR", "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

db = Database(str(DATA_DIR / "datapilot.duckdb"))

CORS_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]

app = FastAPI(title="DataPilot", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


class QueryRequest(BaseModel):
    sql: str
    limit: int = 1000
    # Default-deny lives here, not in the prompt: model output is untrusted
    # input, so writes stay off unless a human explicitly opts in per call.
    read_only: bool = True  # writes require an explicit opt-in


class AskRequest(BaseModel):
    question: str
    model: str | None = None
    # Optional browser-supplied key (BYOK): used for this question only,
    # never stored on the server, never logged. When absent, the server's
    # own env key is used; when neither exists, the tour runs on the
    # offline demo and freeform questions get a 502 that says how to add one.
    api_key: str | None = None


def _table_name_from_filename(filename: str) -> str:
    stem = Path(filename).stem
    name = re.sub(r"[^a-zA-Z0-9_]", "_", stem).lower()
    name = re.sub(r"_+", "_", name).strip("_")
    if not name or not re.match(r"^[a-zA-Z_]", name):
        name = f"t_{name or 'table'}"
    return name


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/version")
def version() -> dict:
    return {"name": "DataPilot", "version": app.version}


@app.get("/tables")
def list_tables() -> dict:
    return {"tables": db.list_tables()}


@app.get("/tables/{name}")
def describe_table(name: str) -> dict:
    try:
        return db.describe_table(name)
    except Exception as e:
        raise HTTPException(400, str(e))


def _max_upload_bytes() -> int:
    """Return the configured upload ceiling in bytes, with an explicit limit."""
    return int(os.getenv("MAX_UPLOAD_MB", "50")) * 1024 * 1024


@app.post("/upload")
async def upload(file: UploadFile = File(...)) -> dict:
    cap = _max_upload_bytes()
    data = await file.read(cap + 1)
    if len(data) > cap:
        raise HTTPException(413, f"File too large — max {cap // (1024 * 1024)} MB")
    table_name = _table_name_from_filename(file.filename or "upload.csv")
    csv_path = DATA_DIR / f"{uuid.uuid4()}.csv"
    csv_path.write_bytes(data)
    try:
        info = db.load_csv(table_name, str(csv_path))
    except Exception as e:
        csv_path.unlink(missing_ok=True)
        raise HTTPException(400, str(e))
    csv_path.unlink(missing_ok=True)
    log.info("Loaded table %s (%d rows)", info["table"], info["row_count"])
    return info


@app.post("/query")
def query(req: QueryRequest) -> dict:
    try:
        return db.query(req.sql, limit=req.limit, read_only=req.read_only)
    except Exception as e:
        raise HTTPException(400, str(e))


@app.get("/status")
def status() -> dict:
    """What the UI needs to label demo mode vs live model (no secrets)."""
    from .llm import DEFAULT_MODEL

    live = has_llm_key()
    return {
        "status": "ok",
        "model": DEFAULT_MODEL,
        "llm_configured": live,
        "demo_mode": not live,
    }


@app.post("/ask")
def ask(req: AskRequest) -> dict:
    if not db.list_tables():
        raise HTTPException(400, "No tables loaded. Upload a CSV first.")
    # A browser-supplied key wins for this question only: it is passed
    # through to the model call, never stored, never logged.
    user_key = (req.api_key or "").strip()
    # Keyless runners (recruiters, Codespaces) still get the tour's known
    # questions: canned generation, clearly labeled, executed live.
    if not req.model and not user_key and not has_llm_key():
        offline = answer_offline(req.question, db)
        if offline is not None:
            log.info("Offline demo answer (no LLM key configured)")
            return offline
        raise HTTPException(
            502,
            "No LLM key configured — the guided tour questions work without "
            "one, but freeform questions need a model key: paste one into "
            "the UI's 'Model key (optional)' box, or set it in backend/.env "
            "(see backend/.env.example).",
        )
    try:
        return ask_with_agent(
            req.question, db, model=req.model, api_key=user_key or None
        )
    except Exception:
        log.exception("Agent failed")
        raise HTTPException(
            502, "Agent failed — see server logs (is the LLM key set and reachable?)"
        )
