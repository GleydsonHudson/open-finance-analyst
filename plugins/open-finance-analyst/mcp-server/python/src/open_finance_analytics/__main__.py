from __future__ import annotations

import sys
from collections.abc import Iterator
from typing import BinaryIO

from .protocol import MAX_MESSAGE_BYTES, dispatch, encode_response, parse_request


def _input_lines(stream: BinaryIO) -> Iterator[bytes | None]:
    while chunk := stream.readline(MAX_MESSAGE_BYTES + 2):
        if chunk.endswith(b"\n"):
            payload = chunk[:-1]
            if payload.endswith(b"\r"):
                payload = payload[:-1]
            yield payload if len(payload) <= MAX_MESSAGE_BYTES else None
            continue

        if len(chunk) <= MAX_MESSAGE_BYTES:
            yield chunk
            continue

        while chunk and not chunk.endswith(b"\n"):
            chunk = stream.readline(MAX_MESSAGE_BYTES + 2)
        yield None


def main() -> int:
    for payload in _input_lines(sys.stdin.buffer):
        if payload is None:
            response = {
                "id": None,
                "ok": False,
                "error": {
                    "code": "MESSAGE_TOO_LARGE",
                    "message": "Python analytics request is too large",
                },
            }
            print("Rejected oversized worker request", file=sys.stderr)
        else:
            try:
                response = dispatch(parse_request(payload))
            except (UnicodeDecodeError, ValueError, TypeError):
                response = {
                    "id": None,
                    "ok": False,
                    "error": {
                        "code": "INVALID_REQUEST",
                        "message": "Python analytics request is invalid",
                    },
                }
                print("Rejected invalid worker request", file=sys.stderr)

        sys.stdout.buffer.write(encode_response(response) + b"\n")
        sys.stdout.buffer.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
