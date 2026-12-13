"""Integration tests against the REAL cachex.jar (no mocks except where noted)."""
import subprocess

import pytest

from app import engine

FACULTY_EX1 = ["A", "B", "A", "C"]
FACULTY_EX2 = ["A", "A", "A", "B", "C", "D"]
FACULTY_EXERCISE = ["X", "Y", "X", "Z", "X", "W"]


def compare(client, requests, capacity=2, **extra):
    r = client.post("/api/compare", json={"capacity": capacity, "requests": requests, **extra})
    assert r.status_code == 200, r.text
    return {res["algorithm"]: res for res in r.json()["results"]}


def evictions(result):
    return [s["evictedKey"] for s in result["steps"] if s["evictedKey"] is not None]


# ---------- health ----------

def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True and body["jarPresent"] is True and body["javaFound"] is True
    assert body["javaOk"] is True and body["javaVersion"] >= 17


@pytest.mark.parametrize("text, expected", [
    ('openjdk version "21.0.8" 2025-07-15', 21),
    ('java version "25.0.1" 2025-10-21 LTS', 25),
    ('java version "17"', 17),
    ('java version "1.8.0_341"', 8),
    ('Picked up JAVA_TOOL_OPTIONS: -Xmx192m\nopenjdk version "17.0.9" 2023-10-17', 17),
    ("something unexpected", None),
])
def test_parse_java_major(text, expected):
    assert engine.parse_java_major(text) == expected


def test_health_fails_on_old_java(client, monkeypatch):
    import app.main as main
    monkeypatch.setattr(main, "java_major_version", lambda: 8)
    r = client.get("/health")
    assert r.status_code == 503
    body = r.json()
    assert body["ok"] is False and body["javaOk"] is False and body["javaVersion"] == 8


# ---------- faculty examples ----------

def test_faculty_example_1(client):
    res = compare(client, FACULTY_EX1)
    assert evictions(res["FIFO"]) == ["A"]
    assert evictions(res["LRU"]) == ["B"]


def test_faculty_example_2(client):
    res = compare(client, FACULTY_EX2)
    assert evictions(res["LRU"]) == ["A", "B"]
    assert evictions(res["LFU"]) == ["B", "C"]


def test_faculty_exercise(client):
    res = compare(client, FACULTY_EXERCISE)
    for algo in ("LRU", "LFU"):
        stats = res[algo]["stats"]
        assert (stats["hits"], stats["misses"], stats["evictions"]) == (2, 4, 2)
        assert "X" in res[algo]["steps"][-1]["state"]


def test_reference_matches_optimized(client):
    opt = compare(client, FACULTY_EX2, implementation="optimized")
    ref = compare(client, FACULTY_EX2, implementation="reference")
    for algo in ("FIFO", "LRU", "LFU"):
        assert opt[algo]["steps"] == ref[algo]["steps"]


# ---------- simulate / compare / workload ----------

def test_simulate_single_policy(client):
    r = client.post("/api/simulate", json={"algorithm": "LRU", "capacity": 3,
                                           "requests": ["A", "B", "C", "A", "D", "B"]})
    body = r.json()
    assert r.status_code == 200 and body["ok"] is True
    assert body["stats"]["hits"] == 1 and len(body["steps"]) == 6


def test_capacity_zero_is_valid(client):
    res = compare(client, ["A", "A"], capacity=0)
    assert res["LRU"]["stats"]["hits"] == 0


def test_workload_is_reproducible(client):
    payload = {"type": "zipfian", "numRequests": 200, "universeSize": 50, "seed": 7}
    a = client.post("/api/workload", json=payload).json()
    b = client.post("/api/workload", json=payload).json()
    assert a["requests"] == b["requests"] and len(a["requests"]) == 200


# ---------- validation & error mapping ----------

def test_step_trace_cap_returns_400(client):
    r = client.post("/api/simulate", json={"algorithm": "LRU", "capacity": 10,
                                           "requests": ["A"] * 50_001, "includeSteps": True})
    assert r.status_code == 400
    assert r.json()["ok"] is False and "error" in r.json()


def test_large_input_ok_without_steps(client):
    r = client.post("/api/compare", json={"capacity": 10, "requests": ["A", "B"] * 30_000,
                                          "includeSteps": False})
    assert r.status_code == 200


