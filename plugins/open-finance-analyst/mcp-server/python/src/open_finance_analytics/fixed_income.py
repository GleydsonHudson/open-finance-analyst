from __future__ import annotations

import math
from collections.abc import Iterable
from typing import Any


DAY_COUNTS = {"ACT/360", "ACT/365", "30/360"}
COMPOUNDING = {"continuous", "periodic", "simple"}
MAX_BOND_PERIODS = 100_000


def _validate_conventions(frequency: int, day_count: str, compounding: str) -> None:
    if isinstance(frequency, bool) or not isinstance(frequency, int) or frequency <= 0:
        raise ValueError("frequency must be a positive integer")
    if day_count not in DAY_COUNTS:
        raise ValueError("day_count is unsupported")
    if compounding not in COMPOUNDING:
        raise ValueError("compounding is unsupported")


def _validated_cashflows(
    cashflows: Iterable[object], times: Iterable[object]
) -> tuple[list[float], list[float]]:
    try:
        cashflow_values = list(cashflows)
        time_values = list(times)
    except TypeError as error:
        raise ValueError("cashflows and times must be iterable") from error
    if not cashflow_values or len(cashflow_values) != len(time_values):
        raise ValueError("cashflows and times must be non-empty and equal length")

    normalized_cashflows: list[float] = []
    normalized_times: list[float] = []
    previous_time = 0.0
    for raw_cashflow, raw_time in zip(cashflow_values, time_values):
        if isinstance(raw_cashflow, bool) or isinstance(raw_time, bool):
            raise ValueError("cashflows and times must contain finite numbers")
        try:
            cashflow = float(raw_cashflow)
            time = float(raw_time)
        except (TypeError, ValueError) as error:
            raise ValueError("cashflows and times must contain finite numbers") from error
        if not math.isfinite(cashflow) or not math.isfinite(time):
            raise ValueError("cashflows and times must contain finite numbers")
        if cashflow < 0:
            raise ValueError("cashflows must be non-negative")
        if time <= previous_time:
            raise ValueError("cashflow times must be positive and strictly increasing")
        normalized_cashflows.append(cashflow)
        normalized_times.append(time)
        previous_time = time
    if not any(cashflow > 0 for cashflow in normalized_cashflows):
        raise ValueError("at least one positive cashflow is required")
    return normalized_cashflows, normalized_times


def _validate_yield(annual_yield: object, frequency: int, compounding: str, times: list[float]) -> float:
    if isinstance(annual_yield, bool):
        raise ValueError("annual_yield must be finite")
    try:
        normalized = float(annual_yield)
    except (TypeError, ValueError) as error:
        raise ValueError("annual_yield must be finite") from error
    if not math.isfinite(normalized):
        raise ValueError("annual_yield must be finite")
    if compounding == "periodic" and normalized <= -frequency:
        raise ValueError("annual_yield is outside the periodic compounding domain")
    if compounding == "simple" and any(1.0 + normalized * time <= 0 for time in times):
        raise ValueError("annual_yield is outside the simple compounding domain")
    return normalized


def _discount_factor(annual_yield: float, time: float, frequency: int, compounding: str) -> float:
    if compounding == "periodic":
        return (1.0 + annual_yield / frequency) ** (-frequency * time)
    if compounding == "continuous":
        return math.exp(-annual_yield * time)
    return 1.0 / (1.0 + annual_yield * time)


def _solver_price(
    cashflows: list[float],
    times: list[float],
    annual_yield: float,
    frequency: int,
    compounding: str,
) -> float:
    """Return a non-negative price, treating domain-edge overflow as positive infinity."""

    total = 0.0
    for cashflow, time in zip(cashflows, times):
        try:
            term = cashflow * _discount_factor(annual_yield, time, frequency, compounding)
        except (OverflowError, ZeroDivisionError):
            return math.inf
        if math.isinf(term):
            return math.inf
        total += term
        if math.isinf(total):
            return math.inf
    return total


def _price_residual_tolerance(target: float) -> float:
    tolerance = max(abs(target) * 1e-12, math.ulp(target) * 8.0)
    if not math.isfinite(tolerance) or tolerance <= 0:
        raise ValueError("price scale cannot produce a finite solver tolerance")
    return tolerance


