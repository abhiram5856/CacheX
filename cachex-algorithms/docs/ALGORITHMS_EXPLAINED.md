# CacheX — Algorithms, Workloads & Benchmarking Explained

This document is the complete technical explanation and viva reference for Role A (`cachex-algorithms` + `cachex-jmh`).

---

## 1. Core Architecture & Cache-Aside Contract

All six implementations sit behind a single interface (`com.cachex.interfaces.CachePolicy`):

```java
public interface CachePolicy {
    String name();                        // "FIFO", "LRU", "LFU"
    int capacity();                       // >= 0 (0 stores nothing)
    Integer get(String key);              // null on miss; increments hits or misses
    void put(String key, Integer value);  // insert/update; increments evictions if full
    void reset();                         // clears entries and all counters
    CacheStats getStats();                // record(algorithm, capacity, totalRequests, hits, misses, evictions)
    List<String> getCacheState();         // keys ordered NEXT EVICTION VICTIM FIRST
    String getLastEvictedKey();           // key evicted by last put, or null
}
```

### Shared Rules Enforced by `BaseCache` & All 6 Classes
1. **Cache-aside simulation (`SimulationRunner` / `BenchmarkRunner`)**: Call `get(key)`. Only on a miss (`null`), load from backing store and call `put(key, value)`.
2. **Counter separation**: Only `get(key)` increments `hits` or `misses`. `put(key, value)` never alters request counters; it only increments `evictions` when evicting an entry.
3. **Capacity validation**: `capacity < 0` throws `IllegalArgumentException`; `capacity == 0` is valid (stores nothing, 0 evictions, every `get` misses).
4. **Null safety**: `Objects.requireNonNull` rejects `null` keys in `get`/`put` and `null` values in `put` with `NullPointerException` without mutating state or counters.
5. **Existing-key update**: Calling `put` on a key already in the cache updates its value and **never evicts** (leaves order unchanged in FIFO, refreshes recency in LRU, increments frequency in LFU).

---

## 2. Linked-List-Everywhere Design: Reference $O(n)$ vs Optimized $O(1)$

Every implementation across the project uses linked lists in its respective complexity tier:
- **Reference baselines (`FifoReference`, `LruReference`, `LfuReference`)**: use `java.util.LinkedList<Entry>` with linear scanning ($O(n)$) as trusted correctness oracles.
- **Optimized algorithms (`FifoOptimized`, `LruOptimized`, `LfuOptimized`)**: pair `HashMap` ($O(1)$ average lookup) with linked lists (`java.util.LinkedList` deque for FIFO; our custom sentinel `DoublyLinkedList` shared by LRU and LFU) for $O(1)$ ordering and eviction.

### A. FIFO (First-In, First-Out — Naive Baseline)
- **Rule**: Evict the entry inserted earliest. **A cache hit does NOT refresh position.**
- **Reference (`FifoReference`)**: `LinkedList<Entry>`. `get` linearly scans $O(n)$; eviction removes via `entries.removeFirst()`.
- **Optimized (`FifoOptimized`)**:
  - `Map<String, Integer> map = new HashMap<>()` for $O(1)$ average lookup by key.
  - `Deque<String> queue = new LinkedList<>()` tracking insertion order (front = oldest, back = newest) using $O(1)$ `pollFirst()` and `addLast()`.
  - Why two structures? `HashMap` cannot track insertion order with `pollFirst()`, and `LinkedList` cannot look up arbitrary keys in $O(1)$ without scanning.
- **Complexity**: Reference $O(n)$ get / $O(n)$ put; Optimized **$O(1)$ avg get / $O(1)$ avg put**, $O(\text{capacity})$ space.