@pytest.mark.parametrize("payload", [
    {"algorithm": "XYZ", "capacity": 2, "requests": ["A"]},       # unknown algorithm
    {"algorithm": "LRU", "capacity": -1, "requests": ["A"]},      # negative capacity
    {"algorithm": "LRU", "capacity": 2, "requests": [1, 2, 3]},   # non-string keys
    {"algorithm": "LRU", "capacity": 2, "requests": ["A", None]}, # null key
    {"algorithm": "LRU", "capacity": 2},                          # missing requests
    {"algorithm": "LRU", "capacity": 2, "requests": ["A"], "bogus": 1},  # unknown field
])
def test_bad_simulate_requests_return_422(client, payload):
    r = client.post("/api/simulate", json=payload)
    assert r.status_code == 422
    assert r.json()["ok"] is False and r.json()["error"]


def test_engine_exit_1_maps_to_400():
    with pytest.raises(engine.CacheXError) as e:
        engine.call_engine_sync({"command": "nope"})
    assert e.value.status_code == 400


def test_engine_exit_2_and_timeout_mapping(monkeypatch):
    def fake_run_crash(*a, **k):
        return subprocess.CompletedProcess(a, 2, stdout='{"ok": false, "error": "boom"}', stderr="")

    monkeypatch.setattr(engine.subprocess, "run", fake_run_crash)
    with pytest.raises(engine.CacheXError) as e:
        engine.call_engine_sync({"command": "simulate"})
    assert e.value.status_code == 500

    def fake_run_timeout(*a, **k):
        raise subprocess.TimeoutExpired(cmd="java", timeout=1)

    monkeypatch.setattr(engine.subprocess, "run", fake_run_timeout)
    with pytest.raises(engine.CacheXError) as e:
        engine.call_engine_sync({"command": "simulate"})
    assert e.value.status_code == 504

    def fake_run_garbage(*a, **k):
        return subprocess.CompletedProcess(a, 1, stdout="not json", stderr="UnsupportedClassVersionError")

    monkeypatch.setattr(engine.subprocess, "run", fake_run_garbage)
    with pytest.raises(engine.CacheXError) as e:
        engine.call_engine_sync({"command": "simulate"})
    assert e.value.status_code == 500 and "UnsupportedClassVersionError" in e.value.message


# ---------- simulate-workload & the faculty trade-off proof ----------

def hit_ratios(client, wl_type, **extra):
    r = client.post("/api/simulate-workload", json={
        "type": wl_type, "numRequests": 10_000, "universeSize": 1000, "capacity": 100, **extra})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["numRequests"] == 10_000 and body["workloadDescription"]
    return {x["algorithm"]: x["stats"]["hitRatio"] for x in body["results"]}


def test_no_single_policy_wins_both_workloads(client):
    recency = hit_ratios(client, "recency")
    zipf = hit_ratios(client, "zipfian")
    assert recency["LRU"] > recency["LFU"]   # LRU wins recency-biased traffic
    assert zipf["LFU"] > zipf["LRU"]         # LFU wins skewed (Zipfian) traffic


# ---------- live benchmark ----------

def test_live_small_benchmark(client):
    r = client.post("/api/benchmark", json={"datasets": ["SMALL"], "workloads": ["uniform"],
                                            "warmupRuns": 1, "measuredRuns": 2, "memoryRuns": 1})
    assert r.status_code == 200
    rows = r.json()["results"]
    assert len(rows) == 6 and {x["policy"] for x in rows} == {"FIFO", "LRU", "LFU"}


@pytest.mark.parametrize("ds", ["LARGE", "STRESS"])
def test_live_benchmark_rejects_heavy_datasets(client, ds):
    assert client.post("/api/benchmark", json={"datasets": [ds]}).status_code == 422


# ---------- saved benchmarks ----------

def test_saved_e1_has_96_rows(client):
    r = client.get("/api/benchmarks/saved", params={"suite": "e1-cap100"})
    assert r.status_code == 200
    body = r.json()
    assert len(body["results"]) == 96 and body["suite"] == "e1-cap100"


def test_saved_default_suite(client):
    assert client.get("/api/benchmarks/saved").status_code == 200


@pytest.mark.parametrize("bad", ["../", "..", "../secrets", "a/b", "a\\b", "%2e%2e%2f", ""])
def test_saved_rejects_path_traversal(client, bad):
    assert client.get("/api/benchmarks/saved", params={"suite": bad}).status_code == 400


def test_saved_unknown_suite_404(client):
    assert client.get("/api/benchmarks/saved", params={"suite": "nope"}).status_code == 404


def test_list_suites(client):
    suites = client.get("/api/benchmarks/suites").json()["suites"]
    assert {"e1-cap100", "e3-memory", "smoke"} <= set(suites)


# ---------- CORS ----------

def test_cors_preflight(client):
    r = client.options("/api/simulate", headers={
        "Origin": "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type"})
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] in ("*", "http://localhost:5173")
