# CacheX — Cache Smarter. Benchmark Better. (Role A: Algorithms & Benchmarks)

**CachePolicyAnalyzer** for a **high-traffic e-commerce product catalog query cache** (Flipkart/Amazon-style SKU lookup). This repository contains Role A's complete Java **algorithm engine, workload generators, statistical benchmark suite, JMH `-prof gc` cross-check, JSON CLI (`cachex.jar`), and integration guides** for the FastAPI (Role B) and React (Role C) teammates.

---

## Documentation Index

- **[Team Guide (Backend & Frontend Integration)](docs/TEAM_BACKEND_AND_FRONTEND_GUIDE.md)** — Exact instructions for Role B (FastAPI) & Role C (React) so the UI/API satisfy both faculty requirements and the Java CLI contract (including `Dockerfile` guidance).
- **[Algorithms & Benchmarking Deep-Dive](cachex-algorithms/docs/ALGORITHMS_EXPLAINED.md)** — Internal data structures, complexity proofs, step-by-step faculty traces (`A,B,A,C`, `A,A,A,B,C,D`, `X,Y,X,Z,X,W`), and viva Q&A.
- **[CLI + JSON Contract](cachex-algorithms/docs/INTEGRATION.md)** — Stdin/stdout request & response specification and Python `subprocess` bridge.
- **[Algorithm Module Reference](cachex-algorithms/README.md)** — Full `E1`–`E5` benchmark tables and build commands.
- **[JMH Cross-Check Module](cachex-jmh/README.md)** — Forked OpenJDK JMH 1.37 `-prof gc` results.

---

## Repository Structure

```text
CacheX/
├── README.md
├── docs/
│   └── TEAM_BACKEND_AND_FRONTEND_GUIDE.md   # Role B & Role C build/integration guide
├── cachex-algorithms/                       # Core Java 17+ Engine, Benchmarks & JSON CLI
│   ├── pom.xml
│   ├── README.md
│   ├── docs/
│   │   ├── ALGORITHMS_EXPLAINED.md          # Complete DSA & viva explanation
│   │   └── INTEGRATION.md                   # Stdin/stdout JSON contract
│   ├── results/                             # Saved E1–E5 & smoke CSV/JSON reports
│   └── src/
│       ├── main/java/com/cachex/
│       │   ├── interfaces/CachePolicy.java
│       │   ├── model/                       # CacheStats, StepRecord
│       │   ├── reference/                   # O(n) correctness oracles (FIFO, LRU, LFU)
│       │   ├── algorithms/                  # O(1) avg implementations + DoublyLinkedList
│       │   ├── workloads/                   # Uniform, Zipfian, RecencyBiased, Sequential, Custom
│       │   ├── simulation/                  # SimulationRunner, SimulationResult, WorkloadDemo
│       │   ├── benchmarks/                  # BenchmarkRunner, CorrectnessVerifier, MemoryMeter, ReportWriter
│       │   └── cli/                         # Main, CommandHandler, Request
│       └── test/java/com/cachex/            # 67 JUnit 5 tests (incl. faculty traces)
└── cachex-jmh/                              # Optional OpenJDK JMH (-prof gc) cross-check
    ├── pom.xml
    ├── README.md
    ├── results/jmh-results.json
    └── src/main/java/com/cachex/jmh/CacheBenchmark.java
```

---

## Policy Summary, Complexity & Trade-Offs

All policies implement cache-aside access (`get` checks cache & counts hits/misses; `put` inserts/updates on miss and tracks evictions):

| Policy | Reference (`get` / `put`) | Optimized (`get` / `put`) | Optimized Data Structures | Space |
|---|---|---|---|---|
| **FIFO** (baseline) | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | `HashMap` + `ArrayDeque` | $O(\text{capacity})$ |
| **LRU** | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | `HashMap<String, Node>` + custom sentinel `DoublyLinkedList` | $O(\text{capacity})$ |
| **LFU** | $O(n)$ / $O(n)$ | $O(1)$ avg / $O(1)$ avg | `HashMap<String, Entry>` + `Map<Integer, LinkedHashSet>` + `minFreq` | $O(\text{capacity})$ |

