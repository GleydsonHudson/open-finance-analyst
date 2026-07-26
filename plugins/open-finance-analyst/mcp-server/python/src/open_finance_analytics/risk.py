from __future__ import annotations

import math
from collections.abc import Iterable
from typing import Any


def _clean_prices(values: Iterable[object], missing_data_policy: str) -> list[float]:
    cleaned: list[float] = []
    for value in values:
        if value is None:
            if missing_data_policy == "drop":
                continue
            raise ValueError("price series contains missing data")
        if isinstance(value, bool):
            raise ValueError("price series contains an invalid value")
        try:
            number = float(value)
        except (TypeError, ValueError) as error:
            raise ValueError("price series contains an invalid value") from error
        if not math.isfinite(number):
            if missing_data_policy == "drop" and math.isnan(number):
                continue
            raise ValueError("price series contains a non-finite value")
        if number <= 0:
            raise ValueError("prices must be positive")
        cleaned.append(number)
    if len(cleaned) < 2:
        raise ValueError("at least two prices are required")
    return cleaned


def _returns(prices: list[float], convention: str) -> list[float]:
    if convention == "simple":
        return [current / previous - 1.0 for previous, current in zip(prices, prices[1:])]
    return [math.log(current / previous) for previous, current in zip(prices, prices[1:])]


def _sample_variance(values: list[float]) -> float:
    if len(values) < 2:
        return 0.0
    mean = sum(values) / len(values)
    return sum((value - mean) ** 2 for value in values) / (len(values) - 1)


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

    clean_prices = _clean_prices(prices, missing_data_policy)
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
    if benchmark is not None:
        clean_benchmark = _clean_prices(benchmark, missing_data_policy)
        if len(clean_benchmark) != len(clean_prices):
            raise ValueError("benchmark and price series must have equal length")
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

    if return_convention == "simple":
        annualized_return = (clean_prices[-1] / clean_prices[0]) ** (
            frequency / len(returns)
        ) - 1.0
    else:
        annualized_return = math.exp(mean_return * frequency) - 1.0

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
