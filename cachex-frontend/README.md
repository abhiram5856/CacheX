# CacheX Frontend (React + TypeScript + Vite)

Interactive web dashboard for exploring **FIFO**, **LRU**, and **LFU** cache eviction policies, running synthetic workload experiments, and inspecting the E1 Java benchmarks.

## Prerequisites

1. Build `cachex-algorithms/target/cachex.jar` (`mvn package -DskipTests`).
2. Start the FastAPI backend (`cachex-backend`) on port `8000`:
   ```bash
   cd ../cachex-backend
   uvicorn app.main:app --reload --port 8000
   ```

## Run Locally

```bash
cd cachex-frontend
npm install
npm run dev
```

Vite serves the UI at `http://localhost:5173` and proxies `/api` and `/health` requests to `http://127.0.0.1:8000`.

## Production Build

```bash
npm run build
```

## Tabs

- **Step Visualizer**: Play/pause/scrub through step-by-step cache hits, misses, evictions, and live eviction-order state for a single policy or all three side-by-side.
- **Workload Lab**: Generate reproducible `Zipfian`, `RecencyBiased`, `Uniform`, and `Sequential` workloads and compare policy hit ratios.
- **Benchmark Explorer**: View the saved E1 benchmark suite (`SMALL` → `STRESS`, Reference vs Optimized speedups, latency, throughput, CV%, allocation) or trigger a live `SMALL` benchmark run.
