# CacheX

Cache eviction policy simulator, benchmarking engine, and integration platform comparing **FIFO**, **LRU**, and **LFU**.

## Modules

- [`cachex-algorithms/`](cachex-algorithms/README.md) — **Role A (Java Algorithm & Benchmark Engineering)**:
  - Reference ($O(n)$) & Optimized ($O(1)$ avg) implementations of FIFO, LRU, and LFU behind `CachePolicy`
  - Reproducible workload generators (`Uniform`, `Zipfian`, `RecencyBiased`, `Sequential`, `Custom`)
  - Step-by-step simulator and statistical benchmark harness (CSV/JSON reports)
  - Stdin/stdout JSON CLI (`target/cachex.jar`) — see [Integration Guide](cachex-algorithms/docs/INTEGRATION.md)
  - 64 JUnit 5 tests (`mvn test`)
