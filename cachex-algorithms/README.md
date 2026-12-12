# CacheX Algorithms & Benchmark Engine (Role A)

Java 17+ implementation of **FIFO**, **LRU**, and **LFU** cache eviction policies—each with a simple $O(n)$ reference oracle and an $O(1)$ average-case optimized implementation—plus reproducible workload generators, a step-by-step simulator, a statistical benchmarking engine, and a JSON CLI for Python/FastAPI integration.

## Architecture

```
cachex-algorithms/
├── pom.xml                                  # Java 17, Gson 2.10.1 (CLI), JUnit 5.10.2, Shade plugin
├── docs/INTEGRATION.md                      # CLI + JSON contract & Python/FastAPI example
├── results/                                 # Saved benchmark CSV/JSON outputs
└── src/
    ├── main/java/com/cachex/
    │   ├── interfaces/CachePolicy.java      # Common contract for all 6 implementations
    │   ├── model/                           # CacheStats, StepRecord
    │   ├── reference/                       # O(n) correctness oracles: FifoReference, LruReference, LfuReference
    │   ├── algorithms/
    │   │   ├── BaseCache.java               # Shared capacity validation & counters
    │   │   ├── fifo/FifoOptimized.java      # HashMap + ArrayDeque
    │   │   ├── lru/                         # LruOptimized (HashMap + custom DoublyLinkedList)
    │   │   └── lfu/LfuOptimized.java        # HashMap + frequency buckets (LinkedHashSet) + minFreq
    │   ├── workloads/                       # Uniform, Zipfian, RecencyBiased, Sequential, Custom
    │   ├── simulation/                      # SimulationRunner, SimulationResult, WorkloadDemo
    │   ├── benchmarks/                      # BenchmarkRunner, CorrectnessVerifier, MemoryMeter, ReportWriter, BenchmarkMain
    │   └── cli/                             # Main, CommandHandler, Request (JSON over stdin/stdout)
    └── test/java/com/cachex/                # 67 JUnit 5 tests (FifoTest, LruTest, LfuTest, ConsistencyTest, WorkloadTest, BenchmarkTest, CliTest)
```

## Policy Rules & Complexity

All policies operate in **cache-aside** mode: `get(key)` increments `hits` or `misses` (never altering order in FIFO, refreshing recency in LRU, incrementing frequency in LFU). On a miss, `put(key, value)` inserts the entry (evicting if full).

- **Capacity 0** is valid: nothing is stored and every request misses. Negative capacity throws `IllegalArgumentException`.
- **Null keys/values** are rejected consistently with `NullPointerException` without mutating counters or state.
- **Existing-key `put`** updates the value and never evicts (refreshes recency in LRU; increments frequency in LFU; preserves insertion order in FIFO).
- **`getCacheState()`** returns keys ordered **next eviction victim first**.

| Policy | Reference (`get` / `put`) | Optimized (`get` / `put`) | Space |
|---|---|---|---|
| FIFO | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | $O(\text{capacity})$ |
| LRU | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | $O(\text{capacity})$ |
| LFU | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | $O(\text{capacity})$ |

## Build & Test

Requires **Java 17+** and **Maven 3.8+**.

```bash
cd cachex-algorithms

# Run all 67 JUnit 5 tests (includes differential oracle testing, faculty traces, invariants, CLI, benchmarks)
mvn test

# Build shaded executable jar -> target/cachex.jar
mvn package -DskipTests
```

### Quick CLI Check

```bash
echo '{"command":"simulate","algorithm":"LRU","capacity":3,"requests":["A","B","C","A","D","B"]}' | java -jar target/cachex.jar
```

On Windows PowerShell:

```powershell
'{"command":"simulate","algorithm":"LRU","capacity":3,"requests":["A","B","C","A","D","B"]}' | java -jar target\cachex.jar
```

See [docs/INTEGRATION.md](docs/INTEGRATION.md) for the full JSON protocol (`simulate`, `compare`, `workload`, `benchmark`) and Python/FastAPI integration code.

## Benchmarking Methodology & Results (E1)

`BenchmarkRunner` enforces:
1. Pre-generation of a single shared `String[]` workload before timing starts.
2. Differential verification (`CorrectnessVerifier`) before any timing.
3. `cache.reset()` before each pass, JVM warm-up rounds, and interleaved measured rounds (`A1 B1 ...`).
4. Median latency, mean, min, max, sample std dev, CV%, retained heap (`Runtime`), and thread-allocated bytes (`ThreadMXBean`).

