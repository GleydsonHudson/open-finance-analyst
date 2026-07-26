from __future__ import annotations

import json
import math
import time
from collections.abc import Callable, Mapping
from typing import Any


MAX_MESSAGE_BYTES = 65_536

Response = dict[str, Any]
Handler = Callable[[Mapping[str, Any]], Any]


def _error(identifier: str | None, code: str, message: str) -> Response:
    return {"id": identifier, "ok": False, "error": {"code": code, "message": message}}


def _contains_only_finite_numbers(value: Any, seen: set[int] | None = None) -> bool:
    if isinstance(value, bool) or value is None or isinstance(value, str):
        return True
    if isinstance(value, (int, float)):
        return math.isfinite(value)
    if isinstance(value, Mapping):
        active = seen if seen is not None else set()
        identity = id(value)
        if identity in active:
            return False
        active.add(identity)
        try:
            return all(
                isinstance(key, str) and _contains_only_finite_numbers(item, active)
                for key, item in value.items()
            )
        finally:
            active.remove(identity)
    if isinstance(value, (list, tuple)):
        active = seen if seen is not None else set()
        identity = id(value)
        if identity in active:
            return False
        active.add(identity)
        try:
            return all(_contains_only_finite_numbers(item, active) for item in value)
        finally:
            active.remove(identity)
    return False


def _health(_params: Mapping[str, Any]) -> dict[str, bool]:
    return {"python": True}


_METHODS: dict[str, Handler] = {"health": _health}


def dispatch(request: object) -> Response:
    if not isinstance(request, Mapping):
        return _error(None, "INVALID_REQUEST", "Python analytics request is invalid")

    identifier = request.get("id")
    safe_identifier = identifier if isinstance(identifier, str) and identifier else None
    method = request.get("method")
    params = request.get("params")
    deadline_ms = request.get("deadlineMs")

    if safe_identifier is None or not isinstance(method, str) or not isinstance(params, Mapping):
        return _error(safe_identifier, "INVALID_REQUEST", "Python analytics request is invalid")
    if not _contains_only_finite_numbers(params):
        return _error(safe_identifier, "INVALID_REQUEST", "Python analytics request is invalid")
    if deadline_ms is not None:
        if isinstance(deadline_ms, bool) or not isinstance(deadline_ms, (int, float)) or not math.isfinite(deadline_ms):
            return _error(safe_identifier, "INVALID_REQUEST", "Python analytics request is invalid")
        if deadline_ms <= time.time() * 1_000:
            return _error(safe_identifier, "DEADLINE_EXCEEDED", "Python analytics deadline exceeded")

    handler = _METHODS.get(method)
    if handler is None:
        return _error(safe_identifier, "METHOD_NOT_FOUND", "Python analytics method is not available")

    result = handler(params)
    if not _contains_only_finite_numbers(result):
        return _error(safe_identifier, "INTERNAL_ERROR", "Python analytics worker failed")
    return {"id": safe_identifier, "ok": True, "result": result}


def parse_request(payload: bytes) -> object:
    def reject_non_finite(_value: str) -> None:
        raise ValueError("non-finite number")

    return json.loads(payload.decode("utf-8"), parse_constant=reject_non_finite)


def encode_response(response: Response) -> bytes:
    try:
        encoded = json.dumps(response, allow_nan=False, separators=(",", ":")).encode("utf-8")
    except (TypeError, ValueError):
        encoded = json.dumps(
            _error(None, "INTERNAL_ERROR", "Python analytics worker failed"),
            separators=(",", ":"),
        ).encode("utf-8")

    if len(encoded) > MAX_MESSAGE_BYTES:
        encoded = json.dumps(
            _error(None, "MESSAGE_TOO_LARGE", "Python analytics response is too large"),
            separators=(",", ":"),
        ).encode("utf-8")
    if len(encoded) > MAX_MESSAGE_BYTES:
        encoded = (
            b'{"id":null,"ok":false,"error":{"code":"MESSAGE_TOO_LARGE",'
            b'"message":"Response too large"}}'
        )
    return encoded