### B. LRU (Least Recently Used)
- **Rule**: Evict the entry whose last access (`get` hit or `put` insert/update) is oldest.
- **Reference (`LruReference`)**: `LinkedList<Entry>`. Scans via `Iterator<Entry>` ($O(n)$), removes at iterator position, and appends to tail via `entries.addLast(e)`.
- **Optimized (`LruOptimized` + `DoublyLinkedList`)**:
  - `Map<String, Node> map = new HashMap<>()` maps each key directly to its list `Node` in $O(1)$ average time.
  - Custom `DoublyLinkedList` with **sentinel `head` and `tail` nodes**:
    ```text
    head ⇄ [LRU / Victim] ⇄ ... ⇄ [MRU / Newest] ⇄ tail
    ```
  - **Why custom `DoublyLinkedList` instead of singly linked list or `java.util.LinkedList`?**
    - A singly linked list cannot unlink an arbitrary node `n` found via `HashMap` without scanning from `head` to locate `n.prev` ($O(n)$).
    - `java.util.LinkedList` hides its internal `Node` references, so `remove(Object)` performs an $O(n)$ linear scan.
    - Our custom `DoublyLinkedList.Node` stores `prev` and `next`, making `remove(n)` and `moveToLast(n)` exact $O(1)$ pointer updates.
  - **Why dummy `head` and `tail` sentinels?** No node ever has a `null` neighbor, eliminating special-case branches for empty lists, single-element lists, or head/tail boundaries.
- **Complexity**: Reference $O(n)$ get / $O(n)$ put; Optimized **$O(1)$ avg get / $O(1)$ avg put**, $O(\text{capacity})$ space.

### C. LFU (Least Frequently Used with LRU Tie-Breaking)
- **Rule**: Evict the entry with the lowest access frequency. If multiple entries tie at the minimum frequency, evict the **least recently used** among them.
- **Reference (`LfuReference`)**: `LinkedList<Entry>` storing `(key, value, freq, lastUsed)` with a logical `clock`. Eviction scans all entries to minimize `(freq, lastUsed)` in $O(n)$.
- **Optimized (`LfuOptimized`)**:
  - `Map<String, Node> map = new HashMap<>()`: key → `DoublyLinkedList.Node(key, value, freq)` in $O(1)$ avg.
  - `Map<Integer, DoublyLinkedList> buckets = new HashMap<>()`: maps frequency $f$ → custom sentinel `DoublyLinkedList` of nodes at frequency $f$ (oldest at head, newest at tail).
  - `int minFreq`: tracks the lowest non-empty frequency bucket so eviction never scans buckets.
  - **How `touch(Node n)` stays $O(1)$ (and zero-allocation)**:
    1. Unlink `n` from `buckets.get(n.freq)` in $O(1)$ using `old.remove(n)`.
    2. If `old.isEmpty()`, remove bucket `n.freq`; if `minFreq == n.freq`, increment `minFreq++` because `n` just moved to `n.freq + 1`.
    3. Increment `n.freq++` and append the **same `Node` object** to `buckets[n.freq]` via `addLast(n)` in $O(1)$—requiring zero heap allocations per cache hit.
  - **Eviction**: Call `buckets.get(minFreq).removeFirst()` (oldest node in the minimum bucket → automatic LRU tie-breaking!), and remove `victim.key` from `map`. On fresh `put`, insert `new Node(key, value)` into bucket `1` and set `minFreq = 1`.
  - *Note*: `getCacheState()` sorts `buckets.keySet()` only for visualization/testing and is never called on the `get`/`put` hot path.
- **Complexity**: Reference $O(n)$ get / $O(n)$ put; Optimized **$O(1)$ avg get / $O(1)$ avg put**, $O(\text{capacity})$ space.

---

## 3. Faculty Divergence Examples & Exercise Trace (Verified via CLI & JUnit)

### Example 1 — FIFO vs LRU Divergence (`capacity = 2`, sequence `A, B, A, C`)

| Step | Key | FIFO Outcome | FIFO State (`old → new`) | LRU Outcome | LRU State (`LRU → MRU`) |
|---|---|---|---|---|---|
| 1 | `A` | Miss | `[A]` | Miss | `[A]` |
| 2 | `B` | Miss | `[A, B]` | Miss | `[A, B]` |
| 3 | `A` | **Hit** | `[A, B]` *(unchanged)* | **Hit** | `[B, A]` *(A promoted)* |
| 4 | `C` | Miss (**Evicts `A`**) | `[B, C]` | Miss (**Evicts `B`**) | `[A, C]` |

Both hit once (`hitRatio = 0.25`), but FIFO discards the just-used `A` while LRU protects `A`.

