# CacheX — Team Guide: Building Backend & Frontend Around the Java Engine

This guide is for **Role B (Backend / API)** and **Role C (Frontend / UI)** so you can build the FastAPI backend and React frontend cleanly around Role A's Java algorithm and benchmark engine (`cachex-algorithms/`), while satisfying **every faculty requirement** (Document 1) and **technical integration contract** (Document 2).

---

## 0. Mandatory Ground Rules (Faculty Assignment)

1. **No Login / Signup / Auth / Role Management**: Do **not** build user accounts, JWT, or auth screens. Skip them completely.
2. **Real-World Application Framing**: Present CacheX as a **database query-result cache for a high-traffic e-commerce product catalog** (Flipkart/Amazon-style SKU lookup).
3. **Strict Milestone Discipline**: Role A has already completed Milestone 1 (core algorithms + 67 JUnit tests) and Milestone 3 (benchmarks `E1`–`E5` + `JMH -prof gc`). Role B connects Milestone 2 (FastAPI around `cachex.jar`), and Role C builds Milestone 4 (React UI around Role B's working APIs).
4. **Submission Deliverables**: Incremental Git commits per role, working deployment, screen-recorded demo backup, at least one UI screenshot in `README.md`, and every team member able to explain the core algorithms and trade-offs.

---

## 1. Prerequisites & Building the Java Engine (`cachex.jar`)

Before running or integrating the backend:

1. Install **Java 17+** (`java -version`) and **Maven 3.8+** (`mvn -v`).
   > **Windows PATH Warning**: If your machine has an older JDK (such as JDK 8) earlier on `PATH`, running `java -jar cachex.jar` will throw `UnsupportedClassVersionError (class file version 61.0 vs 52.0)`. Always verify `java -version` prints **17+** or pass the full JDK 17+ `java` path via `CACHEX_JAVA_BIN` / `JAVA_HOME`.
2. Build and test the Java engine:
   ```bash
   cd cachex-algorithms
   mvn test                  # Expect 67/67 tests passing
   mvn package -DskipTests   # Builds cachex-algorithms/target/cachex.jar
   ```
3. Smoke-test the CLI directly:
   ```bash
   echo '{"command":"simulate","algorithm":"LRU","capacity":3,"requests":["A","B","C","A","D","B"]}' | java -jar target/cachex.jar
   ```

---

## 2. Role B Guide — FastAPI Backend (`cachex-backend`)

Role A's engine is exposed as a stateless CLI (`cachex.jar`) that reads **one JSON object on `stdin`** and writes **one JSON object on `stdout`**. Stack traces and diagnostics go strictly to `stderr`.

### A. CLI Protocol & Constraints (Do Not Violate)

| Command | Required Fields | Optional Fields & Defaults | Output Keys (`"ok": true` + ...) |
|---|---|---|---|
| `simulate` | `algorithm` (`"FIFO"`, `"LRU"`, `"LFU"`), `capacity` (`>= 0`), `requests` (`string[]`) | `implementation` (`"optimized"` \| `"reference"`), `includeSteps` (`true`) | `algorithm`, `implementation`, `capacity`, `stats`, `steps` |
| `compare` | `capacity` (`>= 0`), `requests` (`string[]`) | `algorithms` (`["FIFO","LRU","LFU"]`), `implementation` (`"optimized"`), `includeSteps` (`true`) | `capacity`, `implementation`, `totalRequests`, `results` |
| `workload` | `type` (`"uniform"`, `"zipfian"`, `"recency"`, `"sequential"`), `numRequests` (`0..1_000_000`), `universeSize` (`>= 1`) | `seed` (`42`), `skew` (`1.0`), `repeatProbability` (`0.7`), `window` (`10`) | `description`, `requests` |
| `benchmark` | *(none)* | `datasets` (`["SMALL"]`), `workloads` (all 4), `capacity` (`100`), `universeSize` (`1000`), `seed` (`42`), `warmupRuns` (`5`), `measuredRuns` (`15`), `memoryRuns` (`5`) | `results` (22 fields matching `benchmark.csv`) |

**Strict Engine Rules:**
- **String Keys Only**: Always send product IDs / keys as strings (e.g., `str(sku_id)`). `null` keys or `null` items inside `requests` return exit code `1`.
- **Step-Trace Cap (`50,000`)**: `includeSteps: true` fails with exit code `1` if `len(requests) > 50_000`. Always set `"includeSteps": false` for large workload comparisons.
- **Exit Code Mapping**:
  - `0` → HTTP `200 OK`
  - `1` (validation / bad JSON / capacity < 0 / unknown algorithm) → HTTP `400 Bad Request` or `422`
  - `2` (unexpected Java exception or malformed stdout) → HTTP `500 Internal Server Error`
  - Subprocess timeout → HTTP `504 Gateway Timeout`

### B. Recommended FastAPI Endpoints

Expose these endpoints so Role C's frontend has everything it needs:

1. `GET /health`
   - Verifies `CACHEX_JAR` exists on disk and returns `{ "ok": true, "jarPresent": true }`.
2. `POST /api/simulate`
   - Forwards `{ "command": "simulate", ... }` to `cachex.jar`.
3. `POST /api/compare`
   - Forwards `{ "command": "compare", ... }` to `cachex.jar`.
4. `POST /api/workload`
   - Forwards `{ "command": "workload", ... }` to `cachex.jar`.
5. `POST /api/simulate-workload` *(recommended convenience route)*
   - Calls `workload` to generate the reproducible sequence, then calls `compare` (`includeSteps: false`) on that sequence and returns `workloadDescription` + `results` for FIFO, LRU, and LFU in one round trip.
6. `POST /api/benchmark`
   - Forwards `{ "command": "benchmark", ... }` with a higher timeout (e.g., `180s`). Restrict or warn UI callers to `SMALL` or `MEDIUM` datasets so HTTP requests don't time out (`LARGE`/`STRESS` should be read from saved results).
7. `GET /api/benchmarks/saved?suite=e1-cap100`
   - Reads precomputed JSON directly from `cachex-algorithms/results/<suite>/benchmark.json` (`e1-cap100`, `e2-cap10`, `e2-cap500`, `e3-memory`, `e4-run1`, `e4-run2`, `e5-seed7`, `smoke`). Sanitize `suite` to block path traversal (`..`, `/`, `\`).

### C. Async Subprocess Bridge Pattern (`engine.py`)

Never block FastAPI's async event loop with synchronous `subprocess.run`. Wrap it in `asyncio.to_thread`:

```python
import asyncio, json, os, subprocess

JAR = os.environ.get("CACHEX_JAR", "../cachex-algorithms/target/cachex.jar")
JAVA_BIN = os.environ.get("CACHEX_JAVA_BIN", "java")

class CacheXError(Exception):
    def __init__(self, message: str, status_code: int):
        super().__init__(message)
        self.message = message
        self.status_code = status_code

def call_engine_sync(request: dict, timeout: float = 30.0) -> dict:
    proc = subprocess.run(
        [JAVA_BIN, "-jar", JAR],
        input=json.dumps(request),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=timeout,
    )
    try:
        data = json.loads(proc.stdout)
    except json.JSONDecodeError:
        raise CacheXError(f"Invalid JSON from engine: {proc.stderr[:500]}", 500)
    if not data.get("ok"):
        status = 400 if proc.returncode == 1 else 500
        raise CacheXError(data.get("error", "Unknown engine error"), status)
    return data

async def call_engine(request: dict, timeout: float = 30.0) -> dict:
    return await asyncio.to_thread(call_engine_sync, request, timeout)
```

Also enable `CORSMiddleware` so Role C's React app (local Vite or deployed Vercel) can call the API.

### D. Backend Verification Checklist (`pytest`)

Write integration tests against the **real** `cachex.jar` verifying:
- `/health` confirms `jarPresent: true`.
- Faculty Example 1 (`cap=2, ["A","B","A","C"]`) returns FIFO eviction `"A"` and LRU eviction `"B"`.
- Faculty Example 2 (`cap=2, ["A","A","A","B","C","D"]`) returns LRU evictions `["A","B"]` and LFU evictions `["B","C"]`.
- Faculty Exercise (`cap=2, ["X","Y","X","Z","X","W"]`) returns `hits=2, misses=4, evictions=2` for both LRU & LFU with `"X"` surviving.
- Sending `50,001` requests with `includeSteps: true` returns HTTP `400` (`{"ok": false, "error": "..."}`).
- `GET /api/benchmarks/saved?suite=e1-cap100` returns 96 rows and rejects `../` traversal with HTTP `400`.

### E. Deploying Backend (Important: Must Include Java 17+)

Pure-Python PaaS buildpacks do **not** include a JDK, so `java -jar cachex.jar` will fail unless you deploy with Docker. Use a multi-stage `Dockerfile`:

```dockerfile
FROM maven:3.9-eclipse-temurin-17 AS java-builder
WORKDIR /build/cachex-algorithms
COPY cachex-algorithms/pom.xml .
RUN mvn dependency:go-offline -B
COPY cachex-algorithms/src ./src
RUN mvn package -DskipTests -B

FROM eclipse-temurin:17-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY cachex-backend/requirements.txt ./cachex-backend/requirements.txt
RUN pip3 install --no-cache-dir -r ./cachex-backend/requirements.txt
COPY --from=java-builder /build/cachex-algorithms/target/cachex.jar ./cachex-algorithms/target/cachex.jar
COPY cachex-algorithms/results ./cachex-algorithms/results
COPY cachex-backend ./cachex-backend
ENV CACHEX_JAR=/app/cachex-algorithms/target/cachex.jar
ENV CACHEX_JAVA_BIN=java
WORKDIR /app/cachex-backend
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
```

---

## 3. Role C Guide — React Frontend (`cachex-frontend`)

Keep the UI clean, functional, and focused on usability over decorative bloat (Document 1 Section 1.4 & 6.4).

### A. Understanding `steps[i].state` Ordering (Crucial!)

Every `StepRecord` returned by `/api/simulate` and `/api/compare` has:
```json
{ "step": 4, "key": "A", "hit": true, "evictedKey": null, "state": ["B", "C", "A"] }
```

`state` is **always ordered next eviction victim first (`state[0]` = next victim)**:
- **FIFO**: `state[0]` is oldest inserted → `state[last]` is newest inserted.
- **LRU**: `state[0]` is least recently used (Head) → `state[last]` is most recently used (Tail).
- **LFU**: `state[0]` is oldest entry in the `minFreq` bucket → `state[last]` is most recent entry in the highest-frequency bucket.

**Deriving LFU Frequencies & Metadata Client-Side:**
In cache-aside simulation, every `hit: true` increments that key's frequency by `1`, every `hit: false` (when `capacity > 0` and key enters `state`) starts that key at `freq = 1`, and `evictedKey != null` removes the evicted key's frequency record. Replaying `steps` in a small pure helper gives exact `freq`, `minFreq`, frequency buckets, `insertedAt`, and `lastUsedAt` for every step without altering the Java schema!

### B. Required UI Screens & Features (To Satisfy Faculty Evaluation)

1. **Tab 1 — Step-by-Step Policy Visualizer**
   - Controls: Compare-All-3 vs Single Policy (`FIFO`/`LRU`/`LFU`), `optimized` vs `reference` toggle, capacity (`>= 0`), comma/space-separated request input.
   - Playback bar: Play/Pause, Step Back/Forward, Reset, speed selector, timeline scrubber, and clickable request stream pills.
   - Policy-specific visualizations:
     - **FIFO**: Queue `HEAD (Evict Next) → ... → TAIL (Newest)`, highlighting that a `HIT` leaves queue order **unchanged**.
     - **LRU**: Doubly Linked List `LRU ⇄ ... ⇄ MRU`, highlighting promotions from old position to MRU tail on `HIT`.
     - **LFU**: Grouped **Frequency Buckets** (`Freq = 1`, `Freq = 2`, ...) with `minFreq` badge on the lowest bucket and `×freq` tags per key.
   - **Mandatory Quick-Load Presets**:
     - `Faculty Ex 1 (cap=2)`: `A, B, A, C`
     - `Faculty Ex 2 (cap=2)`: `A, A, A, B, C, D`
     - `Faculty Exercise (cap=2)`: `X, Y, X, Z, X, W`
     - `E-Commerce Flash Sale (cap=3)`: e.g. `SKU-PHONE, SKU-PHONE, SKU-PHONE, SKU-CASE, SKU-CABLE, SKU-CHARGER, SKU-CABLE, SKU-EARBUDS`

2. **Tab 2 — Workload Lab & Required Trade-Off Proof**
   - Controls for `Zipfian` (`skew`), `RecencyBiased` (`repeatProbability`, `window`), `Uniform`, `Sequential`, `numRequests`, `universeSize`, `capacity`, `seed`.
   - Calls `POST /api/simulate-workload` (`includeSteps: false`) and plots FIFO vs LRU vs LFU hit ratios.
   - **Required Faculty Proof Section**: One-click comparison running **RecencyBiased vs Zipfian** side-by-side (`10,000` requests, `cap=100`) showing exact hit ratios and percentage-point gaps—proving **no single policy wins both** (`LRU` wins RecencyBiased; `LFU` wins Zipfian).

3. **Tab 3 — Benchmark Explorer**
   - Fetches `GET /api/benchmarks/saved?suite=e1-cap100` (plus dropdown for `e2-cap10`, `e2-cap500`, `e3-memory`, `e4-run2`, `e5-seed7`).
   - Displays **Reference $O(n)$ vs Optimized $O(1)$** median latency bars, speedup (`Ref / Opt`), throughput (`ops/s`), CV%, hit ratio, retained heap, and allocated bytes/run, plus an optional live `SMALL` benchmark trigger (`POST /api/benchmark`).

### C. Frontend Deployment & Submission Checklist

- Use `VITE_API_BASE` for API URLs (empty string in local dev with Vite `/api` & `/health` proxy; set to deployed backend URL on Vercel/Netlify).
- Take at least one clean screenshot of the working dashboard and embed it in root `README.md`.
- Record a 2–3 minute demo backup video showing:
  1. Faculty Ex 1 (`A,B,A,C`) and Ex 2 (`A,A,A,B,C,D`) in the Step Visualizer
  2. RecencyBiased vs Zipfian hit-ratio trade-off in the Workload Lab
  3. Reference vs Optimized speedups across `SMALL` → `STRESS` and `E3` (`cap=5000`) in the Benchmark Explorer
