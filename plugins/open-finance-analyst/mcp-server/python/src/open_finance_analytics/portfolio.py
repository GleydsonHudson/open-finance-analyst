from __future__ import annotations

import math
from collections import defaultdict
from collections.abc import Iterable, Mapping
from typing import Any


def _positive_number(value: object, name: str) -> float:
    if isinstance(value, bool):
        raise ValueError(f"{name} is invalid")
    try:
        number = float(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"{name} is invalid") from error
    if not math.isfinite(number) or number <= 0:
        raise ValueError(f"{name} must be finite and positive")
    return number


def _label(position: Mapping[str, object], field: str) -> str:
    value = position.get(field, "unspecified")
    if value is None:
        return "unspecified"
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field} is invalid")
    return value.strip()


def portfolio_exposures(
    positions: Iterable[Mapping[str, object]],
    *,
    base_currency: str,
    missing_data_policy: str,
) -> dict[str, Any]:
    """Aggregate long-position market values into deterministic exposure weights."""

    if not isinstance(base_currency, str) or not base_currency.strip():
        raise ValueError("base_currency is invalid")
    normalized_base = base_currency.strip().upper()
    if missing_data_policy not in {"reject", "drop"}:
        raise ValueError("missing_data_policy must be reject or drop")

    valued_positions: list[dict[str, object]] = []
    categories: list[tuple[str, str, str, float]] = []
    seen_symbols: set[str] = set()
    for position in positions:
        if not isinstance(position, Mapping):
            raise ValueError("position is invalid")
        required = ("symbol", "quantity", "price", "currency")
        if any(position.get(field) is None for field in required):
            if missing_data_policy == "drop":
                continue
            raise ValueError("position contains missing data")
        symbol_value = position["symbol"]
        currency_value = position["currency"]
        if not isinstance(symbol_value, str) or not symbol_value.strip():
            raise ValueError("symbol is invalid")
        if not isinstance(currency_value, str) or not currency_value.strip():
            raise ValueError("currency is invalid")
        symbol = symbol_value.strip().upper()
        currency = currency_value.strip().upper()
        if symbol in seen_symbols:
            raise ValueError("position symbols must be unique")
        seen_symbols.add(symbol)

        quantity = _positive_number(position["quantity"], "quantity")
        price = _positive_number(position["price"], "price")
        if currency == normalized_base:
            fx_rate = 1.0
        elif position.get("fx_rate_to_base") is None:
            raise ValueError("foreign-currency position requires fx_rate_to_base")
        else:
            fx_rate = _positive_number(position["fx_rate_to_base"], "fx_rate_to_base")
        market_value = quantity * price * fx_rate
        if not math.isfinite(market_value):
            raise ValueError("market value is non-finite")

        asset_class = _label(position, "asset_class")
        sector = _label(position, "sector")
        valued_positions.append({"symbol": symbol, "market_value": market_value})
        categories.append((asset_class, currency, sector, market_value))

    if not valued_positions:
        raise ValueError("at least one valid position is required")
    total = sum(float(position["market_value"]) for position in valued_positions)
    if not math.isfinite(total) or total <= 0:
        raise ValueError("portfolio market value must be finite and positive")

    exposure_values: dict[str, defaultdict[str, float]] = {
        "asset_class": defaultdict(float),
        "currency": defaultdict(float),
        "sector": defaultdict(float),
    }
    for asset_class, currency, sector, market_value in categories:
        exposure_values["asset_class"][asset_class] += market_value
        exposure_values["currency"][currency] += market_value
        exposure_values["sector"][sector] += market_value

    normalized_positions = [
        {
            "symbol": position["symbol"],
            "market_value": position["market_value"],
            "weight": float(position["market_value"]) / total,
        }
        for position in valued_positions
    ]
    exposures = {
        dimension: {
            label: values[label] / total
            for label in sorted(values)
        }
        for dimension, values in exposure_values.items()
    }
    return {
        "total_market_value": total,
        "positions": normalized_positions,
        "exposures": exposures,
        "conventions": {
            "base_currency": normalized_base,
            "missing_data_policy": missing_data_policy,
            "weight_basis": "market_value",
        },
    }