### Example 2 — LRU vs LFU Divergence (`capacity = 2`, sequence `A, A, A, B, C, D`)

| Step | Key | LRU Outcome | LRU State (`LRU → MRU`) | LFU Outcome | LFU State (`victim first`) |
|---|---|---|---|---|---|
| 1 | `A` | Miss | `[A]` | Miss | `[A]` (`A:1`) |
| 2 | `A` | Hit | `[A]` | Hit | `[A]` (`A:2`) |
| 3 | `A` | Hit | `[A]` | Hit | `[A]` (`A:3`) |
| 4 | `B` | Miss | `[A, B]` | Miss | `[B, A]` (`B:1, A:3`) |
| 5 | `C` | Miss (**Evicts `A`**) | `[B, C]` | Miss (**Evicts `B`**) | `[C, A]` (`C:1, A:3`) |
| 6 | `D` | Miss (**Evicts `B`**) | `[C, D]` | Miss (**Evicts `C`**) | `[D, A]` (`D:1, A:3`) |

LRU evicts `A` then `B`; LFU keeps `A` (`freq=3`) throughout and evicts `B` then `C`.

### Faculty Exercise — `capacity = 2`, sequence `X, Y, X, Z, X, W`

| Step | Key | LRU Trace | LRU State | LFU Trace | LFU State (Freqs) |
|---|---|---|---|---|---|
| 1 | `X` | Miss | `[X]` | Miss | `[X]` (`X:1`) |
| 2 | `Y` | Miss | `[X, Y]` | Miss | `[X, Y]` (`X:1, Y:1`) |
| 3 | `X` | **Hit** | `[Y, X]` | **Hit** | `[Y, X]` (`Y:1, X:2`) |
| 4 | `Z` | Miss (**Evicts `Y`**) | `[X, Z]` | Miss (**Evicts `Y`**) | `[Z, X]` (`Z:1, X:2`) |
| 5 | `X` | **Hit** | `[Z, X]` | **Hit** | `[Z, X]` (`Z:1, X:3`) |
| 6 | `W` | Miss (**Evicts `Z`**) | `[X, W]` | Miss (**Evicts `Z`**) | `[W, X]` (`W:1, X:3`) |

- **Totals (both policies)**: `[miss, miss, hit, miss, hit, miss]`, `hits = 2, misses = 4, evictions = 2, hitRatio = 0.3333`.
- **Longest survivor**: **`X`** survives all 6 steps under both policies—under LRU because every alternate request refreshes `X` to MRU before it ages out, and under LFU because `X` builds `freq = 3` while `Y`, `Z`, and `W` stay at `freq = 1`.

---

## 4. Workload Generators (`com.cachex.workloads`)

All generators accept a deterministic `seed` and instantiate a fresh `new Random(seed)` inside `generate()` so every policy receives the exact same sequence:
1. **`UniformWorkload`**: Independent uniform draws over `P0..P(U-1)` ($O(n)$).
2. **`ZipfianWorkload`**: Probability of rank $k \propto 1 / k^s$ (`skew = s`). Precomputes a normalized CDF ($O(U)$) and samples via `Arrays.binarySearch` ($O(n \log U)$). Models best-seller catalog skew.
3. **`RecencyBiasedWorkload`**: With probability $p$ (default `0.7`), repeats a key drawn uniformly from the last `window` requests (default `10`); otherwise draws uniformly from the catalog ($O(n)$). Models active user browsing bursts.
4. **`SequentialWorkload`**: Deterministic cyclic crawl `P0, P1, ..., P(U-1), P0...` ($O(n)$).
5. **`CustomWorkload`**: Immutable defensive copy of user-supplied keys.

---

## 5. Correctness Testing & Benchmark Methodology

### Verification (`67` JUnit 5 Tests)
- **Differential Oracle Testing (`FifoTest`, `LruTest`, `LfuTest`, `ConsistencyTest`)**: Every optimized policy is checked step-by-step (`hit/miss`, `getLastEvictedKey()`, `getCacheState()`, final `CacheStats`) against its $O(n)$ `LinkedList` reference implementation across random uniform, skewed, sequential, looping, and recent inputs over capacities `{0, 1, 2, 3, 5, 10, 25, 50}`.
- **Invariant Checks**: After every request, asserts `hits + misses == totalRequests`, `size <= capacity`, zero duplicate keys, evicted key absent from state, and `evictions == misses - size` (or `0` at capacity 0).
- **Faculty & Edge Checks**: Explicit assertions for capacity `0`/`1`/`-1`, `reset()`, null rejection, `put()` not mutating request counters, and all 3 faculty sequences.

