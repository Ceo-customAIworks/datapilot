#!/usr/bin/env python3
"""Embed a low-limit demo API key into backend/app/demo_key.py (obfuscated).

Usage:
    python3 scripts/embed_key.py "XAI_API_KEY=xai-your-key-here"

Prints the four constants to paste into backend/app/demo_key.py. The
plaintext key never touches git — only this blob does. Treat the embedded
key as public (runners can recover it): use a spend-capped key.
"""
from __future__ import annotations

import base64
import hashlib
import secrets
import sys

# Must stay in sync with backend/app/demo_key.py::_stream.
_PART_A = "datapilot-demo-part-a"
_PART_B = "part-b-do-not-extract"


def main() -> int:
    if len(sys.argv) != 2 or "=" not in sys.argv[1]:
        print(__doc__.strip().splitlines()[2].strip(), file=sys.stderr)
        return 2
    raw = sys.argv[1].encode()
    salt = secrets.token_hex(8)
    out = b""
    seed = f"{salt}:{_PART_A}:{_PART_B}".encode()
    while len(out) < len(raw):
        seed = hashlib.sha256(seed).digest()
        out += seed
    blob = base64.b64encode(bytes(b ^ out[i] for i, b in enumerate(raw))).decode()
    print(f'_SALT = "{salt}"')
    print(f'_PA = "{_PART_A}"')
    print(f'_PB = "{_PART_B}"')
    print(f'_BLOB = "{blob}"')
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
