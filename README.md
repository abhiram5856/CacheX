# CacheX — Cache Smarter. Benchmark Better. (Role A: Algorithms & Benchmarks)

**CachePolicyAnalyzer** for a **high-traffic e-commerce product catalog query cache** (Flipkart/Amazon-style SKU lookup). This repository contains Role A's complete Java **algorithm engine, workload generators, statistical benchmark suite, JMH `-prof gc` cross-check, JSON CLI (`cachex.jar`), and integration guides** for the FastAPI (Role B) and React (Role C) teammates.

---

## Documentation Index

- **[Team Guide (Backend & Frontend Integration)](docs/TEAM_BACKEND_AND_FRONTEND_GUIDE.md)** — Exact instructions for Role B (FastAPI) & Role C (React) so the UI/API satisfy both faculty requirements and the Java CLI contract (including `Dockerfile` guidance).
- **[Algorithms & Benchmarking Deep-Dive](cachex-algorithms/docs/ALGORITHMS_EXPLAINED.md)** — Internal linked-list data structures, complexity proofs, step-by-step faculty traces (`A,B,A,C`, `A,A,A,B,C,D`, `X,Y,X,Z,X,W`), and viva Q&A.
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
│       │   ├── reference/                   # O(n) LinkedList baselines (FIFO, LRU, LFU)
│       │   ├── algorithms/                  # O(1) avg HashMap + LinkedList/DoublyLinkedList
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

All policies implement cache-aside access (`get` checks cache & counts hits/misses; `put` inserts/updates on miss and tracks evictions) and use **linked lists consistently across every implementation**:

| Policy | Reference (`get` / `put`) | Optimized (`get` / `put`) | Optimized Data Structures | Space |
|---|---|---|---|---|
| **FIFO** (baseline) | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg | `HashMap` + `java.util.LinkedList` (`Deque`) | $O(\text{capacity})$ |
| **LRU** | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg | `HashMap<String, Node>` + custom sentinel `DoublyLinkedList` | $O(\text{capacity})$ |
| **LFU** | $O(n)$ / $O(n)$ (`LinkedList`) | $O(1)$ avg / $O(1)$ avg | `HashMap<String, Node>` + `Map<Integer, DoublyLinkedList>` + `minFreq` | $O(\text{capacity})$ |

### Key Trade-Offs Proved by Benchmarks
1. **Hit Ratio (LRU vs LFU)**: No single policy wins every workload—LFU wins skewed Zipfian traffic (**64.40%** vs LRU **57.61%** on `STRESS`), while LRU dominates Recency-Biased bursts (**73.05%** vs LFU **28.37%**) where stale historical frequencies pollute LFU.
2. **Algorithmic Speedup (`O(n)` → `O(1)`)**: Optimized policies run **5.0x–24.0x** faster on `STRESS` (`capacity=100`), **17.1x–97.3x** faster on `LARGE` (`capacity=500`), and **335.6x–736.0x** faster at `capacity=5000`.
3. **Space-Time Trade-Off**: At `capacity=5000` (`Uniform`), optimized policies retain ~1.26x–1.47x heap compared to `LinkedList` reference baselines (`312.9 KB` FIFO, `353.0 KB` LRU, `353.7 KB` LFU vs `240.1–280.1 KB` reference).

---

## Measured Benchmark Highlights

Environment: OpenJDK 25.0.1 (64-bit Server VM), Windows 11 amd64, 12 CPU cores, `-Xms1g -Xmx1g`, G1 GC. Verified step-by-step by `CorrectnessVerifier` before timing.

| Suite / Experiment | Policy | Ref Median | Opt Median | Speedup | Hit Ratio / Notes |
|---|---|---:|---:|---:|---|
| E1 `STRESS` (`500k`, `cap=100`, `RecencyBiased`) | FIFO / LRU / LFU | 253.1 / 315.3 / 465.3 ms | 15.7 / 22.6 / 46.5 ms | **16.2x / 13.9x / 10.0x** | LRU **73.05%** vs LFU **28.37%** (+44.68 pp) |
| E1 `STRESS` (`500k`, `cap=100`, `Zipfian`) | FIFO / LRU / LFU | 297.8 / 405.5 / 160.7 ms | 16.4 / 22.1 / 32.3 ms | **18.1x / 18.4x / 5.0x** | LFU **64.40%** vs LRU **57.61%** (+6.79 pp) |
| E2 `LARGE` (`100k`, `cap=500`, `Uniform`) | FIFO / LRU / LFU | 227.7 / 451.9 / 591.1 ms | 5.6 / 6.3 / 10.3 ms | **40.4x / 71.4x / 57.3x** | Crossover from cap 10 → 500 |
| E3 `MEDIUM` (`10k`, `cap=5000`, `Uniform`) | FIFO / LRU / LFU | 249.2 / 408.6 / 307.8 ms | 0.63 / 0.65 / 0.92 ms | **397.9x / 627.2x / 335.6x** | Retained heap: 313 / 353 / 354 KB |
| JMH `-prof gc` (`Zipfian`, `10k`, `cap=100`) | FIFO / LRU / LFU (opt) | 719.7 / 855.2 / 590.5 ns/op | 39.4 / 40.2 / 73.9 ns/op | **18.3x / 21.3x / 8.0x** | `gc.alloc.rate.norm` matches `ThreadMXBean` within **0.01 B/op** |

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
