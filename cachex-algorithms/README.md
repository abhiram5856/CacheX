# CacheX Algorithms & Benchmark Engine (Role A)

Java 17+ implementation of **FIFO**, **LRU**, and **LFU** cache eviction policies—using **Linked Lists consistently across all six implementations** (`java.util.LinkedList` in the three $O(n)$ reference baselines and `FifoOptimized`, plus our custom sentinel `DoublyLinkedList` shared across `LruOptimized` and `LfuOptimized`)—alongside reproducible workload generators, a step-by-step simulator, a statistical benchmarking engine, and a JSON CLI for Python/FastAPI integration.

## Architecture

```text
cachex-algorithms/
├── pom.xml                                  # Java 17, Gson 2.10.1 (CLI), JUnit 5.10.2, Shade plugin
├── docs/
│   ├── ALGORITHMS_EXPLAINED.md              # Deep-dive DSA notes, faculty traces & viva Q&A
│   └── INTEGRATION.md                       # CLI + JSON contract & Python/FastAPI example
├── results/                                 # Saved benchmark CSV/JSON outputs (E1–E5, smoke)
└── src/
    ├── main/java/com/cachex/
    │   ├── interfaces/CachePolicy.java      # Common contract for all 6 implementations
    │   ├── model/                           # CacheStats, StepRecord
    │   ├── reference/                       # O(n) LinkedList baselines: FifoReference, LruReference, LfuReference
    │   ├── algorithms/
    │   │   ├── BaseCache.java               # Shared capacity validation & counters
    │   │   ├── fifo/FifoOptimized.java      # HashMap + java.util.LinkedList (Deque)
    │   │   ├── lru/                         # DoublyLinkedList (shared) + LruOptimized
    │   │   └── lfu/LfuOptimized.java        # HashMap + DoublyLinkedList frequency buckets + minFreq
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
| FIFO | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg (`HashMap` + `LinkedList`) | $O(\text{capacity})$ |
| LRU | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg (`HashMap` + sentinel `DoublyLinkedList`) | $O(\text{capacity})$ |
| LFU | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg (`HashMap` + `DoublyLinkedList` buckets + `minFreq`) | $O(\text{capacity})$ |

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

See [docs/INTEGRATION.md](docs/INTEGRATION.md) for the full JSON protocol (`simulate`, `compare`, `workload`, `benchmark`).

## Benchmarking Methodology & Results (E1)

`BenchmarkRunner` enforces:
1. Pre-generation of a single shared `String[]` workload before timing starts.
2. Differential verification (`CorrectnessVerifier`) before any timing.
3. `cache.reset()` before each pass, JVM warm-up rounds, and interleaved measured rounds (`A1 B1 ...`).
4. Median latency, mean, min, max, sample std dev, CV%, retained heap (`Runtime`), and thread-allocated bytes (`ThreadMXBean`).

### E1 Measured Results (`--capacity 100`, `universe=1000`, `seed=42`, `warmup=5`, `runs=15`)
Environment: OpenJDK 25.0.1 (64-bit Server VM), Windows 11 amd64, 12 CPU cores, `-Xms1g -Xmx1g`, G1 GC (`results/e1-cap100/benchmark.csv`).

| Dataset | Workload | Policy | Ref Median (ms) | Opt Median (ms) | Speedup | Opt CV% | Hit Ratio |
|---|---|---|---:|---:|---:|---:|---:|
| SMALL (1k) | Uniform | FIFO | 1.089 | 0.201 | 5.4x | 53.0% | 0.0980 |
| SMALL (1k) | Uniform | LRU | 1.311 | 0.143 | 9.2x | 63.6% | 0.0990 |
| SMALL (1k) | Uniform | LFU | 1.312 | 0.288 | 4.6x | 54.2% | 0.1010 |
| SMALL (1k) | Zipfian | FIFO | 0.399 | 0.030 | 13.2x | 11.2% | 0.4890 |
| SMALL (1k) | Zipfian | LRU | 0.582 | 0.031 | 18.8x | 20.5% | 0.5380 |
| SMALL (1k) | Zipfian | LFU | 0.418 | 0.066 | 6.3x | 26.5% | 0.5650 |
| SMALL (1k) | RecencyBiased | FIFO | 0.344 | 0.028 | 12.2x | 16.6% | 0.7170 |
| SMALL (1k) | RecencyBiased | LRU | 0.489 | 0.038 | 12.9x | 26.1% | 0.7190 |
| SMALL (1k) | RecencyBiased | LFU | 0.458 | 0.092 | 5.0x | 27.5% | 0.6590 |
| SMALL (1k) | Sequential | FIFO | 0.374 | 0.019 | 19.8x | 41.0% | 0.0000 |
| SMALL (1k) | Sequential | LRU | 0.476 | 0.022 | 22.0x | 37.5% | 0.0000 |
| SMALL (1k) | Sequential | LFU | 0.550 | 0.030 | 18.4x | 31.2% | 0.0000 |
| MEDIUM (10k) | Uniform | FIFO | 5.874 | 0.501 | 11.7x | 141.3% | 0.1009 |
| MEDIUM (10k) | Uniform | LRU | 7.454 | 0.580 | 12.9x | 91.8% | 0.1002 |
| MEDIUM (10k) | Uniform | LFU | 7.678 | 0.845 | 9.1x | 125.6% | 0.0983 |
| MEDIUM (10k) | Zipfian | FIFO | 4.647 | 0.315 | 14.8x | 5.9% | 0.5142 |
| MEDIUM (10k) | Zipfian | LRU | 6.703 | 0.342 | 19.6x | 13.4% | 0.5722 |
| MEDIUM (10k) | Zipfian | LFU | 3.582 | 0.550 | 6.5x | 16.8% | 0.6287 |
| MEDIUM (10k) | RecencyBiased | FIFO | 3.394 | 0.261 | 13.0x | 11.9% | 0.7335 |
| MEDIUM (10k) | RecencyBiased | LRU | 4.746 | 0.360 | 13.2x | 14.3% | 0.7339 |
| MEDIUM (10k) | RecencyBiased | LFU | 5.769 | 0.552 | 10.5x | 19.8% | 0.3612 |
| MEDIUM (10k) | Sequential | FIFO | 4.441 | 0.253 | 17.6x | 30.5% | 0.0000 |
| MEDIUM (10k) | Sequential | LRU | 5.557 | 0.262 | 21.2x | 29.3% | 0.0000 |
| MEDIUM (10k) | Sequential | LFU | 6.178 | 0.352 | 17.5x | 22.1% | 0.0000 |
| LARGE (100k) | Uniform | FIFO | 58.206 | 4.352 | 13.4x | 16.1% | 0.1002 |
| LARGE (100k) | Uniform | LRU | 71.836 | 4.658 | 15.4x | 20.1% | 0.0997 |
| LARGE (100k) | Uniform | LFU | 66.950 | 6.376 | 10.5x | 35.9% | 0.0993 |
| LARGE (100k) | Zipfian | FIFO | 79.196 | 6.345 | 12.5x | 51.2% | 0.5205 |
| LARGE (100k) | Zipfian | LRU | 128.400 | 7.856 | 16.3x | 49.5% | 0.5769 |
| LARGE (100k) | Zipfian | LFU | 58.078 | 16.179 | 3.6x | 80.1% | 0.6440 |
| LARGE (100k) | RecencyBiased | FIFO | 36.844 | 3.160 | 11.7x | 20.8% | 0.7300 |
| LARGE (100k) | RecencyBiased | LRU | 48.886 | 3.594 | 13.6x | 9.8% | 0.7309 |
| LARGE (100k) | RecencyBiased | LFU | 63.611 | 6.016 | 10.6x | 29.7% | 0.2876 |
| LARGE (100k) | Sequential | FIFO | 43.030 | 2.279 | 18.9x | 32.8% | 0.0000 |
| LARGE (100k) | Sequential | LRU | 51.496 | 2.517 | 20.5x | 20.3% | 0.0000 |
| LARGE (100k) | Sequential | LFU | 57.180 | 3.474 | 16.5x | 41.7% | 0.0000 |
| STRESS (500k) | Uniform | FIFO | 307.806 | 22.787 | 13.5x | 26.6% | 0.1007 |
| STRESS (500k) | Uniform | LRU | 373.990 | 23.193 | 16.1x | 33.1% | 0.1004 |
| STRESS (500k) | Uniform | LFU | 383.790 | 31.638 | 12.1x | 36.4% | 0.1001 |
| STRESS (500k) | Zipfian | FIFO | 297.758 | 16.441 | 18.1x | 54.9% | 0.5203 |
| STRESS (500k) | Zipfian | LRU | 405.542 | 22.064 | 18.4x | 33.8% | 0.5761 |
| STRESS (500k) | Zipfian | LFU | 160.669 | 32.327 | 5.0x | 41.7% | 0.6440 |
| STRESS (500k) | RecencyBiased | FIFO | 253.078 | 15.659 | 16.2x | 38.5% | 0.7299 |
| STRESS (500k) | RecencyBiased | LRU | 315.296 | 22.605 | 13.9x | 24.0% | 0.7305 |
| STRESS (500k) | RecencyBiased | LFU | 465.344 | 46.461 | 10.0x | 47.4% | 0.2837 |
| STRESS (500k) | Sequential | FIFO | 287.370 | 12.042 | 23.9x | 39.9% | 0.0000 |
| STRESS (500k) | Sequential | LRU | 331.871 | 13.828 | 24.0x | 34.9% | 0.0000 |
| STRESS (500k) | Sequential | LFU | 400.333 | 18.385 | 21.8x | 17.6% | 0.0000 |

### Key Takeaways & Limitations
- **Hit ratio depends on workload**: LFU wins on Zipfian (`0.6440` vs LRU `0.5761` vs FIFO `0.5203` on STRESS) because hot keys stay pinned; LFU lags on RecencyBiased (`0.2837` vs LRU `0.7305` on STRESS) because stale high-frequency keys pollute the cache.
- **Reusing `DoublyLinkedList` in LFU**: Sharing custom `Node` objects across `LfuOptimized` buckets cut `STRESS Zipfian` median latency by more than half (`71.5 ms` → `32.3 ms`, and JMH `135.0 → 73.9 ns/op`).
- **Limitations**: Synthetic workloads, single machine, approximate retained-heap measurement (`System.gc()` hint), and custom harness cross-checked with JMH `-prof gc`.

## Additional Phase 8 Experiments (`E2`, `E3`, `E4`, `E5`)

### E2: Capacity Sweep (`LARGE`, 100k requests, `universe=1000`, `seed=42`)

| Capacity | Workload | Policy | Ref Median (ms) | Opt Median (ms) | Speedup | Hit Ratio |
|---|---|---|---:|---:|---:|---:|
| 10 | Uniform | FIFO / LRU / LFU | 8.924 / 9.869 / 10.607 | 5.247 / 5.592 / 6.811 | 1.7x / 1.8x / 1.6x | 0.0102 / 0.0103 / 0.0100 |
| 10 | Zipfian | FIFO / LRU / LFU | 17.852 / 19.086 / 9.452 | 5.333 / 5.771 / 8.586 | 3.3x / 3.3x / 1.1x | 0.1823 / 0.2101 / 0.3188 |
| 10 | RecencyBiased | FIFO / LRU / LFU | 7.856 / 11.513 / 10.206 | 4.996 / 4.826 / 7.280 | 1.6x / 2.4x / 1.4x | 0.6821 / 0.7026 / 0.1989 |
| 10 | Sequential | FIFO / LRU / LFU | 7.656 / 9.209 / 9.542 | 3.045 / 3.158 / 4.237 | 2.5x / 2.9x / 2.3x | 0.0000 / 0.0000 / 0.0000 |
| 500 | Uniform | FIFO / LRU / LFU | 227.683 / 451.947 / 591.093 | 5.633 / 6.331 / 10.312 | 40.4x / 71.4x / 57.3x | 0.4960 / 0.4975 / 0.4943 |
| 500 | Zipfian | FIFO / LRU / LFU | 137.898 / 388.201 / 134.717 | 3.323 / 4.500 / 7.869 | 41.5x / 86.3x / 17.1x | 0.8317 / 0.8657 / 0.8858 |
| 500 | RecencyBiased | FIFO / LRU / LFU | 159.766 / 422.270 / 508.898 | 3.442 / 4.339 / 7.846 | 46.4x / 97.3x / 64.9x | 0.8496 / 0.8493 / 0.6711 |
| 500 | Sequential | FIFO / LRU / LFU | 340.120 / 330.855 / 467.422 | 4.906 / 5.084 / 6.457 | 69.3x / 65.1x / 72.4x | 0.0000 / 0.0000 / 0.0000 |

- **Crossover insight**: At `capacity=10`, scanning a tiny 10-node `LinkedList` approaches constant-time speed (`1.1x–3.3x`), whereas at `capacity=500`, $O(1)$ structures jump to **`17.1x–97.3x`** speedups.

### E3: Memory & Large-Capacity Scaling (`MEDIUM`, `cap=5000`, `universe=10000`)

| Workload | Policy | Ref Median (ms) | Opt Median (ms) | Speedup | Ref Retained Heap | Opt Retained Heap |
|---|---|---:|---:|---:|---:|---:|
| Uniform | FIFO | 249.247 | 0.626 | 397.9x | 240,088 B | 312,920 B |
| Uniform | LRU | 408.610 | 0.652 | 627.2x | 240,088 B | 352,976 B |
| Uniform | LFU | 307.788 | 0.917 | 335.6x | 280,096 B | 353,744 B |
| Sequential | FIFO | 369.163 | 0.667 | 553.9x | 240,088 B | 312,920 B |
| Sequential | LRU | 448.892 | 0.610 | 736.0x | 240,088 B | 352,976 B |
| Sequential | LFU | 415.114 | 0.624 | 665.8x | 280,096 B | 353,144 B |

- **Space-time tradeoff**: Reusing `DoublyLinkedList` in `LfuOptimized` keeps its retained heap (`353.7 KB`) nearly identical to `LruOptimized` (`353.0 KB`)—about ~1.26x its `LinkedList` reference (`280.1 KB`)—while delivering **`335.6x–665.8x`** speedups at 5,000 items.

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
- **Timing stability (`MEDIUM / Zipfian`)**: `LRU optimized` (`0.439 ms`, CV `22.3%` vs `0.326 ms`, CV `10.2%`) and `LFU optimized` (`0.726 ms`, CV `53.3%` vs `0.518 ms`, CV `19.1%`) confirm how short sub-millisecond runs carry higher CPU scheduling/GC variance (why `LARGE`/`STRESS` and forked JMH are included).
