"""CacheX FastAPI backend (Role B).

Stateless HTTP wrapper over the Java engine plus read-only access to the
precomputed benchmark suites. No auth by design (faculty requirement).
"""
import json
import re

from fastapi import FastAPI, Query
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config
from .engine import CacheXError, call_engine, jar_present, java_found, java_major_version
from .schemas import (
    BenchmarkRequest,
    CompareRequest,
    SimulateRequest,
    SimulateWorkloadRequest,
    WorkloadRequest,
)

app = FastAPI(
    title="CacheX API",
    version="1.0.0",
    description="Query-result cache policy simulator (FIFO / LRU / LFU) for an "
    "e-commerce product catalog, backed by a Java engine.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- error handling: every failure is {"ok": false, "error": "..."} ----------

@app.exception_handler(CacheXError)
async def cachex_error_handler(_, exc: CacheXError):
    return JSONResponse(status_code=exc.status_code, content={"ok": False, "error": exc.message})


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_, exc: RequestValidationError):
    details = [
        {"field": ".".join(str(p) for p in e["loc"][1:]) or "body", "message": e["msg"]}
        for e in exc.errors()
    ]
    summary = "; ".join(f"{d['field']}: {d['message']}" for d in details[:3])
    return JSONResponse(
        status_code=422,
        content=jsonable_encoder({"ok": False, "error": f"Invalid request: {summary}", "details": details[:20]}),
    )


# ---------- health ----------

@app.get("/health")
async def health():
    jar, java = jar_present(), java_found()
    version = java_major_version() if java else None
    # The jar needs Java 17+. If the version cannot be parsed, do not fail the check.
    java_ok = java and (version is None or version >= 17)
    body = {
        "ok": jar and java_ok,
        "jarPresent": jar,
        "javaFound": java,
        "javaVersion": version,
        "javaOk": java_ok,
    }
    return JSONResponse(status_code=200 if body["ok"] else 503, content=body)


# ---------- engine passthrough endpoints ----------

@app.post("/api/simulate")
async def simulate(req: SimulateRequest):
    return await call_engine(req.to_engine("simulate"))


@app.post("/api/compare")
async def compare(req: CompareRequest):
    return await call_engine(req.to_engine("compare"))


@app.post("/api/workload")
async def workload(req: WorkloadRequest):
    return await call_engine(req.to_engine("workload"), timeout=config.WORKLOAD_TIMEOUT)


@app.post("/api/simulate-workload")
async def simulate_workload(req: SimulateWorkloadRequest):
    """Generate a reproducible workload, then compare policies on it in one round trip."""
    wl = await call_engine(req.workload_payload(), timeout=config.WORKLOAD_TIMEOUT)
    requests = wl["requests"]
    cmp = await call_engine(
        {
            "command": "compare",
            "capacity": req.capacity,
            "requests": requests,
            "algorithms": req.algorithms,
            "implementation": req.implementation,
            "includeSteps": False,  # step traces are capped at 50k and useless for big workloads
        },
        timeout=config.WORKLOAD_TIMEOUT,
    )
    return {
        "ok": True,
        "workloadDescription": wl["description"],
        "numRequests": len(requests),
        "capacity": req.capacity,
        "implementation": req.implementation,
        "results": cmp["results"],
    }


@app.post("/api/benchmark")
async def benchmark(req: BenchmarkRequest):
    return await call_engine(req.to_engine("benchmark"), timeout=config.BENCHMARK_TIMEOUT)


# ---------- saved benchmark suites (read-only files) ----------

_SUITE_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")  # no dots or slashes -> no path traversal


def _suite_file(suite: str):
    if not _SUITE_RE.fullmatch(suite):
        raise CacheXError("Invalid suite name (use letters, digits, '-' or '_').", 400)
    path = (config.RESULTS_DIR / suite / "benchmark.json").resolve()
    if config.RESULTS_DIR.resolve() not in path.parents:  # belt and braces
        raise CacheXError("Invalid suite name.", 400)
    if not path.is_file():
        raise CacheXError(f"Unknown suite '{suite}'.", 404)
    return path


@app.get("/api/benchmarks/suites")
async def list_suites():
    suites = sorted(
        p.parent.name for p in config.RESULTS_DIR.glob("*/benchmark.json")
    ) if config.RESULTS_DIR.is_dir() else []
    return {"ok": True, "suites": suites}


@app.get("/api/benchmarks/saved")
async def saved_benchmark(suite: str = Query("e1-cap100")):
    data = json.loads(_suite_file(suite).read_text(encoding="utf-8"))
    return {"ok": True, "suite": suite, **data}
