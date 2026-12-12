# CacheX — Cache Smarter. Benchmark Better.

**CachePolicyAnalyzer** applied to a **high-traffic e-commerce product catalog query cache** (Flipkart/Amazon-style SKU lookup layer). Given a fixed cache capacity and a stream of product access requests, CacheX implements, verifies, visualizes, and benchmarks **FIFO**, **LRU**, and **LFU** eviction policies—proving both $O(n) \rightarrow O(1)$ algorithmic speedup and workload-dependent hit-rate trade-offs with measured data.

---

## 1. Problem Statement & Real-World Application

In an e-commerce catalog, product reads are far cheaper from an in-memory cache than querying the backing database on a cache miss (**cache-aside** pattern: `get(key)`, and on a miss load & `put(key, value)`). Because cache memory is bounded by a fixed `capacity`, selecting the wrong eviction policy wastes cache space and increases database load:

- **FIFO (Naive Baseline)**: Evicts the oldest inserted key regardless of recent or frequent demand. Simple, but discards heavily used items as soon as newer keys arrive.
- **LRU (Least Recently Used)**: Evicts the key untouched for the longest time. Ideal for **recency-biased browsing bursts** (e.g., shoppers comparing accessories in an active session).
- **LFU (Least Frequently Used)**: Evicts the key with the lowest access frequency (breaking ties by LRU). Ideal for **popularity-skewed / Zipfian traffic** (e.g., viral best-sellers), though stale popular items can pollute the cache after traffic shifts.

**Core Engineering Thesis**: Neither LRU nor LFU dominates universally—our benchmarks quantify the exact trade-off on both workloads.

---

## 2. Architecture & Tech Stack

```
┌───────────────────────────┐        HTTP/JSON        ┌──────────────────────────────┐
│      cachex-frontend      │ ──────────────────────► │        cachex-backend        │
│ React + TypeScript + Vite │   (/api/* via proxy)    │   FastAPI + Pydantic v2      │
└───────────────────────────┘                         └──────────────┬───────────────┘
                                                                     │ stdin/stdout JSON
                                                                     ▼
┌───────────────────────────┐                         ┌──────────────────────────────┐
│        cachex-jmh         │   cross-checks alloc    │      cachex-algorithms       │
│  OpenJDK JMH (-prof gc)   │ ◄─────────────────────► │  Java 17+ Core & Benchmarks  │
└───────────────────────────┘                         └──────────────────────────────┘
```

- [`cachex-algorithms/`](cachex-algorithms/README.md) — Java 17+ core policies (`FifoReference`/`Optimized`, `LruReference`/`Optimized` + custom `DoublyLinkedList`, `LfuReference`/`Optimized`), 5 reproducible workload generators, simulation runner, benchmarking harness (`E1`–`E5`), JSON CLI (`target/cachex.jar`), and **67 JUnit 5 tests**.
- [`cachex-jmh/`](cachex-jmh/README.md) — Forked OpenJDK JMH 1.37 microbenchmark module with `-prof gc` allocation verification.
- [`cachex-backend/`](cachex-backend/README.md) — Python FastAPI gateway invoking `cachex.jar` asynchronously (`asyncio.to_thread`), with **10 pytest integration tests**.
- [`cachex-frontend/`](cachex-frontend/README.md) — React + TypeScript + Vite dashboard featuring **Step Visualizer** (FIFO queue, LRU doubly linked list, LFU frequency buckets), **Workload Lab** (Recency vs Zipfian comparator), and **Benchmark Explorer**.

> Authentication, login, signup, and role management are intentionally omitted per project scope.

---

## 3. Time & Space Complexity and Trade-Offs

| Policy | Reference (`get` / `put`) | Optimized (`get` / `put`) | Data Structures (Optimized) | Space |
|---|---|---|---|---|
| **FIFO** | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | `HashMap` + `ArrayDeque` | $O(\text{capacity})$ |
| **LRU** | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | `HashMap<String, Node>` + custom sentinel `DoublyLinkedList` | $O(\text{capacity})$ |
| **LFU** | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | `HashMap<String, Entry>` + `Map<Integer, LinkedHashSet>` + `minFreq` | $O(\text{capacity})$ |

### Key Trade-Offs
1. **Hit-Ratio Trade-Off (LRU vs LFU)**: LFU wins on skewed Zipfian traffic (**64.40%** vs LRU **57.61%** on 500k requests), whereas LRU dominates Recency-Biased traffic (**73.05%** vs LFU **28.37%**) where stale historical frequencies hurt LFU.
2. **Space-Time Trade-Off**: From E3 (`cap=5000`, `Uniform`), optimized caches achieve **156x–404x** speedups while retaining ~1.5x (FIFO), ~2.4x (LRU), and ~3.1x (LFU) heap compared to compact reference `ArrayList`s.
3. **Asymptotic Crossover**: From E2 (`cap=10`), scanning a 10-item `ArrayList` fits in CPU L1 cache and beats `LfuOptimized` (`0.8x–0.9x`); from `cap=100` upward, $O(1)$ structures dominate (`2.6x–28.9x` at cap 100, `6.3x–87.4x` at cap 500, `156.7x–791.3x` at cap 5000).

---

## 4. Measured Benchmark Results