### Key Trade-Offs Proved by Benchmarks
1. **Hit Ratio (LRU vs LFU)**: No single policy wins every workload—LFU wins skewed Zipfian traffic (**64.40%** vs LRU **57.61%** on `STRESS`), while LRU dominates Recency-Biased bursts (**73.05%** vs LFU **28.37%**) where stale historical frequencies pollute LFU.
2. **Algorithmic Speedup (`O(n)` → `O(1)`)**: Optimized policies run **2.6x–28.9x** faster at `capacity=100`, **6.3x–87.4x** faster at `capacity=500`, and **156.7x–791.3x** faster at `capacity=5000`.
3. **Space-Time Trade-Off**: At `capacity=5000` (`Uniform`), optimized policies retain ~1.5x (FIFO), ~2.4x (LRU), and ~3.1x (LFU) heap compared to compact reference `ArrayList`s.

---

## Measured Benchmark Highlights

Environment: OpenJDK 25.0.1 (64-bit Server VM), Windows 11 amd64, 12 CPU cores, `-Xms1g -Xmx1g`, G1 GC. Verified step-by-step by `CorrectnessVerifier` before timing.

| Suite / Experiment | Policy | Ref Median | Opt Median | Speedup | Hit Ratio / Notes |
|---|---|---:|---:|---:|---|
| E1 `STRESS` (`500k`, `cap=100`, `RecencyBiased`) | FIFO / LRU / LFU | 338.4 / 343.5 / 392.1 ms | 21.6 / 26.8 / 72.4 ms | **15.6x / 12.8x / 5.4x** | LRU **73.05%** vs LFU **28.37%** (+44.68 pp) |
| E1 `STRESS` (`500k`, `cap=100`, `Zipfian`) | FIFO / LRU / LFU | 402.7 / 548.6 / 185.0 ms | 25.9 / 27.9 / 71.5 ms | **15.5x / 19.7x / 2.6x** | LFU **64.40%** vs LRU **57.61%** (+6.79 pp) |
| E2 `LARGE` (`100k`, `cap=500`, `Uniform`) | FIFO / LRU / LFU | 301.9 / 352.5 / 333.3 ms | 6.2 / 8.0 / 17.2 ms | **48.3x / 43.9x / 19.4x** | Crossover from cap 10 → 500 |
| E3 `MEDIUM` (`10k`, `cap=5000`, `Uniform`) | FIFO / LRU / LFU | 251.0 / 306.6 / 284.3 ms | 0.62 / 1.02 / 1.82 ms | **403.7x / 301.3x / 156.7x** | Retained heap: 218 / 353 / 568 KB |
| JMH `-prof gc` (`Zipfian`, `10k`, `cap=100`) | FIFO / LRU / LFU (opt) | 905.8 / 1138.1 / 509.5 ns/op | 43.3 / 49.9 / 135.0 ns/op | **20.9x / 22.8x / 3.8x** | `gc.alloc.rate.norm` matches `ThreadMXBean` within **0.01 B/op** |

---

## Setup & Running Tests

Requires **Java 17+** and **Maven 3.8+**.

```bash
cd cachex-algorithms

# Run all 67 JUnit 5 tests (includes differential oracle testing, faculty traces, invariants, CLI, benchmarks)
mvn test

# Build shaded executable jar -> target/cachex.jar
mvn package -DskipTests

# Quick CLI verification (Faculty Example 1)
echo '{"command":"compare","algorithms":["FIFO","LRU"],"capacity":2,"requests":["A","B","A","C"]}' | java -jar target/cachex.jar

# Run WorkloadDemo
java -cp target/classes com.cachex.simulation.WorkloadDemo
```
