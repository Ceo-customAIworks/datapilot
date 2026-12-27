from __future__ import annotations

import os
import time
from dataclasses import dataclass

import litellm
from dotenv import load_dotenv

load_dotenv()

DEFAULT_MODEL = os.getenv("DATAPILOT_MODEL", "gpt-4o-mini")
DEFAULT_TIMEOUT = float(os.getenv("LLM_TIMEOUT", "30"))


@dataclass
class LLMResponse:
    content: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    latency_ms: int


def complete(system: str, user: str, model: str | None = None,
             temperature: float = 0.0, timeout: float | None = None,
             api_key: str | None = None) -> LLMResponse:
    """Send one model request and return normalized content and usage metrics.

    api_key is a per-request browser-supplied key (BYOK): it is used for this
    call only, never stored, and never logged. When None, LiteLLM falls back
    to the server's environment as before.
    """
    model = model or DEFAULT_MODEL
    timeout = timeout if timeout is not None else DEFAULT_TIMEOUT
    t0 = time.time()
    extra: dict = {"api_key": api_key} if api_key else {}
    resp = litellm.completion(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        temperature=temperature,
        timeout=timeout,
        **extra,
    )
    latency_ms = int((time.time() - t0) * 1000)
    content = resp.choices[0].message.content or ""
    usage = getattr(resp, "usage", None)
    return LLMResponse(
        content=content,
        model=model,
        prompt_tokens=int(getattr(usage, "prompt_tokens", 0) or 0),
        completion_tokens=int(getattr(usage, "completion_tokens", 0) or 0),
        latency_ms=latency_ms,
    )