def price_from_yield(
    cashflows: Iterable[object],
    times: Iterable[object],
    annual_yield: float,
    frequency: int,
    day_count: str = "ACT/365",
    compounding: str = "periodic",
) -> float:
    """Present value for positive deterministic cashflows at year-fraction times."""

    _validate_conventions(frequency, day_count, compounding)
    normalized_cashflows, normalized_times = _validated_cashflows(cashflows, times)
    normalized_yield = _validate_yield(annual_yield, frequency, compounding, normalized_times)
    try:
        price = sum(
            cashflow * _discount_factor(normalized_yield, time, frequency, compounding)
            for cashflow, time in zip(normalized_cashflows, normalized_times)
        )
    except (OverflowError, ZeroDivisionError) as error:
        raise ValueError("annual_yield cannot produce a finite price") from error
    if not math.isfinite(price) or price <= 0:
        raise ValueError("annual_yield cannot produce a finite positive price")
    return price


def yield_from_price(
    cashflows: Iterable[object],
    times: Iterable[object],
    price: float,
    frequency: int,
    day_count: str = "ACT/365",
    compounding: str = "periodic",
) -> float:
    """Solve the unique yield of positive cashflows using bounded bisection."""

    _validate_conventions(frequency, day_count, compounding)
    normalized_cashflows, normalized_times = _validated_cashflows(cashflows, times)
    if isinstance(price, bool):
        raise ValueError("price must be finite and positive")
    try:
        target = float(price)
    except (TypeError, ValueError) as error:
        raise ValueError("price must be finite and positive") from error
    if not math.isfinite(target) or target <= 0:
        raise ValueError("price must be finite and positive")

    zero_price = _solver_price(
        normalized_cashflows, normalized_times, 0.0, frequency, compounding
    )
    residual_tolerance = _price_residual_tolerance(target)
    if abs(zero_price - target) <= residual_tolerance:
        return 0.0

    if zero_price > target:
        lower = 0.0
        upper = 0.1
        while _solver_price(
            normalized_cashflows, normalized_times, upper, frequency, compounding
        ) > target:
            upper *= 2.0
            if not math.isfinite(upper) or upper > 1e6:
                raise ValueError("price has no yield in the supported domain")
    else:
        upper = 0.0
        if compounding == "periodic":
            domain_lower = -float(frequency)
            lower = max(-0.1, domain_lower / 2.0)
            while _solver_price(
                normalized_cashflows, normalized_times, lower, frequency, compounding
            ) < target:
                next_lower = (lower + domain_lower) / 2.0
                if next_lower == lower:
                    raise ValueError("price has no yield in the supported domain")
                lower = next_lower
        elif compounding == "simple":
            domain_lower = -1.0 / max(normalized_times)
            lower = domain_lower / 2.0
            while _solver_price(
                normalized_cashflows, normalized_times, lower, frequency, compounding
            ) < target:
                next_lower = (lower + domain_lower) / 2.0
                if next_lower == lower:
                    raise ValueError("price has no yield in the supported domain")
                lower = next_lower
        else:
            lower = -0.1
            while _solver_price(
                normalized_cashflows, normalized_times, lower, frequency, compounding
            ) < target:
                lower *= 2.0
                if not math.isfinite(lower) or lower < -1e6:
                    raise ValueError("price has no yield in the supported domain")

    midpoint = 0.0
    midpoint_price = zero_price
    for _ in range(256):
        midpoint = lower + (upper - lower) / 2.0
        if midpoint == lower or midpoint == upper:
            break
        midpoint_price = _solver_price(
            normalized_cashflows, normalized_times, midpoint, frequency, compounding
        )
        if math.isfinite(midpoint_price) and abs(midpoint_price - target) <= residual_tolerance:
            return midpoint
        if midpoint_price > target:
            lower = midpoint
        else:
            upper = midpoint

    candidates = []
    for candidate in (lower, midpoint, upper):
        candidate_price = _solver_price(
            normalized_cashflows, normalized_times, candidate, frequency, compounding
        )
        if math.isfinite(candidate_price):
            candidates.append((abs(candidate_price - target), candidate))
    if not candidates:
        raise ValueError("yield solver did not converge to a finite result")
    residual, result = min(candidates)
    if not math.isfinite(result) or residual > residual_tolerance:
        raise ValueError("yield solver did not converge to the requested price")
    return result


