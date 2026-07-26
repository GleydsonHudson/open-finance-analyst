from datetime import datetime, timezone
import sys
from types import SimpleNamespace

import pytest

from open_finance_analytics.market import YFinanceMarketDataProvider, fetch_history


class StubProvider:
    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error

    def fetch_history(self, symbol, start, end, interval):
        if self.error is not None:
            raise self.error
        return self.result


def test_yfinance_is_used_only_through_the_provider_boundary(monkeypatch):
    calls = []

    class FakeTicker:
        def __init__(self, symbol):
            calls.append(("ticker", symbol))

        def history(self, **options):
            calls.append(("history", options))
            return [{"timestamp": "2024-01-02T00:00:00Z", "close": 100.0}]

    monkeypatch.setitem(sys.modules, "yfinance", SimpleNamespace(Ticker=FakeTicker))

    result = fetch_history(
        "ABC",
        "2024-01-01",
        "2024-01-03",
        interval="1d",
        missing_data_policy="reject",
        provider=YFinanceMarketDataProvider(),
    )

    assert result["available"] is True
    assert calls == [
        ("ticker", "ABC"),
        (
            "history",
            {
                "start": "2024-01-01",
                "end": "2024-01-03",
                "interval": "1d",
                "auto_adjust": False,
                "actions": False,
            },
        ),
    ]


def test_fetch_history_normalizes_timestamps_and_reports_conventions():
    provider = StubProvider(
        [
            {"timestamp": datetime(2024, 1, 3, 10, tzinfo=timezone.utc), "close": 101.5},
            {"timestamp": "2024-01-02T11:00:00+01:00", "close": 100.0},
        ]
    )

    result = fetch_history(
        " abc ",
        "2024-01-01",
        "2024-01-04",
        interval="1d",
        missing_data_policy="reject",
        provider=provider,
    )

    assert result == {
        "available": True,
        "symbol": "ABC",
        "observations": [
            {"timestamp": "2024-01-02T10:00:00Z", "value": 100.0},
            {"timestamp": "2024-01-03T10:00:00Z", "value": 101.5},
        ],
        "conventions": {
            "interval": "1d",
            "missing_data_policy": "reject",
            "price_field": "close",
            "timezone": "UTC",
        },
    }


def test_fetch_history_returns_structured_unavailability_without_fallback_data():
    result = fetch_history(
        "ABC",
        "2024-01-01",
        "2024-01-04",
        interval="1d",
        missing_data_policy="reject",
        provider=StubProvider(error=RuntimeError("secret provider detail")),
    )

    assert result == {
        "available": False,
        "symbol": "ABC",
        "observations": [],
        "error": {
            "code": "MARKET_DATA_UNAVAILABLE",
            "message": "Market history is unavailable",
        },
        "conventions": {
            "interval": "1d",
            "missing_data_policy": "reject",
            "price_field": "close",
            "timezone": "UTC",
        },
    }


def test_fetch_history_redacts_failure_raised_while_materializing_lazy_rows():
    def lazy_rows():
        yield {"timestamp": "2024-01-02T00:00:00Z", "close": 100.0}
        raise RuntimeError("secret lazy-provider detail")

    result = fetch_history(
        "ABC",
        "2024-01-01",
        "2024-01-04",
        interval="1d",
        missing_data_policy="reject",
        provider=StubProvider(lazy_rows()),
    )

    assert result["available"] is False
    assert result["observations"] == []
    assert result["error"] == {
        "code": "MARKET_DATA_UNAVAILABLE",
        "message": "Market history is unavailable",
    }
    assert "secret" not in repr(result)


@pytest.mark.parametrize(
    "timestamp",
    ["2023-12-31T23:59:59Z", "2024-01-04T00:00:00Z"],
)
def test_fetch_history_rejects_observations_outside_start_inclusive_end_exclusive_window(
    timestamp,
):
    with pytest.raises(ValueError):
        fetch_history(
            "ABC",
            "2024-01-01",
            "2024-01-04",
            interval="1d",
            missing_data_policy="reject",
            provider=StubProvider([{"timestamp": timestamp, "close": 100.0}]),
        )


@pytest.mark.parametrize(
    "rows",
    [
        [],
        [{"timestamp": "2024-01-02T00:00:00Z", "close": float("nan")}],
        [{"timestamp": "not-a-date", "close": 100.0}],
    ],
)
def test_fetch_history_rejects_empty_non_finite_or_invalid_provider_series(rows):
    with pytest.raises(ValueError):
        fetch_history(
            "ABC",
            "2024-01-01",
            "2024-01-04",
            interval="1d",
            missing_data_policy="reject",
            provider=StubProvider(rows),
        )
