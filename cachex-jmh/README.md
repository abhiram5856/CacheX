# CacheX JMH Microbenchmark Cross-Check

Optional [OpenJDK JMH](https://github.com/openjdk/jmh) module providing forked JIT microbenchmarks and `-prof gc` allocation-rate verification for `cachex-algorithms`.

## Build & Run

1. Install `cachex-algorithms` into the local Maven repository:
   ```bash
   cd ../cachex-algorithms
   mvn install -DskipTests
   ```
2. Package the JMH uber-jar (`target/benchmarks.jar`):
   ```bash
   cd ../cachex-jmh
   mvn package
   ```
3. Run with GC allocation profiler (`-prof gc`):
   ```bash
   java -Xms1g -Xmx1g -jar target/benchmarks.jar -prof gc -rf json -rff results/jmh-results.json
   ```

## Cross-Check Results (`Zipfian`, 10k requests, `cap=100`, `Fork(1)`, 3 warmup / 5 measured)

Comparing forked JMH (`-prof gc`) against the custom `BenchmarkRunner` (`MEDIUM / Zipfian`, `results/e1-cap100/benchmark.csv`):

| Policy | Impl | JMH Latency (ns/op) | Custom Median (ns/op) | JMH Alloc (`gc.alloc.rate.norm`) | Custom `ThreadMXBean` Alloc/op |
|---|---|---:|---:|---:|---:|
| FIFO | reference | 905.8 ± 296.9 | 800.4 | 11.67 B/op | 11.66 B/op |
| LRU | reference | 1138.1 ± 208.4 | 1082.0 | 10.28 B/op | 10.27 B/op |
| LFU | reference | 509.5 ± 107.5 | 459.4 | 11.89 B/op | 11.88 B/op |
| FIFO | optimized | 43.3 ± 15.6 | 53.4 | 15.55 B/op | 15.55 B/op |
| LRU | optimized | 49.9 ± 8.6 | 58.2 | 27.39 B/op | 27.38 B/op |
| LFU | optimized | 135.0 ± 31.9 | 131.5 | 197.44 B/op | 197.43 B/op |

Allocation bytes per operation match to within **0.01 B/op**, confirming the accuracy of the custom harness's `ThreadMXBean` allocation tracking, and latency rankings match across all six implementations.