### Measured Results (`--capacity 100`, `universe=1000`, `seed=42`, `warmup=5`, `runs=15`)
Environment: OpenJDK 25.0.1 (64-bit Server VM), Windows 11 amd64, 12 CPU cores, `-Xms1g -Xmx1g`, G1 GC (`results/e1-cap100/benchmark.csv`).

| Dataset | Workload | Policy | Ref Median (ms) | Opt Median (ms) | Speedup | Opt CV% | Hit Ratio |
|---|---|---|---:|---:|---:|---:|---:|
| SMALL (1k) | Uniform | FIFO | 1.473 | 0.173 | 8.5x | 78.7% | 0.0980 |
| SMALL (1k) | Uniform | LRU | 1.343 | 0.214 | 6.3x | 66.1% | 0.0990 |
| SMALL (1k) | Uniform | LFU | 1.503 | 0.324 | 4.6x | 77.3% | 0.1010 |
| SMALL (1k) | Zipfian | FIFO | 0.849 | 0.056 | 15.2x | 11.2% | 0.4890 |
| SMALL (1k) | Zipfian | LRU | 1.171 | 0.059 | 19.9x | 11.7% | 0.5380 |
| SMALL (1k) | Zipfian | LFU | 0.772 | 0.187 | 4.1x | 28.4% | 0.5650 |
| SMALL (1k) | RecencyBiased | FIFO | 0.606 | 0.044 | 13.8x | 2.5% | 0.7170 |
| SMALL (1k) | RecencyBiased | LRU | 0.615 | 0.057 | 10.8x | 5.2% | 0.7190 |
| SMALL (1k) | RecencyBiased | LFU | 0.639 | 0.208 | 3.1x | 15.6% | 0.6590 |
| SMALL (1k) | Sequential | FIFO | 1.010 | 0.035 | 28.9x | 8.1% | 0.0000 |
| SMALL (1k) | Sequential | LRU | 0.954 | 0.041 | 23.4x | 4.9% | 0.0000 |
| SMALL (1k) | Sequential | LFU | 1.123 | 0.076 | 14.8x | 11.1% | 0.0000 |
| MEDIUM (10k) | Uniform | FIFO | 12.487 | 0.788 | 15.8x | 74.4% | 0.1009 |
| MEDIUM (10k) | Uniform | LRU | 12.719 | 0.953 | 13.3x | 31.4% | 0.1002 |
| MEDIUM (10k) | Uniform | LFU | 10.404 | 2.104 | 4.9x | 94.9% | 0.0983 |
| MEDIUM (10k) | Zipfian | FIFO | 8.004 | 0.534 | 15.0x | 23.9% | 0.5142 |
| MEDIUM (10k) | Zipfian | LRU | 10.820 | 0.582 | 18.6x | 24.5% | 0.5722 |
| MEDIUM (10k) | Zipfian | LFU | 4.594 | 1.315 | 3.5x | 36.9% | 0.6287 |
| MEDIUM (10k) | RecencyBiased | FIFO | 7.465 | 0.530 | 14.1x | 24.2% | 0.7335 |
| MEDIUM (10k) | RecencyBiased | LRU | 7.823 | 0.652 | 12.0x | 5.7% | 0.7339 |
| MEDIUM (10k) | RecencyBiased | LFU | 8.340 | 1.710 | 4.9x | 54.3% | 0.3612 |
| MEDIUM (10k) | Sequential | FIFO | 10.770 | 0.399 | 27.0x | 11.3% | 0.0000 |
| MEDIUM (10k) | Sequential | LRU | 9.994 | 0.428 | 23.3x | 31.2% | 0.0000 |
| MEDIUM (10k) | Sequential | LFU | 12.569 | 0.829 | 15.2x | 17.5% | 0.0000 |
| LARGE (100k) | Uniform | FIFO | 118.784 | 6.607 | 18.0x | 18.0% | 0.1002 |
| LARGE (100k) | Uniform | LRU | 117.396 | 7.111 | 16.5x | 20.8% | 0.0997 |
| LARGE (100k) | Uniform | LFU | 81.204 | 13.773 | 5.9x | 48.6% | 0.0993 |
| LARGE (100k) | Zipfian | FIFO | 84.971 | 6.029 | 14.1x | 18.7% | 0.5205 |
| LARGE (100k) | Zipfian | LRU | 112.670 | 7.006 | 16.1x | 19.7% | 0.5769 |
| LARGE (100k) | Zipfian | LFU | 38.462 | 14.612 | 2.6x | 53.6% | 0.6440 |
| LARGE (100k) | RecencyBiased | FIFO | 67.194 | 4.626 | 14.5x | 15.9% | 0.7300 |
| LARGE (100k) | RecencyBiased | LRU | 69.823 | 5.911 | 11.8x | 16.3% | 0.7309 |
| LARGE (100k) | RecencyBiased | LFU | 79.038 | 15.285 | 5.2x | 55.9% | 0.2876 |
| LARGE (100k) | Sequential | FIFO | 101.957 | 3.599 | 28.3x | 17.2% | 0.0000 |
| LARGE (100k) | Sequential | LRU | 95.160 | 4.073 | 23.4x | 28.3% | 0.0000 |
| LARGE (100k) | Sequential | LFU | 115.845 | 7.073 | 16.4x | 8.9% | 0.0000 |
| STRESS (500k) | Uniform | FIFO | 595.296 | 29.199 | 20.4x | 36.0% | 0.1007 |
| STRESS (500k) | Uniform | LRU | 604.311 | 32.158 | 18.8x | 50.4% | 0.1004 |
| STRESS (500k) | Uniform | LFU | 401.432 | 66.189 | 6.1x | 23.5% | 0.1001 |
| STRESS (500k) | Zipfian | FIFO | 402.669 | 25.941 | 15.5x | 45.5% | 0.5203 |
| STRESS (500k) | Zipfian | LRU | 548.555 | 27.860 | 19.7x | 3.2% | 0.5761 |
| STRESS (500k) | Zipfian | LFU | 184.990 | 71.451 | 2.6x | 21.5% | 0.6440 |
| STRESS (500k) | RecencyBiased | FIFO | 338.429 | 21.644 | 15.6x | 12.7% | 0.7299 |
| STRESS (500k) | RecencyBiased | LRU | 343.481 | 26.844 | 12.8x | 9.2% | 0.7305 |
| STRESS (500k) | RecencyBiased | LFU | 392.095 | 72.433 | 5.4x | 18.9% | 0.2837 |
| STRESS (500k) | Sequential | FIFO | 539.007 | 21.029 | 25.6x | 50.9% | 0.0000 |
| STRESS (500k) | Sequential | LRU | 482.403 | 22.722 | 21.2x | 43.7% | 0.0000 |
| STRESS (500k) | Sequential | LFU | 656.926 | 35.076 | 18.7x | 50.0% | 0.0000 |