def bond_cashflows(
    face_value: float,
    coupon_rate: float | None = None,
    years_to_maturity: float | None = None,
    frequency: int = 1,
    day_count: str = "ACT/365",
    *,
    annual_coupon_rate: float | None = None,
) -> dict[str, Any]:
    """Create level-coupon cashflows; stubs require a date schedule and are rejected."""

    _validate_conventions(frequency, day_count, "periodic")
    if coupon_rate is not None and annual_coupon_rate is not None:
        raise ValueError("provide only one coupon rate")
    selected_coupon = annual_coupon_rate if annual_coupon_rate is not None else coupon_rate
    if selected_coupon is None or years_to_maturity is None:
        raise ValueError("coupon rate and years_to_maturity are required")
    face = _positive_finite(face_value, "face_value")
    coupon = _non_negative_finite(selected_coupon, "coupon_rate")
    maturity = _positive_finite(years_to_maturity, "years_to_maturity")
    raw_periods = maturity * frequency
    if not math.isfinite(raw_periods) or raw_periods > MAX_BOND_PERIODS:
        raise ValueError("derived bond period count is invalid or unsafe")
    periods = round(raw_periods)
    if periods < 1 or not math.isclose(raw_periods, periods, rel_tol=0.0, abs_tol=1e-10):
        raise ValueError("years_to_maturity requires an explicit stub schedule")
    periodic_coupon = face * coupon / frequency
    if not math.isfinite(periodic_coupon):
        raise ValueError("derived coupon amount is non-finite")
    final_cashflow = periodic_coupon + face
    if not math.isfinite(final_cashflow):
        raise ValueError("derived final cashflow is non-finite")
    cashflows = [periodic_coupon for _ in range(periods)]
    cashflows[-1] = final_cashflow
    times = [period / frequency for period in range(1, periods + 1)]
    return {
        "cashflows": cashflows,
        "times": times,
        "conventions": {
            "compounding": "periodic",
            "day_count": day_count,
            "frequency": frequency,
        },
    }


def _positive_finite(value: object, name: str) -> float:
    number = _non_negative_finite(value, name)
    if number <= 0:
        raise ValueError(f"{name} must be positive")
    return number


def _non_negative_finite(value: object, name: str) -> float:
    if isinstance(value, bool):
        raise ValueError(f"{name} must be finite and non-negative")
    try:
        number = float(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"{name} must be finite and non-negative") from error
    if not math.isfinite(number) or number < 0:
        raise ValueError(f"{name} must be finite and non-negative")
    return number


def duration(
    cashflows: Iterable[object],
    times: Iterable[object],
    annual_yield: float,
    frequency: int,
    day_count: str = "ACT/365",
    compounding: str = "periodic",
) -> float:
    """Return Macaulay duration in years for the stated conventions."""

    _validate_conventions(frequency, day_count, compounding)
    normalized_cashflows, normalized_times = _validated_cashflows(cashflows, times)
    normalized_yield = _validate_yield(annual_yield, frequency, compounding, normalized_times)
    discounted = [
        cashflow * _discount_factor(normalized_yield, time, frequency, compounding)
        for cashflow, time in zip(normalized_cashflows, normalized_times)
    ]
    price = sum(discounted)
    if not math.isfinite(price) or price <= 0:
        raise ValueError("annual_yield cannot produce a finite positive price")
    result = sum(time * value for time, value in zip(normalized_times, discounted)) / price
    if not math.isfinite(result):
        raise ValueError("duration is non-finite")
    return result


def convexity(
    cashflows: Iterable[object],
    times: Iterable[object],
    annual_yield: float,
    frequency: int,
    day_count: str = "ACT/365",
    compounding: str = "periodic",
) -> float:
    """Return price convexity for the stated annual-yield convention."""

    _validate_conventions(frequency, day_count, compounding)
    normalized_cashflows, normalized_times = _validated_cashflows(cashflows, times)
    normalized_yield = _validate_yield(annual_yield, frequency, compounding, normalized_times)
    discounted = [
        cashflow * _discount_factor(normalized_yield, time, frequency, compounding)
        for cashflow, time in zip(normalized_cashflows, normalized_times)
    ]
    price = sum(discounted)
    if not math.isfinite(price) or price <= 0:
        raise ValueError("annual_yield cannot produce a finite positive price")
    if compounding == "periodic":
        base = 1.0 + normalized_yield / frequency
        numerator = sum(
            value * time * (time + 1.0 / frequency) / (base**2)
            for value, time in zip(discounted, normalized_times)
        )
    elif compounding == "continuous":
        numerator = sum(
            value * time**2 for value, time in zip(discounted, normalized_times)
        )
    else:
        numerator = sum(
            2.0 * cashflow * time**2 / (1.0 + normalized_yield * time) ** 3
            for cashflow, time in zip(normalized_cashflows, normalized_times)
        )
    result = numerator / price
    if not math.isfinite(result):
        raise ValueError("convexity is non-finite")
    return result