Environment: OpenJDK 25.0.1 (64-bit Server VM), Windows 11 amd64, 12 CPU cores, `-Xms1g -Xmx1g`, G1 GC. Correctness verified step-by-step by `CorrectnessVerifier` before timing.

### A. Policy Hit-Rate Trade-Off (`capacity=100`, `universe=1000`, `seed=42`)

| Workload | Dataset | FIFO Hit Ratio | LRU Hit Ratio | LFU Hit Ratio | Winner & Gap |
|---|---|---:|---:|---:|---|
| **RecencyBiased** (`p=0.7, w=10`) | MEDIUM (10k) | 73.35% | **73.39%** | 36.12% | **LRU** (+0.04 pp vs FIFO, **+37.27 pp** vs LFU) |
| **RecencyBiased** (`p=0.7, w=10`) | STRESS (500k) | 72.99% | **73.05%** | 28.37% | **LRU** (+0.06 pp vs FIFO, **+44.68 pp** vs LFU) |
| **Zipfian** (`skew=1.0`) | MEDIUM (10k) | 51.42% | 57.22% | **62.87%** | **LFU** (**+5.65 pp** vs LRU, **+11.45 pp** vs FIFO) |
| **Zipfian** (`skew=1.0`) | STRESS (500k) | 52.03% | 57.61% | **64.40%** | **LFU** (**+6.79 pp** vs LRU, **+12.37 pp** vs FIFO) |

### B. Reference vs Optimized Speedup & JMH (`-prof gc`) Cross-Check

| Suite / Experiment | Policy | Ref Median | Opt Median | Speedup | Notes |
|---|---|---:|---:|---:|---|
| E1 `STRESS` (`500k`, `cap=100`, `Zipfian`) | FIFO / LRU / LFU | 402.7 / 548.6 / 185.0 ms | 25.9 / 27.9 / 71.5 ms | **15.5x / 19.7x / 2.6x** | [e1-cap100](cachex-algorithms/results/e1-cap100/benchmark.csv) |
| E2 `LARGE` (`100k`, `cap=500`, `Uniform`) | FIFO / LRU / LFU | 301.9 / 352.5 / 333.3 ms | 6.2 / 8.0 / 17.2 ms | **48.3x / 43.9x / 19.4x** | [e2-cap500](cachex-algorithms/results/e2-cap500/benchmark.csv) |
| E3 `MEDIUM` (`10k`, `cap=5000`, `Uniform`) | FIFO / LRU / LFU | 251.0 / 306.6 / 284.3 ms | 0.62 / 1.02 / 1.82 ms | **403.7x / 301.3x / 156.7x** | [e3-memory](cachex-algorithms/results/e3-memory/benchmark.csv) |
| JMH `-prof gc` (`Zipfian`, `10k`, `cap=100`) | FIFO / LRU / LFU (opt) | 905.8 / 1138.1 / 509.5 ns/op | 43.3 / 49.9 / 135.0 ns/op | **20.9x / 22.8x / 3.8x** | Alloc matches `ThreadMXBean` within **0.01 B/op** |

Full tables (`E1`–`E5`) are in [cachex-algorithms/README.md](cachex-algorithms/README.md) and [cachex-jmh/README.md](cachex-jmh/README.md).

---

## 5. Setup & Running Locally

### Prerequisites
- **Java 17+** (`java -version`) and **Maven 3.8+** (`mvn -v`)
- **Python 3.10+** and `pip`
- **Node.js 18+** and `npm`

### One-Command Launch (Windows PowerShell)
```powershell
.\start-cachex.ps1
```
Then open `http://localhost:5173`.

### Manual Verification & Launch

```bash
# 1. Build & test Java engine (67 JUnit 5 tests + shaded cachex.jar)
cd cachex-algorithms
mvn test
mvn package -DskipTests

# 2. Run FastAPI backend + integration tests (10 pytest tests)
cd ../cachex-backend
pip install -r requirements.txt
python -m pytest -v
uvicorn app.main:app --reload --port 8000

# 3. Run React dashboard
cd ../cachex-frontend
npm install
npm run build
npm run dev
```

---

## 6. Deployment Guide

Because the Python backend executes `cachex.jar` via `java -jar`, deploy the backend using the provided multi-stage [`Dockerfile`](Dockerfile) (which bundles **OpenJDK 17 JRE + Python 3 + `cachex.jar`**):

1. **Backend (Render / Railway)**:
   - Deploy from repo root using [`Dockerfile`](Dockerfile) or [`render.yaml`](render.yaml).
   - Health check endpoint: `GET /health`.
2. **Frontend (Vercel / Netlify)**:
   - Root directory: `cachex-frontend` (includes [`vercel.json`](cachex-frontend/vercel.json)).
   - Set environment variable `VITE_API_BASE` to your deployed backend URL (see [`cachex-frontend/.env.example`](cachex-frontend/.env.example)).

---

## 7. Screenshots & Demo Checklist

- Add a UI screenshot from `http://localhost:5173` (Step Visualizer / Workload Lab / Benchmark Explorer) to `docs/screenshots/dashboard.png` and embed it below before final submission:
  ```markdown
  ![CacheX Dashboard](docs/screenshots/dashboard.png)
  ```
- Maintain a short screen recording of the running visualizer and benchmarks as a live-demo backup.
