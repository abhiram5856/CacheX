# CacheX Frontend (Role C)

React 19 + TypeScript + Tailwind CSS v4 + Recharts dashboard for **CacheX** — a FIFO / LRU / LFU cache policy analyzer backed by the FastAPI API (`cachex-backend/`) and Java 17+ engine (`cachex-algorithms/target/cachex.jar`).

## Views

- **Dashboard**: KPI metrics, 4 quick-start presets (`Example 1: Policy Split`, `Example 3: Hot Key Retain`, `Amazon Catalog Trace`, `Benchmarks`), session hit-ratio chart, policy shortcuts, and run history.
- **Cache Simulator**: Center workbench (`Simulation Setup`, `Playback & Flow`, `Before → After` transitions, `Free Slot` frames, cumulative step counters, `←`/`→` keyboard stepping) paired with a sticky right-hand **Detailed Results** panel (KPIs, live Step Breakdown, filterable Step Log) and 1-click presets (`Example 1: Policy Split`, `Example 2: Recency`, `Example 3: Hot Key`, `Amazon Catalog`, `Zero Capacity`).
- **Policy Comparison**: Side-by-side FIFO, LRU, and LFU cards, hit/miss ratio bars, charts, and a `Diverged` step delta filter.
- **Workload Lab**: Java workload generation (`uniform`, `zipfian`, `recency`, `sequential` up to `1,000,000` requests), top-key frequency preview, and the **Recency-Biased vs. Zipfian** trade-off proof (`10,000` requests, `cap=100`).
- **Benchmark Analytics**: Precomputed `E1`–`E5` saved suites and live `SMALL` / `MEDIUM` benchmarks with a **Latency / Speedup (x)** chart toggle, throughput, CV%, and heap usage.

## Local Development

1. Start the FastAPI backend from `../cachex-backend`:

   ```bash
   uvicorn app.main:app --reload --port 8000
   ```

2. Install dependencies and start Vite (proxies `/api` and `/health` to `http://127.0.0.1:8000`):

   ```bash
   npm install
   npm run dev
   ```

3. Lint and build:

   ```bash
   npm run lint
   npm run build
   ```

## Environment Variables

See `.env.example`. Leave `VITE_API_BASE` empty locally to use the Vite dev proxy, and set `VITE_API_BASE` to your deployed FastAPI backend URL (no trailing slash) when deploying on Vercel/Netlify.
