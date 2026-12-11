import json
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.engine import CacheXError, call_engine
from app.schemas import (
    BenchmarkRequest,
    BenchmarkResponse,
    CompareRequest,
    CompareResponse,
    SimulateRequest,
    SimulateResponse,
    SimulateWorkloadRequest,
    WorkloadRequest,
    WorkloadResponse,
)

app = FastAPI(
    title="CacheX API",
    description="FastAPI gateway bridging HTTP clients to the Java CacheX algorithm & benchmark engine.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(CacheXError)
async def handle_cachex_error(_request: Request, exc: CacheXError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"ok": False, "error": exc.message},
    )


@app.get("/health")
async def health() -> dict:
    jar_exists = settings.jar_path.is_file()
    return {
        "ok": jar_exists,
        "service": "cachex-backend",
        "jarPath": str(settings.jar_path),
        "jarPresent": jar_exists,
        "javaBin": settings.java_bin,
    }


@app.post("/api/simulate", response_model=SimulateResponse)
async def simulate(body: SimulateRequest) -> dict:
    payload = {"command": "simulate", **body.model_dump()}
    return await call_engine(payload)


@app.post("/api/compare", response_model=CompareResponse)
async def compare(body: CompareRequest) -> dict:
    payload = {"command": "compare", **body.model_dump()}
    return await call_engine(payload)


@app.post("/api/workload", response_model=WorkloadResponse)
async def generate_workload(body: WorkloadRequest) -> dict:
    payload = {"command": "workload", **body.model_dump()}
    return await call_engine(payload)


@app.post("/api/simulate-workload")
async def simulate_workload(body: SimulateWorkloadRequest) -> dict:
    workload_res = await call_engine({"command": "workload", **body.workload.model_dump()})
    requests = workload_res["requests"]
    compare_res = await call_engine(
        {
            "command": "compare",
            "algorithms": body.algorithms,
            "capacity": body.capacity,
            "implementation": body.implementation,
            "includeSteps": body.includeSteps,
            "requests": requests,
        }
    )
    return {
        "ok": True,
        "workloadDescription": workload_res["description"],
        **{k: v for k, v in compare_res.items() if k != "ok"},
    }


@app.post("/api/benchmark", response_model=BenchmarkResponse)
async def run_benchmark(body: BenchmarkRequest) -> dict:
    payload = {"command": "benchmark", **body.model_dump()}
    return await call_engine(payload, timeout=settings.benchmark_timeout_sec)


@app.get("/api/benchmarks/saved")
async def get_saved_benchmarks(suite: str = "e1-cap100") -> dict:
    """Return precomputed benchmark JSON (e.g. e1-cap100 or smoke) without re-running."""
    if "/" in suite or "\\" in suite or ".." in suite:
        raise HTTPException(status_code=400, detail="Invalid suite name")
    target = settings.results_dir / suite / "benchmark.json"
    if not target.is_file():
        raise HTTPException(status_code=404, detail=f"Saved benchmark suite '{suite}' not found")
    return json.loads(target.read_text(encoding="utf-8"))
