from pathlib import Path
from fastapi.testclient import TestClient

from app.config import settings
from app.engine import call_engine_sync
from app.main import app

client = TestClient(app)
SEQ = ["A", "B", "C", "A", "D", "B"]


def test_health_reports_jar_present():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["jarPresent"] is True


def test_simulate_lru_matches_cli_contract():
    res = client.post(
        "/api/simulate",
        json={"algorithm": "lru", "capacity": 3, "requests": SEQ},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["algorithm"] == "LRU"
    assert body["stats"]["hits"] == 1
    assert body["stats"]["misses"] == 5
    assert body["stats"]["evictions"] == 2
    assert len(body["steps"]) == 6
    assert body["steps"][4]["evictedKey"] == "B"
    assert body["steps"][5]["state"] == ["A", "D", "B"]


def test_compare_all_three_policies():
    res = client.post(
        "/api/compare",
        json={"capacity": 3, "requests": SEQ},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["totalRequests"] == 6
    results = body["results"]
    assert [r["algorithm"] for r in results] == ["FIFO", "LRU", "LFU"]
    assert [r["stats"]["hits"] for r in results] == [2, 1, 1]


def test_workload_generation_reproducible():
    payload = {
        "type": "zipfian",
        "numRequests": 200,
        "universeSize": 50,
        "seed": 9,
    }
    r1 = client.post("/api/workload", json=payload)
    r2 = client.post("/api/workload", json=payload)
    assert r1.status_code == 200
    assert r1.json()["requests"] == r2.json()["requests"]
    assert len(r1.json()["requests"]) == 200


def test_simulate_workload_combined_flow():
    res = client.post(
        "/api/simulate-workload",
        json={
            "workload": {"type": "recency", "numRequests": 100, "universeSize": 50, "seed": 42},
            "capacity": 10,
            "includeSteps": False,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert "RecencyBiased" in body["workloadDescription"]
    assert len(body["results"]) == 3
    for item in body["results"]:
        assert item["steps"] == []
        assert item["stats"]["totalRequests"] == 100


def test_benchmark_endpoint_small():
    res = client.post(
        "/api/benchmark",
        json={
            "datasets": ["SMALL"],
            "workloads": ["uniform"],
            "capacity": 20,
            "universeSize": 100,
            "warmupRuns": 1,
            "measuredRuns": 2,
            "memoryRuns": 1,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert len(body["results"]) == 6


def test_saved_benchmarks_e1():
    res = client.get("/api/benchmarks/saved", params={"suite": "e1-cap100"})
    assert res.status_code == 200
    body = res.json()
    assert body["tool"] == "CacheX benchmark"
    assert len(body["results"]) == 96


def test_saved_benchmarks_rejects_traversal_and_missing():
    bad = client.get("/api/benchmarks/saved", params={"suite": "../pom.xml"})
    assert bad.status_code == 400
    missing = client.get("/api/benchmarks/saved", params={"suite": "nonexistent"})
    assert missing.status_code == 404


def test_engine_maps_step_limit_error_to_400():
    too_many = [f"K{i % 10}" for i in range(50_001)]
    res = client.post(
        "/api/simulate",
        json={"algorithm": "LRU", "capacity": 3, "requests": too_many, "includeSteps": True},
    )
    assert res.status_code == 400
    body = res.json()
    assert body["ok"] is False
    assert "includeSteps" in body["error"]


def test_missing_jar_returns_500_error(tmp_path: Path):
    try:
        call_engine_sync({"command": "simulate"}, jar_path=tmp_path / "missing.jar", java_bin=settings.java_bin)
        assert False, "Expected CacheXError"
    except Exception as exc:
        assert exc.status_code == 500
        assert "not found" in exc.message
