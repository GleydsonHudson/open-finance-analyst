import math

import pytest

from open_finance_analytics.risk import risk_metrics


def test_max_drawdown_known_answer_and_conventions():
    result = risk_metrics([100.0, 120.0, 90.0, 110.0])

    assert result["max_drawdown"] == pytest.approx(-0.25)
    assert result["observations"] == 4
    assert result["return_observations"] == 3
    assert result["conventions"] == {
        "benchmark": None,
        "confidence": 0.95,
        "frequency": 252,
        "missing_data_policy": "reject",
        "return_convention": "simple",
    }


def test_risk_metrics_known_simple_returns_and_benchmark_beta():
    result = risk_metrics(
        [100.0, 110.0, 99.0],
        benchmark=[200.0, 220.0, 198.0],
        benchmark_label="INDEX",
        confidence=0.5,
        frequency=1,
        return_convention="simple",
        missing_data_policy="reject",
    )

    assert result["mean_return"] == pytest.approx(0.0)
    assert result["volatility"] == pytest.approx(math.sqrt(0.02))
    assert result["historical_var"] == pytest.approx(0.0)
    assert result["historical_cvar"] == pytest.approx(0.1)
    assert result["beta"] == pytest.approx(1.0)
    assert result["conventions"]["benchmark"] == "INDEX"


@pytest.mark.parametrize(
    "prices",
    [
        [100.0],
        [100.0, 101.0],
        [100.0, float("nan")],
        [100.0, float("inf")],
        [100.0, 0.0],
    ],
)
def test_risk_metrics_rejects_insufficient_non_finite_or_non_positive_prices(prices):
    with pytest.raises(ValueError):
        risk_metrics(prices)


def test_risk_metrics_drop_policy_is_explicit_and_deterministic():
    result = risk_metrics([100.0, None, 110.0, 121.0], missing_data_policy="drop")

    assert result["observations"] == 3
    assert result["mean_return"] == pytest.approx(0.1)
    assert result["conventions"]["missing_data_policy"] == "drop"


def test_risk_metrics_drops_positional_price_and_benchmark_pairs_together():
    result = risk_metrics(
        [100.0, None, 999.0, 120.0, 108.0],
        benchmark=[200.0, 999.0, None, 220.0, 198.0],
        benchmark_label="INDEX",
        frequency=1,
        missing_data_policy="drop",
    )

    assert result["observations"] == 3
    assert result["return_observations"] == 2
    assert result["beta"] == pytest.approx(1.5)


class LabeledSeries:
    def __init__(self, values, index):
        self.values = values
        self.index = index

    def __iter__(self):
        return iter(self.values)


def test_risk_metrics_aligns_labeled_series_by_timestamp_before_dropping():
    prices = LabeledSeries(
        [100.0, None, 120.0, 108.0],
        ["2024-01-01", "2024-01-02", "2024-01-04", "2024-01-05"],
    )
    benchmark = LabeledSeries(
        [198.0, 200.0, None, 220.0],
        ["2024-01-05", "2024-01-01", "2024-01-03", "2024-01-04"],
    )

    result = risk_metrics(
        prices,
        benchmark=benchmark,
        benchmark_label="INDEX",
        frequency=1,
        missing_data_policy="drop",
    )

    assert result["observations"] == 3
    assert result["beta"] == pytest.approx(1.5)


@pytest.mark.parametrize(
    ("prices", "frequency"),
    [
        ([1e-308, 1e308, 1e-308], 252),
        ([1e-200, 1e100, 1e-200], 252),
        ([1.0, 2.0, 4.0], 100_000),
    ],
)
def test_risk_metrics_rejects_non_finite_derived_metrics(prices, frequency):
    with pytest.raises(ValueError):
        risk_metrics(prices, frequency=frequency)