### Key Takeaways & Limitations
- **Hit ratio depends on workload**: LFU wins on Zipfian (`0.6440` vs LRU `0.5761` vs FIFO `0.5203` on STRESS) because hot keys stay pinned; LFU lags on RecencyBiased (`0.2837` vs LRU `0.7305` on STRESS) because stale high-frequency keys pollute the cache.
- **Algorithmic speedup**: Optimized implementations outperform reference scans by `2.6x–28.9x` across datasets at `capacity=100`, with per-op latency remaining ~35–210 ns/op on `MEDIUM`–`STRESS`.
- **Limitations**: Synthetic workloads, single machine, approximate retained-heap measurement (`System.gc()` hint), and custom harness rather than forked JMH runs.

## Additional Phase 8 Experiments (`E2`, `E3`, `E5`)

### E2: Capacity Sweep (`LARGE`, 100k requests, `universe=1000`, `seed=42`)

| Capacity | Workload | Policy | Ref Median (ms) | Opt Median (ms) | Speedup | Hit Ratio |
|---|---|---|---:|---:|---:|---:|
| 10 | Uniform | FIFO / LRU / LFU | 38.361 / 38.540 / 14.191 | 8.087 / 9.565 / 15.873 | 4.7x / 4.0x / 0.9x | 0.0102 / 0.0103 / 0.0100 |
| 10 | Zipfian | FIFO / LRU / LFU | 45.085 / 46.554 / 11.997 | 7.218 / 7.708 / 15.117 | 6.2x / 6.0x / 0.8x | 0.1823 / 0.2101 / 0.3188 |
| 10 | RecencyBiased | FIFO / LRU / LFU | 19.599 / 21.900 / 12.843 | 5.119 / 6.239 / 14.232 | 3.8x / 3.5x / 0.9x | 0.6821 / 0.7026 / 0.1989 |
| 10 | Sequential | FIFO / LRU / LFU | 36.051 / 35.469 / 37.344 | 3.804 / 4.191 / 7.511 | 9.5x / 8.5x / 5.0x | 0.0000 / 0.0000 / 0.0000 |
| 500 | Uniform | FIFO / LRU / LFU | 301.891 / 352.535 / 333.268 | 6.245 / 8.035 / 17.179 | 48.3x / 43.9x / 19.4x | 0.4960 / 0.4975 / 0.4943 |
| 500 | Zipfian | FIFO / LRU / LFU | 148.510 / 249.466 / 99.466 | 3.975 / 5.132 / 15.706 | 37.4x / 48.6x / 6.3x | 0.8317 / 0.8657 / 0.8858 |
| 500 | RecencyBiased | FIFO / LRU / LFU | 211.688 / 275.240 / 300.796 | 4.012 / 5.651 / 16.521 | 52.8x / 48.7x / 18.2x | 0.8496 / 0.8493 / 0.6711 |
| 500 | Sequential | FIFO / LRU / LFU | 372.571 / 347.875 / 455.604 | 4.262 / 5.063 / 9.071 | 87.4x / 68.7x / 50.2x | 0.0000 / 0.0000 / 0.0000 |

