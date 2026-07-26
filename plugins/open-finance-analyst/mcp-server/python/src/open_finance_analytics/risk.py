from __future__ import annotations

import math
from collections.abc import Iterable
from datetime import date, datetime, timezone
from typing import Any


def _is_missing(value: object) -> bool:
    if value is None:
        return True
    if isinstance(value, bool):
        return False
    try:
        return math.isnan(float(value))
    except (TypeError, ValueError):
        return False


def _price(value: object) -> float:
    if isinstance(value, bool):
        raise ValueError("price series contains an invalid value")
    try:
        number = float(value)
    except (TypeError, ValueError) as error:
        raise ValueError("price series contains an invalid value") from error
    if not math.isfinite(number):
        raise ValueError("price series contains a non-finite value")
    if number <= 0:
        raise ValueError("prices must be positive")
    return number


def _timestamp_label(value: object) -> str | None:
    parsed: datetime
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, date):
        parsed = datetime.combine(value, datetime.min.time())
    elif isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    elif hasattr(value, "to_pydatetime"):
        parsed = value.to_pydatetime()
        if not isinstance(parsed, datetime):
            return None
    else:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).isoformat()


def _materialize_series(values: Iterable[object]) -> tuple[list[object], list[str] | None]:
    materialized = list(values)
    raw_index = getattr(values, "index", None)
    if raw_index is None or callable(raw_index):
        return materialized, None
    labels = list(raw_index)
    if len(labels) != len(materialized):
        raise ValueError("series index length is invalid")
    normalized = [_timestamp_label(label) for label in labels]
    if all(label is None for label in normalized):
        return materialized, None
    if any(label is None for label in normalized):
        raise ValueError("series index must contain only timestamps")
    timestamp_labels = [label for label in normalized if label is not None]
    if len(set(timestamp_labels)) != len(timestamp_labels):
        raise ValueError("series timestamps must be unique")
    return materialized, timestamp_labels


def _aligned_prices(
    prices: Iterable[object],
    benchmark: Iterable[object] | None,
    missing_data_policy: str,
) -> tuple[list[float], list[float] | None]:
    price_values, price_labels = _materialize_series(prices)
    if benchmark is None:
        selected = []
        for value in price_values:
            if _is_missing(value):
                if missing_data_policy == "drop":
                    continue
                raise ValueError("price series contains missing data")
            selected.append(_price(value))
        if len(selected) < 3:
            raise ValueError("at least three prices are required")
        return selected, None

    benchmark_values, benchmark_labels = _materialize_series(benchmark)
    pairs: list[tuple[object, object]]
    if price_labels is None and benchmark_labels is None:
        if len(price_values) != len(benchmark_values):
            raise ValueError("benchmark and price series must have equal length")
        pairs = list(zip(price_values, benchmark_values))
    elif price_labels is not None and benchmark_labels is not None:
        price_by_timestamp = dict(zip(price_labels, price_values))
        benchmark_by_timestamp = dict(zip(benchmark_labels, benchmark_values))
        if missing_data_policy == "reject" and set(price_by_timestamp) != set(benchmark_by_timestamp):
            raise ValueError("benchmark and price timestamps must match")
        common = sorted(set(price_by_timestamp) & set(benchmark_by_timestamp))
        pairs = [(price_by_timestamp[label], benchmark_by_timestamp[label]) for label in common]
    else:
        raise ValueError("benchmark and price series must use the same index convention")

    clean_prices: list[float] = []
    clean_benchmark: list[float] = []
    for price_value, benchmark_value in pairs:
        if _is_missing(price_value) or _is_missing(benchmark_value):
            if missing_data_policy == "drop":
                continue
            raise ValueError("price or benchmark series contains missing data")
        clean_prices.append(_price(price_value))
        clean_benchmark.append(_price(benchmark_value))
    if len(clean_prices) < 3:
        raise ValueError("at least three aligned prices are required")
    return clean_prices, clean_benchmark


def _returns(prices: list[float], convention: str) -> list[float]:
    if convention == "simple":
        values = [current / previous - 1.0 for previous, current in zip(prices, prices[1:])]
    else:
        values = [math.log(current / previous) for previous, current in zip(prices, prices[1:])]
    if len(values) < 2 or not all(math.isfinite(value) for value in values):
        raise ValueError("at least two finite returns are required")
    return values


