# CacheX

Cache eviction policy simulator, benchmarking engine, and integration platform comparing **FIFO**, **LRU**, and **LFU**.

## Modules

- [`cachex-algorithms/`](cachex-algorithms/README.md) — **Java Algorithm & Benchmark Engine**:
  - Reference ($O(n)$) & Optimized ($O(1)$ avg) implementations of FIFO, LRU, and LFU behind `CachePolicy`
  - Reproducible workload generators (`Uniform`, `Zipfian`, `RecencyBiased`, `Sequential`, `Custom`)
  - Step-by-step simulator and statistical benchmark harness (CSV/JSON reports)
  - Stdin/stdout JSON CLI (`target/cachex.jar`) — see [Integration Guide](cachex-algorithms/docs/INTEGRATION.md)
  - 64 JUnit 5 tests (`mvn test`)

- [`cachex-backend/`](cachex-backend/README.md) — **FastAPI HTTP Gateway**:
  - Async subprocess bridge (`asyncio.to_thread`) invoking `cachex.jar`
  - Endpoints for `simulate`, `compare`, `workload`, `simulate-workload`, `benchmark`, and precomputed `benchmarks/saved`
  - Pydantic v2 validation & HTTP error mapping + CORS middleware
  - 10 pytest integration tests (`python -m pytest -v`)