### Benchmarking Harness (`BenchmarkRunner` & `cachex-jmh`)
- **Pre-generation & Verification**: Generates `String[]` before timing and runs `CorrectnessVerifier` before any measurement.
- **JVM Warm-up & Interleaving**: Runs un-timed warm-up passes for JIT compilation, resets caches before each timed pass, interleaves implementations (`A1 B1 ...`) to neutralize drift, and consumes `hits` into a `volatile long sink` to defeat dead-code elimination.
- **Robust Statistics**: Reports **median** (resilient to GC pauses/OS spikes), mean, min, max, sample standard deviation, and CV%.
- **Memory & JMH Cross-Check**: Measures retained heap (`Runtime` after `System.gc()` settling) and per-thread allocated bytes (`com.sun.management.ThreadMXBean`), cross-validated with forked OpenJDK JMH 1.37 `-prof gc` (`cachex-jmh`) where `gc.alloc.rate.norm` matches `ThreadMXBean` within **0.01 B/op**.

---

## 6. Viva / Interview Readiness Q&A

1. **Walk through how your $O(1)$ LRU uses a HashMap and doubly linked list for `get`/`put`/eviction.**
   - `HashMap<String, Node>` resolves any key to its `Node` in $O(1)$ avg. On `get` hit (or `put` update), `DoublyLinkedList.moveToLast(node)` unlinks `node` using `node.prev` and `node.next` and inserts it before the `tail` sentinel in $O(1)$. On a miss when `map.size() == capacity`, `list.removeFirst()` unlinks `head.next` (the LRU node) in $O(1)$, and `map.remove(lru.key)` deletes it from the map before inserting the new node at `tail.prev`.
2. **Explain how LFU tracks frequency in $O(1)$ without rescanning, and how ties are broken.**
   - `map` maps each key to its `DoublyLinkedList.Node` (which stores `value` and `freq`). `buckets` maps each active frequency `f` to a `DoublyLinkedList` maintaining insertion/access order inside that frequency. `minFreq` stores the lowest non-empty frequency. On access, `touch(node)` unlinks `node` from `buckets[f]` in $O(1)$ (removing `buckets[f]` and incrementing `minFreq` if `buckets[f]` became empty and `f == minFreq`) and moves the same `Node` object to `buckets[f+1]` with zero allocation. On eviction, `buckets.get(minFreq).removeFirst()` returns the oldest node in the lowest-frequency bucket—breaking frequency ties with **LRU**.
3. **Describe a real workload where LFU underperforms LRU.**
   - **Cache pollution / shifting working sets**: Items heavily accessed during an earlier flash sale build high frequency counts (`freq = 500`), pinning them in cache even after user traffic shifts to new items. New items enter at `freq = 1` and immediately evict each other. In our `RecencyBiased` benchmark (`500k` requests, `cap=100`), LFU drops to **28.37%** hit ratio while LRU achieves **73.05%** (**44.68 pp** gap).
4. **What is the trade-off of using `java.util.LinkedList` vs `ArrayDeque` in `FifoOptimized`, and `DoublyLinkedList` vs `LinkedHashSet` in `LfuOptimized`?**
   - In `FifoOptimized`, `LinkedList` keeps $O(1)$ `pollFirst`/`addLast` while allocating one internal node wrapper per insertion (`27.2 B/op` vs `ArrayDeque`'s `15.6 B/op`). Conversely, replacing `LinkedHashSet` with our shared `DoublyLinkedList` in `LfuOptimized` lets `touch(node)` move existing `Node` objects in-place without allocating `LinkedHashMap.Entry` wrappers—cutting `LfuOptimized` Zipfian allocation from `197.4 B/op` down to **`111.2 B/op`** and nearly halving latency (`135.0 → 73.9 ns/op`).
