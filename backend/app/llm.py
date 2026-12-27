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
             temperature: float = 0.0, timeout: float | None = None) -> LLMResponse:
    """Send one model request and return normalized content and usage metrics."""
    model = model or DEFAULT_MODEL
    timeout = timeout if timeout is not None else DEFAULT_TIMEOUT
    t0 = time.time()
    resp = litellm.completion(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        temperature=temperature,
        timeout=timeout,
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
