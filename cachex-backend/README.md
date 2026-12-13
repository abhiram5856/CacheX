# CacheX Backend (Role B): FastAPI around the Java engine

Stateless HTTP API for the CacheX cache-policy simulator. Each request is
validated by Pydantic, forwarded to `cachex.jar` as one JSON object on stdin, and
the engine's JSON reply is returned. No login/auth by design.

## Run locally

```bash
# 1. Build the engine (needs Java 17+ and Maven)
cd cachex-algorithms && mvn package -DskipTests && cd ..

# 2. Install and start the API
cd cachex-backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

Interactive docs: http://localhost:8000/docs

## Test (real jar, no mocks for the main flows)

```bash
pytest -v
```

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | `{ok, jarPresent, javaFound}` (503 if jar or Java is missing) |
| POST | `/api/simulate` | One policy, optional step trace |
| POST | `/api/compare` | FIFO/LRU/LFU side by side |
| POST | `/api/workload` | Generate a reproducible request sequence |
| POST | `/api/simulate-workload` | Generate a workload, compare policies (no steps) in one call |
| POST | `/api/benchmark` | Live benchmark, `SMALL`/`MEDIUM` only (180 s timeout) |
| GET | `/api/benchmarks/suites` | List saved suites |
| GET | `/api/benchmarks/saved?suite=e1-cap100` | Precomputed results (`results` array) |

Wire format is camelCase (`includeSteps`, `numRequests`, `universeSize`, ...).
Request keys must be **strings**.

## Errors: always `{"ok": false, "error": "..."}`

| Status | Cause |
|---|---|
| 400 | Engine rejected input (exit 1), e.g. >50,000 requests with `includeSteps: true`; bad suite name |
| 404 | Unknown saved suite |
| 422 | Schema validation failed (wrong type, negative capacity, unknown algorithm, ...) |
| 500 | Engine crash / invalid output (exit 2) |
| 503 | `cachex.jar` or Java not found |
| 504 | Engine timed out |

## Environment variables

`CACHEX_JAR`, `CACHEX_JAVA_BIN`, `CACHEX_RESULTS_DIR`, `CACHEX_TIMEOUT`,
`CACHEX_WORKLOAD_TIMEOUT`, `CACHEX_BENCHMARK_TIMEOUT`, `CACHEX_MAX_CONCURRENT`,
`CORS_ORIGINS` (see `.env.example`).

## Deploy

Use the root `Dockerfile` (it builds the jar and bundles a JRE; plain Python
buildpacks have no Java). From the repo root: `docker build -t cachex-backend .`
