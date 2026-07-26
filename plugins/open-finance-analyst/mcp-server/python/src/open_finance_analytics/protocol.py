from __future__ import annotations

import json
import math
import time
from collections.abc import Callable, Mapping
from typing import Any

from .fixed_income import bond_cashflows, convexity, duration, price_from_yield, yield_from_price
from .market import YFinanceMarketDataProvider, fetch_history
from .portfolio import portfolio_exposures
from .risk import risk_metrics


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


def _exact_params(params: Mapping[str, Any], required: set[str], optional: set[str] | None = None) -> None:
    keys = set(params)
    allowed = required | (optional or set())
    if not required <= keys or not keys <= allowed:
        raise ValueError("analytics parameters are invalid")


def _market_history(params: Mapping[str, Any]) -> Any:
    required = {"symbol", "start", "end", "interval", "missing_data_policy"}
    _exact_params(params, required)
    return fetch_history(
        params["symbol"], params["start"], params["end"],
        interval=params["interval"], missing_data_policy=params["missing_data_policy"],
        provider=YFinanceMarketDataProvider(),
    )


def _portfolio_analysis(params: Mapping[str, Any]) -> Any:
    _exact_params(params, {"positions", "base_currency", "missing_data_policy"})
    return portfolio_exposures(
        params["positions"], base_currency=params["base_currency"],
        missing_data_policy=params["missing_data_policy"],
    )


def _risk_metrics(params: Mapping[str, Any]) -> Any:
    required = {"prices", "confidence", "frequency", "return_convention", "missing_data_policy"}
    _exact_params(params, required, {"benchmark", "benchmark_label"})
    return risk_metrics(
        params["prices"], benchmark=params.get("benchmark"), benchmark_label=params.get("benchmark_label"),
        confidence=params["confidence"], frequency=params["frequency"],
        return_convention=params["return_convention"], missing_data_policy=params["missing_data_policy"],
    )


def _bond_analysis(params: Mapping[str, Any]) -> Any:
    operation = params.get("operation")
    if operation == "cashflows":
        _exact_params(params, {"operation", "face_value", "coupon_rate", "years_to_maturity", "frequency", "day_count"})
        return bond_cashflows(
            params["face_value"], params["coupon_rate"], params["years_to_maturity"],
            params["frequency"], params["day_count"],
        )
    required = {"operation", "cashflows", "times", "frequency", "day_count", "compounding"}
    if operation == "yield":
        _exact_params(params, required | {"price"})
        value = yield_from_price(params["cashflows"], params["times"], params["price"], params["frequency"], params["day_count"], params["compounding"])
    elif operation in {"price", "duration", "convexity"}:
        _exact_params(params, required | {"annual_yield"})
        function = {"price": price_from_yield, "duration": duration, "convexity": convexity}[operation]
        value = function(params["cashflows"], params["times"], params["annual_yield"], params["frequency"], params["day_count"], params["compounding"])
    else:
        raise ValueError("bond operation is invalid")
    return {"value": value}


_METHODS: dict[str, Handler] = {
    "health": _health,
    "market_history": _market_history,
    "portfolio_analysis": _portfolio_analysis,
    "risk_metrics": _risk_metrics,
    "bond_analysis": _bond_analysis,
}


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

    try:
        result = handler(params)
    except (KeyError, TypeError, ValueError):
        return _error(safe_identifier, "INVALID_REQUEST", "Python analytics request is invalid")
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