def _sample_variance(values: list[float]) -> float:
    if len(values) < 2:
        return 0.0
    mean = sum(values) / len(values)
    try:
        return sum((value - mean) ** 2 for value in values) / (len(values) - 1)
    except OverflowError:
        return math.inf


def _quantile(values: list[float], probability: float) -> float:
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    index = (len(ordered) - 1) * probability
    lower = math.floor(index)
    upper = math.ceil(index)
    if lower == upper:
        return ordered[lower]
    weight = index - lower
    return ordered[lower] * (1.0 - weight) + ordered[upper] * weight


def risk_metrics(
    prices: Iterable[object],
    *,
    benchmark: Iterable[object] | None = None,
    benchmark_label: str | None = None,
    confidence: float = 0.95,
    frequency: int = 252,
    return_convention: str = "simple",
    missing_data_policy: str = "reject",
) -> dict[str, Any]:
    """Calculate deterministic historical risk metrics from a price series."""

    if missing_data_policy not in {"reject", "drop"}:
        raise ValueError("missing_data_policy must be reject or drop")
    if isinstance(frequency, bool) or not isinstance(frequency, int) or frequency <= 0:
        raise ValueError("frequency must be a positive integer")
    if (
        isinstance(confidence, bool)
        or not isinstance(confidence, (int, float))
        or not math.isfinite(confidence)
        or not 0 < confidence < 1
    ):
        raise ValueError("confidence must be between zero and one")
    if return_convention not in {"simple", "log"}:
        raise ValueError("return_convention must be simple or log")
    if benchmark_label is not None and (not isinstance(benchmark_label, str) or not benchmark_label.strip()):
        raise ValueError("benchmark_label is invalid")

    clean_prices, clean_benchmark = _aligned_prices(prices, benchmark, missing_data_policy)
    returns = _returns(clean_prices, return_convention)
    mean_return = sum(returns) / len(returns)
    volatility = math.sqrt(_sample_variance(returns)) * math.sqrt(frequency)

    peak = clean_prices[0]
    max_drawdown = 0.0
    for price in clean_prices:
        peak = max(peak, price)
        max_drawdown = min(max_drawdown, price / peak - 1.0)

    losses = [-value for value in returns]
    historical_var = _quantile(losses, confidence)
    tail_losses = [loss for loss in losses if loss >= historical_var]
    historical_cvar = sum(tail_losses) / len(tail_losses)

    beta: float | None = None
    benchmark_name: str | None = None
    if clean_benchmark is not None:
        benchmark_returns = _returns(clean_benchmark, return_convention)
        benchmark_variance = _sample_variance(benchmark_returns)
        if benchmark_variance > 0 and len(returns) > 1:
            return_mean = sum(returns) / len(returns)
            benchmark_mean = sum(benchmark_returns) / len(benchmark_returns)
            covariance = sum(
                (value - return_mean) * (reference - benchmark_mean)
                for value, reference in zip(returns, benchmark_returns)
            ) / (len(returns) - 1)
            beta = covariance / benchmark_variance
        benchmark_name = benchmark_label.strip() if benchmark_label is not None else "provided"
    elif benchmark_label is not None:
        raise ValueError("benchmark_label requires benchmark values")

    try:
        if return_convention == "simple":
            annualized_return = (clean_prices[-1] / clean_prices[0]) ** (
                frequency / len(returns)
            ) - 1.0
        else:
            annualized_return = math.exp(mean_return * frequency) - 1.0
    except OverflowError as error:
        raise ValueError("risk metrics contain a non-finite result") from error

    numeric_results = [
        mean_return,
        annualized_return,
        volatility,
        max_drawdown,
        historical_var,
        historical_cvar,
    ]
    if beta is not None:
        numeric_results.append(beta)
    if not all(math.isfinite(value) for value in numeric_results):
        raise ValueError("risk metrics contain a non-finite result")

    return {
        "observations": len(clean_prices),
        "return_observations": len(returns),
        "mean_return": mean_return,
        "annualized_return": annualized_return,
        "volatility": volatility,
        "max_drawdown": max_drawdown,
        "historical_var": historical_var,
        "historical_cvar": historical_cvar,
        "beta": beta,
        "conventions": {
            "benchmark": benchmark_name,
            "confidence": float(confidence),
            "frequency": frequency,
            "missing_data_policy": missing_data_policy,
            "return_convention": return_convention,
        },
    }
