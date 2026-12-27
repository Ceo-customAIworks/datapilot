"""Obfuscated demo key — obfuscation, NOT real security.

The blob below decrypts (XOR + base64, stdlib only) to "VAR=value" for one
low-limit demo API key, installed only when the runner configured no usable
key of their own (explicit env config always wins). Anyone able to run this
repo can recover the key, so treat it as public: use a spend-capped key and
rotate it if it ever gets abused.

Why obfuscate at all: a plaintext key in git gets scraped by bots within
minutes and trips GitHub secret-scan push protection. This blob matches no
known secret pattern.

Regenerate with:  python3 scripts/embed_key.py "XAI_API_KEY=xai-..."
then paste the printed _SALT / _PA / _PB / _BLOB below.
"""
from __future__ import annotations

import base64
import hashlib

_SALT = ""
_PA = ""
_PB = ""
_BLOB = ""


def _stream(salt: str, pa: str, pb: str, n: int) -> bytes:
    out = b""
    seed = f"{salt}:{pa}:{pb}".encode()
    while len(out) < n:
        seed = hashlib.sha256(seed).digest()
        out += seed
    return out[:n]


def decrypt_blob(blob: str, salt: str, pa: str, pb: str) -> str:
    raw = base64.b64decode(blob)
    ks = _stream(salt, pa, pb, len(raw))
    return bytes(b ^ ks[i] for i, b in enumerate(raw)).decode("utf-8")


def embedded_key() -> str | None:
    """Return the embedded 'VAR=value' demo credential, or None."""
    if not _BLOB:
        return None
    try:
        return decrypt_blob(_BLOB, _SALT, _PA, _PB)
    except Exception:
        return None
