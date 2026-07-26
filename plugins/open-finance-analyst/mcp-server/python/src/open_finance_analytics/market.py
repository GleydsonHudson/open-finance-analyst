from __future__ import annotations

import math
import re
from collections.abc import Iterable, Mapping
from datetime import date, datetime, timezone
from typing import Any, Protocol


class MarketDataProvider(Protocol):
    """Boundary implemented by external market-data adapters."""

    def fetch_history(
        self, symbol: str, start: str, end: str, interval: str
    ) -> object: ...


class YFinanceMarketDataProvider:
    """Optional yfinance adapter; importing this module never imports yfinance."""

    def fetch_history(self, symbol: str, start: str, end: str, interval: str) -> object:
        try:
            import yfinance  # type: ignore[import-not-found]
        except ImportError as error:
            raise RuntimeError("yfinance is not installed") from error

        return yfinance.Ticker(symbol).history(
            start=start,
            end=end,
            interval=interval,
            auto_adjust=False,
            actions=False,
        )


def _parse_boundary(value: str, name: str) -> datetime:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{name} must be an ISO date or timestamp")
    candidate = value.strip().replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(candidate)
    except ValueError:
        try:
            parsed = datetime.combine(date.fromisoformat(candidate), datetime.min.time())
        except ValueError as error:
            raise ValueError(f"{name} must be an ISO date or timestamp") from error
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _normalize_timestamp(value: object) -> str:
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, date):
        parsed = datetime.combine(value, datetime.min.time())
    elif isinstance(value, str):
        parsed = _parse_boundary(value, "timestamp")
    elif hasattr(value, "to_pydatetime"):
        parsed = value.to_pydatetime()
        if not isinstance(parsed, datetime):
            raise ValueError("provider timestamp is invalid")
    else:
        raise ValueError("provider timestamp is invalid")
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    normalized = parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    return normalized


def _provider_rows(payload: object) -> Iterable[tuple[object, object]]:
    if hasattr(payload, "iterrows"):
        for timestamp, row in payload.iterrows():
            value = None
            for field in ("Close", "close"):
                try:
                    value = row[field]
                    break
                except (KeyError, TypeError):
                    continue
            yield timestamp, value
        return

    if isinstance(payload, Mapping):
        for timestamp, value in payload.items():
            yield timestamp, value
        return

    if not isinstance(payload, Iterable) or isinstance(payload, (str, bytes)):
        raise ValueError("provider history is invalid")
    for row in payload:
        if not isinstance(row, Mapping):
            raise ValueError("provider history is invalid")
        timestamp = row.get("timestamp")
        value = row.get("close", row.get("Close"))
        yield timestamp, value


def _conventions(interval: str, missing_data_policy: str) -> dict[str, str]:
    return {
        "interval": interval,
        "missing_data_policy": missing_data_policy,
        "price_field": "close",
        "timezone": "UTC",
    }


def fetch_history(
    symbol: str,
    start: str,
    end: str,
    *,
    interval: str,
    missing_data_policy: str,
    provider: MarketDataProvider,
) -> dict[str, Any]:
    """Fetch close history through an injected provider and normalize it to UTC."""

    normalized_symbol = symbol.strip().upper() if isinstance(symbol, str) else ""
    if not normalized_symbol or len(normalized_symbol) > 32:
        raise ValueError("symbol is invalid")
    if not isinstance(interval, str) or not re.fullmatch(r"[1-9][0-9]*(m|h|d|wk|mo)", interval):
        raise ValueError("interval is invalid")
    if missing_data_policy not in {"reject", "drop"}:
        raise ValueError("missing_data_policy must be reject or drop")
    start_time = _parse_boundary(start, "start")
    end_time = _parse_boundary(end, "end")
    if end_time <= start_time:
        raise ValueError("end must be later than start")

    conventions = _conventions(interval, missing_data_policy)
    try:
        payload = provider.fetch_history(normalized_symbol, start, end, interval)
        rows = list(_provider_rows(payload))
    except Exception:
        return {
            "available": False,
            "symbol": normalized_symbol,
            "observations": [],
            "error": {
                "code": "MARKET_DATA_UNAVAILABLE",
                "message": "Market history is unavailable",
            },
            "conventions": conventions,
        }

    observations: list[dict[str, object]] = []
    seen: set[str] = set()
    for raw_timestamp, raw_value in rows:
        if raw_timestamp is None or raw_value is None:
            if missing_data_policy == "drop":
                continue
            raise ValueError("provider history contains missing data")
        timestamp = _normalize_timestamp(raw_timestamp)
        observation_time = _parse_boundary(timestamp, "timestamp")
        if observation_time < start_time or observation_time >= end_time:
            raise ValueError("provider history contains an observation outside the requested window")
        if isinstance(raw_value, bool):
            raise ValueError("provider history contains an invalid value")
        try:
            value = float(raw_value)
        except (TypeError, ValueError) as error:
            raise ValueError("provider history contains an invalid value") from error
        if not math.isfinite(value):
            if missing_data_policy == "drop":
                continue
            raise ValueError("provider history contains a non-finite value")
        if value <= 0:
            raise ValueError("provider history contains a non-positive value")
        if timestamp in seen:
            raise ValueError("provider history contains duplicate timestamps")
        seen.add(timestamp)
        observations.append({"timestamp": timestamp, "value": value})

    if not observations:
        raise ValueError("provider history is empty")
    observations.sort(key=lambda observation: str(observation["timestamp"]))
    return {
        "available": True,
        "symbol": normalized_symbol,
        "observations": observations,
        "conventions": conventions,
    }
