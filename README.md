# CacheX — Cache Smarter. Benchmark Better.

**CachePolicyAnalyzer** for a **high-traffic e-commerce product catalog query cache** (Flipkart/Amazon-style SKU lookup). CacheX integrates a **Java 17+ algorithm & benchmarking engine (Role A)**, a **stateless FastAPI bridge (Role B)**, and an **interactive React + TypeScript analytics dashboard (Role C)** into one end-to-end cache policy evaluation platform.

---

## Table of Contents

- [Documentation Index](#documentation-index)
- [1. Project Overview](#1-project-overview)
- [2. Problem Statement](#2-problem-statement)
- [3. Key Features](#3-key-features)
- [4. Technology Stack](#4-technology-stack)
- [5. System Architecture](#5-system-architecture)
- [6. Repository Structure](#6-repository-structure)
- [7. Cache Policies: FIFO, LRU and LFU](#7-cache-policies-fifo-lru-and-lfu)
- [8. Workload Generation](#8-workload-generation)
- [9. Benchmark Analytics](#9-benchmark-analytics)
- [10. Installation and Setup](#10-installation-and-setup)
- [11. Running the Complete Application](#11-running-the-complete-application)
- [12. API Documentation](#12-api-documentation)
- [13. Testing and Verification](#13-testing-and-verification)
- [14. Screenshots](#14-screenshots)
- [15. Future Enhancements](#15-future-enhancements)
- [16. Team Contributions](#16-team-contributions)

---

## Documentation Index

- **[Team Guide (Backend & Frontend Integration)](docs/TEAM_BACKEND_AND_FRONTEND_GUIDE.md)** — Full Role B (FastAPI) & Role C (React) specification, faculty evaluation requirements, visualization rules, and Docker deployment guide.
- **[Algorithms & Benchmarking Deep-Dive](cachex-algorithms/docs/ALGORITHMS_EXPLAINED.md)** — Internal linked-list data structures, complexity proofs, step-by-step faculty traces (`A,B,A,C`, `A,A,A,B,C,D`, `X,Y,X,Z,X,W`), and viva Q&A.
- **[CLI + JSON Contract](cachex-algorithms/docs/INTEGRATION.md)** — Stdin/stdout request & response specification and Python `subprocess` bridge.
- **[Algorithm Module Reference](cachex-algorithms/README.md)** — Full `E1`–`E5` benchmark tables, methodology, and build commands.
- **[Backend Module Reference](cachex-backend/README.md)** — FastAPI endpoints, error mapping, environment variables, and `pytest` instructions.
- **[JMH Cross-Check Module](cachex-jmh/README.md)** — Forked OpenJDK JMH 1.37 `-prof gc` allocation-rate verification results.

---

## 1. Project Overview

CacheX simulates, visualizes, compares, and benchmarks three foundational cache replacement policies—**FIFO**, **LRU**, and **LFU**—in **cache-aside** mode (`get` checks the cache and records hits/misses; `put` loads missed keys into the cache and tracks evictions).

Every policy is implemented twice in Java (`cachex-algorithms`):
- **Reference (`O(n)`)** linked-list baselines for differential correctness checking and asymptotic comparison.
- **Optimized (`O(1)` avg)** `HashMap` + linked-list / doubly-linked-list implementations for production-grade throughput.

A FastAPI REST layer (`cachex-backend`) validates requests with Pydantic and invokes the shaded Java executable (`cachex.jar`) asynchronously over stdin/stdout JSON, while the React + TypeScript web application (`frontend`) provides live simulation playback, side-by-side policy comparison, synthetic workload generation, and real benchmark analytics.

---

## 2. Problem Statement

High-traffic e-commerce product catalogs serve millions of SKU lookups where database queries are expensive and traffic patterns shift continuously:
1. **Workload Sensitivity**: No single eviction strategy dominates every access pattern. Flash sales and bursty browsing exhibit strong temporal recency, whereas evergreen bestseller catalogs follow heavily skewed power-law popularity. Relying on a mismatched policy sharply degrades hit ratios.
2. **Asymptotic Scaling Bottlenecks**: Naive `O(n)` list-scanning cache structures become unusable as cache capacity grows from tens to thousands of entries.
3. **Lack of Empirical Visibility**: Without step-by-step state inspection and statistically controlled timing/memory benchmarks, comparing eviction behavior and space-time trade-offs remains abstract.

CacheX solves these problems by combining mathematically verified $O(1)$ vs $O(n)$ implementations, reproducible workload generators, statistical JVM benchmarks, and interactive visual tooling.

---

## 3. Key Features

- **Dashboard & Guided Onboarding (`Dashboard`)**:
  - Live session hit ratio summary (`InsightBanner`), hit/miss proportion bar (`RatioSplitBar`), recent run hit-ratio chart, session execution log, and **4 Guided Evaluation Scenarios** (`3-Way Divergence`, `Faculty Ex 2`, `E-Commerce Flash Sale`, and `O(n) vs O(1) Benchmarks`).
- **Interactive Cache Simulator (`Cache Simulator`)**:
  - Run `FIFO`, `LRU`, or `LFU` using either `optimized` ($O(1)$) or `reference` ($O(n)$) engine implementations with configurable capacity ($\ge 0$) and custom SKU request sequences.
  - **Step-by-step playback & keyboard navigation**: `Play/Pause`, `Step Back/Forward`, `Reset`, `Jump to Final Step`, `Next Eviction` jump button, `0.5x`/`1x`/`2x` speed selector, timeline scrubber, request pills with eviction markers, and `←`/`→` arrow-key controls.
  - **Before → After Visual Inspector**: Live cumulative counters through the current step (`Running Hit Rate`, `Hits`, `Misses`, `Evictions`), explicit `Before Step #k → After Step #k` slot diffing, numbered `Slot 1..N` + `Free Slot` frames (`FIFO` queue, `LRU` doubly-linked list, `LFU` `minFreq` buckets with `×prev→×next` transition badges), plain-English step explanations, and trace filters (`All`, `Hits`, `Misses`, `Evictions`).
  - **One-click auto-executing presets**: `3-Way Divergence` (`A, B, A, C, A, D, E, A` at `cap=2`: FIFO `12.5%` / LRU `25.0%` / LFU `37.5%`), `Faculty Ex 1` (`A, B, A, C`), `Faculty Ex 2` (`A, A, A, B, C, D`), `Faculty Exercise` (`X, Y, X, Z, X, W`), `E-Commerce Flash Sale` (`cap=3`: FIFO `10%` / LRU `20%` / LFU `30%`), and `Zero Capacity` (`cap=0`), plus a 1-click **Compare All 3 Policies** handoff.
- **Side-by-Side Policy Comparison (`Policy Comparison`)**:
  - Evaluates `FIFO`, `LRU`, and `LFU` on identical traces via `POST /api/compare` with an automatic **Comparison Verdict** banner (explaining winners, `+pp` leads, DB lookups saved, and why short traces can tie on hit ratio while diverging internally).
  - Displays per-policy hit/miss ratio bars, summary metrics table, Recharts bar charts, **Divergence-highlighted Step Delta** table (`Diverged` pills + `All Steps` vs `Divergences Only` filter), and asymptotic complexity reference.
- **Workload Lab & Trade-Off Proof (`Workload Lab`)**:
  - Generates reproducible request traces across all four engine distributions (`zipfian`, `recency`, `uniform`, `sequential`) up to `1,000,000` requests with a **`Workload Takeaway`** banner and SKU skew frequency bars.
  - Previews generated key distributions and sends traces directly to the Simulator or Policy Comparison views.
  - One-click **Recency-Biased vs Zipfian Proof** demonstrating DB hits saved where `LRU` wins recency bursts while `LFU` wins skewed Zipfian traffic.
- **Benchmark Analytics (`Benchmark Analytics`)**:
  - Explores precomputed saved benchmark suites (`e1-cap100`, `e2-cap10`, `e2-cap500`, `e3-memory`, `e4-run1`, `e4-run2`, `e5-seed7`, `smoke`) with descriptive labels and recorded JVM & hardware metadata.
  - Runs on-demand live benchmarks (`SMALL` / `MEDIUM` datasets) through `POST /api/benchmark`, paired with a dynamic **`What This Proves`** verdict banner.
  - Interactive chart switcher between **`Latency (ms)`** (`Reference O(n)` vs `Optimized O(1)`) and **`Speedup (x)`**, plus retained heap bars, throughput (`ops/s`), CV% tooltips, and per-run allocations.
- **Live Engine Health, Glossaries & Responsive UI**:
  - Polls `GET /health` to verify `cachex.jar` and Java 17+ availability, gracefully handles offline/degraded backend states on desktop and mobile, and includes an in-app **Architecture & Key Output Terms** modal.

---

## 4. Technology Stack

| Layer | Technologies | Source |
|---|---|---|
| **Role A — Core Engine & Benchmarks** | Java 17+, Maven 3.8+, Gson `2.10.1`, JUnit Jupiter `5.10.2`, Maven Shade Plugin `3.5.1`, OpenJDK JMH `1.37` (`cachex-jmh`) | [cachex-algorithms/pom.xml](cachex-algorithms/pom.xml), [cachex-jmh/pom.xml](cachex-jmh/pom.xml) |
| **Role B — Backend API** | Python 3, FastAPI (`>=0.110,<1.0`), Uvicorn (`>=0.29,<1.0`), Pydantic v2 (`>=2.6,<3.0`), `pytest` & `httpx` (dev/tests) | [cachex-backend/requirements.txt](cachex-backend/requirements.txt), [cachex-backend/requirements-dev.txt](cachex-backend/requirements-dev.txt) |
| **Role C — Frontend & Analytics UI** | React `19.3.1`, TypeScript `~7.0.2`, Vite `8.4.0`, Tailwind CSS `4.3.5`, Recharts `3.11.3`, Lucide React `1.91.0`, Oxlint `1.94.0` | [frontend/package.json](frontend/package.json) |
| **Container Deployment** | Multi-stage Docker (`maven:3.9-eclipse-temurin-17` builder → `eclipse-temurin:17-jre-jammy` + Python 3 runtime) | [Dockerfile](Dockerfile) |

---

## 5. System Architecture

CacheX uses a three-tier stateless architecture with strict schema validation and bounded JVM concurrency:

```text
┌────────────────────────────────────┐
│  Role C: React + TypeScript UI     │
│  (frontend/ — Vite, Tailwind,      │
│   Recharts, VITE_API_BASE / Proxy) │
└─────────────────┬──────────────────┘
                  │ HTTP / JSON (REST, camelCase)
                  ▼
┌────────────────────────────────────┐
│  Role B: FastAPI Backend           │
│  (cachex-backend/app/main.py)      │
│  • Pydantic v2 validation          │
│  • asyncio.Semaphore + to_thread   │
│  • Saved benchmark JSON reader     │
└─────────────────┬──────────────────┘
                  │ stdin JSON ──► subprocess ──► stdout JSON
                  ▼
┌────────────────────────────────────┐
│  Role A: Java Engine (cachex.jar)  │
│  (cachex-algorithms/)              │
│  • FIFO / LRU / LFU (Opt & Ref)    │
│  • Workload generators             │
│  • BenchmarkRunner & MemoryMeter   │
└────────────────────────────────────┘
```

- **Local Development Proxy**: Vite proxies `/api/*` and `/health` to `http://127.0.0.1:8000` (configurable via `VITE_API_PROXY_TARGET`). Production builds use `VITE_API_BASE`.
- **Stateless Subprocess Bridge**: `cachex-backend/app/engine.py` guards JVM spawns with `asyncio.Semaphore` (`CACHEX_MAX_CONCURRENT`, default `4`) and executes `java -jar cachex.jar` inside `asyncio.to_thread` so FastAPI's event loop stays non-blocking.
- **No Auth by Design**: Per faculty assignment rules, the application has no login, signup, or user-role gates.

---

## 6. Repository Structure

```text
CacheX/
├── README.md                                  # Complete integrated project documentation
├── Dockerfile                                 # Multi-stage Java 17 + FastAPI container build
├── docs/
│   └── TEAM_BACKEND_AND_FRONTEND_GUIDE.md     # Role B & Role C integration & evaluation guide
├── cachex-algorithms/                         # Role A: Java 17+ Engine, Benchmarks & JSON CLI
│   ├── pom.xml
│   ├── README.md
│   ├── docs/
│   │   ├── ALGORITHMS_EXPLAINED.md            # Complete DSA & viva explanation
│   │   └── INTEGRATION.md                     # Stdin/stdout JSON contract
│   ├── results/                               # Saved E1–E5 & smoke CSV/JSON reports
│   └── src/
│       ├── main/java/com/cachex/
│       │   ├── interfaces/CachePolicy.java
│       │   ├── model/                         # CacheStats, StepRecord
│       │   ├── reference/                     # O(n) LinkedList baselines (FIFO, LRU, LFU)
│       │   ├── algorithms/                    # O(1) avg HashMap + LinkedList/DoublyLinkedList
│       │   ├── workloads/                     # Uniform, Zipfian, RecencyBiased, Sequential, Custom
│       │   ├── simulation/                    # SimulationRunner, SimulationResult, WorkloadDemo
│       │   ├── benchmarks/                    # BenchmarkRunner, CorrectnessVerifier, MemoryMeter, ReportWriter
│       │   └── cli/                           # Main, CommandHandler, Request
│       └── test/java/com/cachex/              # 67 JUnit 5 tests (incl. faculty traces)
├── cachex-jmh/                                # Optional OpenJDK JMH (-prof gc) cross-check
│   ├── pom.xml
│   ├── README.md
│   ├── results/jmh-results.json
│   └── src/main/java/com/cachex/jmh/CacheBenchmark.java
├── cachex-backend/                            # Role B: Python FastAPI HTTP API
│   ├── README.md
│   ├── .env.example
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   ├── app/
│   │   ├── __init__.py
│   │   ├── config.py                          # Env configuration (JAR path, timeouts, CORS)
│   │   ├── engine.py                          # Async subprocess bridge & exit-code mapping
│   │   ├── main.py                            # FastAPI routes & /api/benchmarks/saved
│   │   └── schemas.py                         # Pydantic v2 camelCase request models
│   └── tests/
│       ├── conftest.py                        # TestClient fixture (requires cachex.jar)
│       └── test_api.py                        # Real-JAR FastAPI integration tests
└── frontend/                                  # Role C: React 19 + TypeScript + Vite Dashboard
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.ts                         # Tailwind v4 plugin + /api & /health dev proxy
    └── src/
        ├── App.tsx                            # Responsive shell, sidebar/drawer, health badge
        ├── index.css
        ├── main.tsx
        ├── types/cachex.ts                    # TypeScript interfaces matching backend schemas
        ├── services/api.ts                    # Typed fetch client + ApiError handling
        ├── utils/cacheHelpers.ts              # Input parsing, presets, LFU/LRU state derivation
        └── components/
            ├── StatusStates.tsx               # ErrorBanner, LoadingPanel, EmptyStateCard, BackendStatusBadge
            ├── InsightComponents.tsx          # InsightBanner, RatioSplitBar plain-English outcome components
            ├── PolicyStateVisualizer.tsx      # Before->After playback, running counters, Slot/Bucket visualizers
            ├── DashboardView.tsx              # Overview metrics, guided scenarios, activity chart & history
            ├── SimulatorView.tsx              # Single-policy presets, summary insight, filterable trace table
            ├── ComparisonView.tsx             # Side-by-side FIFO/LRU/LFU verdict banner, charts & divergence delta
            ├── WorkloadLabView.tsx            # 4 workload generators, SKU skew bars & Recency vs Zipfian proof
            └── BenchmarkView.tsx              # Saved E1–E5 suites, live runner, Latency/Speedup chart toggle
```

---

## 7. Cache Policies: FIFO, LRU and LFU

All policies implement cache-aside access (`get` checks cache & counts hits/misses; `put` inserts/updates on miss and tracks evictions) and use **linked lists consistently across every implementation**:

| Policy | Reference (`get` / `put`) | Optimized (`get` / `put`) | Optimized Data Structures | Space |
|---|---|---|---|---|
| **FIFO** (baseline) | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg | `HashMap` + `java.util.LinkedList` (`Deque`) | $O(\text{capacity})$ |
| **LRU** | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg | `HashMap<String, Node>` + custom sentinel `DoublyLinkedList` | $O(\text{capacity})$ |
| **LFU** | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg | `HashMap<String, Node>` + `Map<Integer, DoublyLinkedList>` + `minFreq` | $O(\text{capacity})$ |

### State Ordering Convention (`steps[i].state`)
`StepRecord.state` returned by the Java engine is always ordered **next eviction victim first (`state[0]` = next victim)**:
- **FIFO**: oldest inserted (`HEAD`) → newest inserted (`TAIL`). Cache hits leave queue order unchanged.
- **LRU**: least recently used (`LRU`) → most recently used (`MRU`). Cache hits promote the key to the MRU tail.
- **LFU**: lowest frequency (`minFreq` bucket, oldest first for ties) → highest frequency (`MRU` within highest bucket).

### Key Trade-Offs Proved by Benchmarks
1. **Hit Ratio (LRU vs LFU)**: No single policy wins every workload—LFU wins skewed Zipfian traffic (**64.40%** vs LRU **57.61%** on `STRESS`), while LRU dominates Recency-Biased bursts (**73.05%** vs LFU **28.37%**) where stale historical frequencies pollute LFU.
2. **Algorithmic Speedup (`O(n)` → `O(1)`)**: Optimized policies run **5.0x–24.0x** faster on `STRESS` (`capacity=100`), **17.1x–97.3x** faster on `LARGE` (`capacity=500`), and **335.6x–736.0x** faster at `capacity=5000`.
3. **Space-Time Trade-Off**: At `capacity=5000` (`Uniform`), optimized policies retain ~1.26x–1.47x heap compared to `LinkedList` reference baselines (`312.9 KB` FIFO, `353.0 KB` LRU, `353.7 KB` LFU vs `240.1–280.1 KB` reference).

---

## 8. Workload Generation

`cachex-algorithms` generates deterministic string keys (`P0`, `P1`, ..., `P{universeSize - 1}`) across four synthetic distributions exposed through the CLI, FastAPI (`/api/workload`, `/api/simulate-workload`), and the **Workload Lab** UI (plus `CustomWorkload` in Java):

| Type | Wire Identifier | Parameters & Defaults | Access Pattern Behavior |
|---|---|---|---|
| **Uniform** | `uniform` | `numRequests`, `universeSize`, `seed` (`42`) | Uniformly random SKU selection (`1 / universeSize` each). |
| **Zipfian** | `zipfian` | `numRequests`, `universeSize`, `seed` (`42`), `skew` (`1.0`) | Power-law popularity ($\propto 1/k^{\text{skew}}$); `P0` is hottest. Favors **LFU**. |
| **Recency-Biased** | `recency` | `numRequests`, `universeSize`, `seed` (`42`), `repeatProbability` (`0.7`), `window` (`10`) | Repeats a key from the last `window` requests with probability `repeatProbability`. Favors **LRU**. |
| **Sequential** | `sequential` | `numRequests`, `universeSize` | Cyclic linear scan `P0, P1, ..., P{universe-1}`. Yields 0% hits when `universeSize > capacity`. |

- **Request Limits**: Workload generation supports up to `1,000,000` requests. Step-by-step traces (`includeSteps: true`) are capped at `50,000` requests (`simulate-workload` sets `includeSteps: false` automatically).

---

## 9. Benchmark Analytics

### Measured Benchmark Highlights

Environment: OpenJDK 25.0.1 (64-bit Server VM), Windows 11 amd64, 12 CPU cores, `-Xms1g -Xmx1g`, G1 GC. Verified step-by-step by `CorrectnessVerifier` before timing.

| Suite / Experiment | Policy | Ref Median | Opt Median | Speedup | Hit Ratio / Notes |
|---|---|---:|---:|---:|---|
| E1 `STRESS` (`500k`, `cap=100`, `RecencyBiased`) | FIFO / LRU / LFU | 253.1 / 315.3 / 465.3 ms | 15.7 / 22.6 / 46.5 ms | **16.2x / 13.9x / 10.0x** | LRU **73.05%** vs LFU **28.37%** (+44.68 pp) |
| E1 `STRESS` (`500k`, `cap=100`, `Zipfian`) | FIFO / LRU / LFU | 297.8 / 405.5 / 160.7 ms | 16.4 / 22.1 / 32.3 ms | **18.1x / 18.4x / 5.0x** | LFU **64.40%** vs LRU **57.61%** (+6.79 pp) |
| E2 `LARGE` (`100k`, `cap=500`, `Uniform`) | FIFO / LRU / LFU | 227.7 / 451.9 / 591.1 ms | 5.6 / 6.3 / 10.3 ms | **40.4x / 71.4x / 57.3x** | Crossover from cap 10 → 500 |
| E3 `MEDIUM` (`10k`, `cap=5000`, `Uniform`) | FIFO / LRU / LFU | 249.2 / 408.6 / 307.8 ms | 0.63 / 0.65 / 0.92 ms | **397.9x / 627.2x / 335.6x** | Retained heap: 313 / 353 / 354 KB |
| JMH `-prof gc` (`Zipfian`, `10k`, `cap=100`) | FIFO / LRU / LFU (opt) | 719.7 / 855.2 / 590.5 ns/op | 39.4 / 40.2 / 73.9 ns/op | **18.3x / 21.3x / 8.0x** | `gc.alloc.rate.norm` matches `ThreadMXBean` within **0.01 B/op** |

### Saved Suites vs Live Execution
- **Saved Benchmark Suites** (`cachex-algorithms/results/<suite>/benchmark.json`, served via `GET /api/benchmarks/saved`):
  - `e1-cap100`, `e2-cap10`, `e2-cap500`, `e3-memory`, `e4-run1`, `e4-run2`, `e5-seed7`, `smoke`.
- **Live Benchmarks** (`POST /api/benchmark`):
  - Restricted to `SMALL` (`1,000` requests) and `MEDIUM` (`10,000` requests) datasets with `180s` default timeout so interactive HTTP requests do not stall; `LARGE` (`100k`) and `STRESS` (`500k`) are explored via the saved suites.

---

## 10. Installation and Setup

### Prerequisites
- **Java 17+** (`java -version`) and **Maven 3.8+** (`mvn -v`)
- **Python 3.10+** (`python --version`)
- **Node.js 18+** & **npm** (`node -v`, `npm -v`)

> **Windows PATH Note:** If an older JDK (e.g., JDK 8) appears earlier on `PATH`, set `JAVA_HOME` or `CACHEX_JAVA_BIN` to your JDK 17+ `java.exe` so `cachex.jar` does not fail with `UnsupportedClassVersionError`.

### 1. Build Role A Java Engine (`cachex.jar`)
```bash
cd cachex-algorithms
mvn package -DskipTests
cd ..
```
This outputs the shaded fat JAR at `cachex-algorithms/target/cachex.jar`.

### 2. Install Role B FastAPI Backend Dependencies
```bash
cd cachex-backend
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows PowerShell:
# .\.venv\Scripts\Activate.ps1

pip install -r requirements-dev.txt
cd ..
```
Optional backend environment variables (see [cachex-backend/.env.example](cachex-backend/.env.example)):
`CACHEX_JAR`, `CACHEX_JAVA_BIN`, `CACHEX_RESULTS_DIR`, `CACHEX_TIMEOUT`, `CACHEX_WORKLOAD_TIMEOUT`, `CACHEX_BENCHMARK_TIMEOUT`, `CACHEX_MAX_CONCURRENT`, `CORS_ORIGINS`.

### 3. Install Role C React Frontend Dependencies
```bash
cd frontend
npm install
cd ..
```
Optional frontend environment variable (see [frontend/.env.example](frontend/.env.example)):
- `VITE_API_BASE` — leave empty for local Vite dev proxy (`/api` and `/health` → `http://127.0.0.1:8000`); set to your deployed backend URL (without trailing slash) in production.

---

## 11. Running the Complete Application

Open two terminals from the repository root (after building `cachex-algorithms/target/cachex.jar`):

**Terminal 1 — Start FastAPI Backend (`http://localhost:8000`):**
```bash
cd cachex-backend
uvicorn app.main:app --reload --port 8000
```
Interactive OpenAPI docs are available at `http://localhost:8000/docs`.

**Terminal 2 — Start React Frontend (`http://localhost:5173`):**
```bash
cd frontend
npm run dev
```
*(On Windows PowerShell if execution policy blocks `npm`, use `npm.cmd run dev`.)*

### Quick CLI Verification (Direct Java Engine)
```bash
cd cachex-algorithms
echo '{"command":"compare","algorithms":["FIFO","LRU"],"capacity":2,"requests":["A","B","A","C"]}' | java -jar target/cachex.jar
java -cp target/classes com.cachex.simulation.WorkloadDemo
```

### Docker Deployment (Backend + Java 17 JRE)
Pure Python buildpacks lack a JDK. Build the combined backend + Java container from the repository root using [Dockerfile](Dockerfile):
```bash
docker build -t cachex-backend .
docker run -p 8000:8000 cachex-backend
```

---

## 12. API Documentation

All wire payloads use **camelCase**. Request keys inside `requests` must be **strings**. Every error response returns `{"ok": false, "error": "..."}`.

| Method | Path | Purpose | Key Request Fields |
|---|---|---|---|
| `GET` | `/health` | Verifies `cachex.jar` and Java 17+ (`200` if ready, `503` otherwise) | — |
| `POST` | `/api/simulate` | Simulate a single policy (`FIFO`, `LRU`, `LFU`) | `algorithm`, `capacity`, `requests`, `implementation`, `includeSteps` |
| `POST` | `/api/compare` | Compare policies side by side on one trace | `capacity`, `requests`, `algorithms`, `implementation`, `includeSteps` |
| `POST` | `/api/workload` | Generate a reproducible key sequence | `type`, `numRequests`, `universeSize`, `seed`, `skew`, `repeatProbability`, `window` |
| `POST` | `/api/simulate-workload` | Generate workload & compare policies (`includeSteps: false`) in one call | Workload fields + `capacity`, `algorithms`, `implementation` |
| `POST` | `/api/benchmark` | Run live `SMALL`/`MEDIUM` benchmark (180s timeout) | `datasets`, `workloads`, `capacity`, `universeSize`, `seed`, `warmupRuns`, `measuredRuns`, `memoryRuns` |
| `GET` | `/api/benchmarks/suites` | List available saved benchmark suite names | — |
| `GET` | `/api/benchmarks/saved?suite=...` | Return precomputed JSON results & environment metadata | Query param `suite` (default `e1-cap100`, path-traversal protected) |

**HTTP Status Mapping**:
- `200`: Success (`{"ok": true, ...}`)
- `400`: Engine validation rejection (e.g., `> 50,000` requests with `includeSteps: true`, invalid suite format)
- `404`: Unknown saved benchmark suite
- `422`: Pydantic schema validation error (negative capacity, non-string keys, `LARGE`/`STRESS` passed to `/api/benchmark`, etc.)
- `500`: Engine runtime error / invalid stdout JSON
- `503`: `cachex.jar` or Java 17+ missing
- `504`: Engine subprocess timeout

---

## 13. Testing and Verification

### Role A — Java Unit & Integration Suite (67 JUnit 5 Tests)
```bash
cd cachex-algorithms
mvn test
```
Covers `FifoTest`, `LruTest`, `LfuTest`, `ConsistencyTest` (differential oracle testing between reference & optimized implementations), `WorkloadTest`, `BenchmarkTest`, `CliTest`, and faculty step traces.

### Role B — FastAPI Backend Integration Suite (`pytest`)
```bash
cd cachex-backend
pytest -v
```
Tests `/health`, faculty traces, `reference` vs `optimized` parity, step-trace cap `400`, Pydantic `422` validation, `simulate-workload` Recency vs Zipfian trade-off proof, live `SMALL` benchmark, saved suites & path-traversal rejection, and CORS preflight against the real `cachex.jar`.

### Role C — Frontend Build & Lint Verification
```bash
cd frontend
npm run build   # runs: tsc -b && vite build
npm run lint    # runs: oxlint
```
*(Use `npm.cmd run build` and `npm.cmd run lint` on Windows PowerShell if needed.)*

---

## 14. Screenshots

> **Note:** No live dashboard screenshots are currently committed in the repository. Add captured PNGs to `docs/screenshots/` and update the links below before final project submission.

| Screen | Status | Placeholder Path |
|---|---|---|
| **Dashboard Overview** | Pending capture | `![CacheX Dashboard](docs/screenshots/dashboard.png)` |
| **Cache Simulator (Step Playback & LFU/LRU Visualizers)** | Pending capture | `![Cache Simulator](docs/screenshots/simulator.png)` |
| **Policy Comparison (FIFO vs LRU vs LFU)** | Pending capture | `![Policy Comparison](docs/screenshots/comparison.png)` |
| **Workload Lab (Recency-Biased vs Zipfian Proof)** | Pending capture | `![Workload Lab](docs/screenshots/workload-lab.png)` |
| **Benchmark Analytics (Saved E1–E5 & Live Runs)** | Pending capture | `![Benchmark Analytics](docs/screenshots/benchmarks.png)` |

---

## 15. Future Enhancements

- **Additional Eviction Policies**: Extend `CachePolicy` and `PolicyRegistry` with adaptive/modern policies such as **ARC** (Adaptive Replacement Cache), **2Q**, or **W-TinyLFU**.
- **Real Trace Ingestion**: Allow uploading real server access logs or CSV/JSON SKU traces directly into the Policy Comparison and Workload Lab views (extending Role A's `CustomWorkload`).
- **TTL & Weighted Entry Sizes**: Model expiration timestamps and variable-byte catalog payload sizes alongside entry-count capacity.
- **Persistent Run Exports**: Export frontend simulation traces, comparison charts, and live benchmark runs as downloadable CSV/JSON reports.

---

## 16. Team Contributions

| Role | Scope & Deliverables | Key Directory |
|---|---|---|
| **Role A — Algorithms & Benchmarking Engineering** | Implemented $O(n)$ reference baselines and $O(1)$ avg `FIFO`, `LRU`, `LFU` engines using linked lists & `HashMap`; built workload generators, `SimulationRunner`, `BenchmarkRunner`, `CorrectnessVerifier`, `MemoryMeter`, JMH `-prof gc` cross-check, 67 JUnit 5 tests, and the stdin/stdout JSON CLI (`cachex.jar`). | [`cachex-algorithms/`](cachex-algorithms/), [`cachex-jmh/`](cachex-jmh/) |
| **Role B — Backend & API Engineering** | Built the stateless FastAPI service around `cachex.jar` with Pydantic v2 camelCase schemas, async `asyncio.to_thread` + semaphore subprocess bridge, HTTP error mapping, CORS support, saved `E1`–`E5` suite endpoints, Docker deployment config, and `pytest` integration tests. | [`cachex-backend/`](cachex-backend/), [`Dockerfile`](Dockerfile) |
| **Role C — Frontend & Analytics Engineering** | Integrated the React 19 + TypeScript + Tailwind CSS v4 + Recharts dashboard with all FastAPI endpoints, built interactive step playback (`Before → After` slot diff, running counters, `←`/`→` keyboard stepping) and FIFO/LRU/LFU visualizers, 3-way divergence & faculty presets, side-by-side policy comparison with verdict banners and `Divergences Only` delta filtering, the 4-workload Workload Lab with SKU skew bars & Recency vs Zipfian proof, Saved/Live Benchmark Analytics (`Latency` vs `Speedup` toggle), and responsive mobile/desktop navigation. | [`frontend/`](frontend/) |
