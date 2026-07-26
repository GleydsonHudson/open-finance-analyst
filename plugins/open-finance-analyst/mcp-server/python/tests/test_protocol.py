import json
import os
from pathlib import Path
import subprocess
import sys

import pytest

from open_finance_analytics.protocol import MAX_MESSAGE_BYTES, dispatch


PYTHON_ROOT = Path(__file__).resolve().parents[1]


def test_health_response():
    assert dispatch({"id": "1", "method": "health", "params": {}}) == {
        "id": "1",
        "ok": True,
        "result": {"python": True},
    }


def test_protocol_dispatches_deterministic_analytics_methods():
    portfolio = dispatch({
        "id": "portfolio",
        "method": "portfolio_analysis",
        "params": {
            "positions": [{"symbol": "ABC", "quantity": 2, "price": 50, "currency": "USD"}],
            "base_currency": "USD",
            "missing_data_policy": "reject",
        },
    })
    risk = dispatch({
        "id": "risk",
        "method": "risk_metrics",
        "params": {
            "prices": [100, 120, 90, 110],
            "confidence": 0.95,
            "frequency": 252,
            "return_convention": "simple",
            "missing_data_policy": "reject",
        },
    })
    bond = dispatch({
        "id": "bond",
        "method": "bond_analysis",
        "params": {
            "operation": "price",
            "cashflows": [100],
            "times": [1],
            "annual_yield": 0.05,
            "frequency": 1,
            "day_count": "ACT/365",
            "compounding": "periodic",
        },
    })

    assert portfolio["ok"] is True
    assert portfolio["result"]["total_market_value"] == 100
    assert risk["ok"] is True
    assert risk["result"]["max_drawdown"] == pytest.approx(-0.25)
    assert bond == {"id": "bond", "ok": True, "result": {"value": pytest.approx(95.238095)}}


def test_protocol_rejects_unknown_analytics_parameters():
    result = dispatch({
        "id": "risk-extra",
        "method": "risk_metrics",
        "params": {
            "prices": [100, 110, 120],
            "confidence": 0.95,
            "frequency": 252,
            "return_convention": "simple",
            "missing_data_policy": "reject",
            "unexpected": True,
        },
    })

    assert result["ok"] is False
    assert result["error"]["code"] == "INVALID_REQUEST"


def test_unknown_method_is_rejected_by_the_allowlist():
    result = dispatch({"id": "2", "method": "unknown", "params": {}})

    assert result["id"] == "2"
    assert result["ok"] is False
    assert result["error"]["code"] == "METHOD_NOT_FOUND"
    assert "unknown" not in result["error"]["message"]


@pytest.mark.parametrize(
    "worker_request",
    [
        {"id": "3", "method": "health", "params": {"value": float("nan")}},
        {"id": "4", "method": "health", "params": {"value": float("inf")}},
    ],
)
def test_non_finite_numbers_are_rejected(worker_request):
    result = dispatch(worker_request)

    assert result["ok"] is False
    assert result["error"]["code"] == "INVALID_REQUEST"


def test_expired_deadline_is_rejected_before_dispatch():
    result = dispatch({"id": "5", "method": "health", "params": {}, "deadlineMs": 1})

    assert result["ok"] is False
    assert result["error"]["code"] == "DEADLINE_EXCEEDED"


def run_worker(stdin: bytes) -> subprocess.CompletedProcess[bytes]:
    environment = os.environ.copy()
    environment["PYTHONPATH"] = str(PYTHON_ROOT / "src")
    return subprocess.run(
        [sys.executable, "-m", "open_finance_analytics"],
        cwd=PYTHON_ROOT,
        env=environment,
        input=stdin,
        capture_output=True,
        check=False,
        timeout=5,
    )


def test_worker_writes_exactly_one_response_per_input_line():
    completed = run_worker(
        b'{"id":"one","method":"health","params":{}}\n'
        b'not-json\n'
        b'{"id":"three","method":"unknown","params":{}}\n'
    )

    responses = [json.loads(line) for line in completed.stdout.splitlines()]
    assert completed.returncode == 0
    assert len(responses) == 3
    assert responses[0] == {"id": "one", "ok": True, "result": {"python": True}}
    assert responses[1]["error"]["code"] == "INVALID_REQUEST"
    assert responses[2]["error"]["code"] == "METHOD_NOT_FOUND"
    assert b"not-json" not in completed.stderr


def test_worker_bounds_oversized_input_without_losing_the_next_message():
    completed = run_worker(
        b"x" * (MAX_MESSAGE_BYTES + 1)
        + b"\n"
        + b'{"id":"next","method":"health","params":{}}\n'
    )

    responses = [json.loads(line) for line in completed.stdout.splitlines()]
    assert len(responses) == 2
    assert responses[0]["error"]["code"] == "MESSAGE_TOO_LARGE"
    assert responses[1] == {"id": "next", "ok": True, "result": {"python": True}}


def test_worker_bounds_error_response_when_request_id_is_near_the_input_limit():
    identifier = "i" * (MAX_MESSAGE_BYTES - 100)
    request = json.dumps({"id": identifier, "method": "unknown", "params": {}}).encode()
    assert len(request) <= MAX_MESSAGE_BYTES

    completed = run_worker(request + b"\n")

    lines = completed.stdout.splitlines()
    assert len(lines) == 1
    assert len(lines[0]) <= MAX_MESSAGE_BYTES
    response = json.loads(lines[0])
    assert response["ok"] is False
    assert response["error"]["code"] == "MESSAGE_TOO_LARGE"