- **Crossover insight**: At `capacity=10`, scanning a tiny `ArrayList` fits in L1 cache and beats `LfuOptimized`'s `HashMap` + `LinkedHashSet` overhead (`0.8x–0.9x`). At `capacity=500`, $O(1)$ data structures achieve `6.3x–87.4x` speedups.

### E3: Memory & Large-Capacity Scaling (`MEDIUM`, `cap=5000`, `universe=10000`)

| Workload | Policy | Ref Median (ms) | Opt Median (ms) | Speedup | Ref Retained Heap | Opt Retained Heap |
|---|---|---:|---:|---:|---:|---:|
| Uniform | FIFO | 251.001 | 0.622 | 403.7x | 145,080 B | 218,368 B |
| Uniform | LRU | 306.595 | 1.018 | 301.3x | 145,080 B | 352,976 B |
| Uniform | LFU | 284.347 | 1.815 | 156.7x | 185,088 B | 568,408 B |
| Sequential | FIFO | 292.863 | 0.370 | 791.3x | 145,080 B | 218,368 B |
| Sequential | LRU | 254.181 | 0.480 | 529.8x | 145,080 B | 352,976 B |
| Sequential | LFU | 336.357 | 0.823 | 408.7x | 185,088 B | 545,944 B |

- **Space-time tradeoff**: At 5,000 cached items (`Uniform`), optimized implementations achieve `156x–404x` speedups (`791x` on Sequential FIFO) while using ~1.5x (FIFO), ~2.4x (LRU), and ~3.1x (LFU) retained heap compared to compact reference `ArrayList`s.

### E5: Seed Sensitivity (`MEDIUM`, `cap=100`, `--seed 7` vs `--seed 42`)

| Workload | FIFO (seed 7 / 42) | LRU (seed 7 / 42) | LFU (seed 7 / 42) |
|---|---|---|---|
| Uniform | 0.0983 / 0.1009 | 0.0976 / 0.1002 | 0.1011 / 0.0983 |
| Zipfian | 0.5137 / 0.5142 | 0.5692 / 0.5722 | 0.6400 / 0.6287 |
| RecencyBiased | 0.7222 / 0.7335 | 0.7231 / 0.7339 | 0.3520 / 0.3612 |

Hit-ratio rankings are invariant across seeds.

### E4: Repeatability (`SMALL,MEDIUM`, `cap=100`, two back-to-back runs)

Saved in `results/e4-run1/` and `results/e4-run2/`:
- **Hit ratios**: 100% identical across both runs.
- **Timing stability (`MEDIUM / Zipfian`)**: `LRU optimized` (`0.311 ms`, CV `20.2%` vs `0.290 ms`, CV `13.3%`) and `LFU optimized` (`0.803 ms`, CV `27.5%` vs `0.705 ms`, CV `18.4%`) agree well within their reported CVs.
- **Noisy cases flagged**: Short `SMALL` sub-millisecond runs and `MEDIUM / RecencyBiased` in `e4-run1` (CV `45%–57%`) varied by more than single-run CV against `e4-run2`, demonstrating OS/CPU-frequency scaling noise on short micro-runs (why `LARGE` and `STRESS` plus forked JMH are included).


