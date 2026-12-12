package com.cachex;

import com.cachex.algorithms.fifo.FifoOptimized;
import com.cachex.algorithms.lfu.LfuOptimized;
import com.cachex.algorithms.lru.LruOptimized;
import com.cachex.interfaces.CachePolicy;
import com.cachex.model.CacheStats;
import com.cachex.reference.FifoReference;
import com.cachex.reference.LfuReference;
import com.cachex.reference.LruReference;
import org.junit.jupiter.api.Test;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.function.IntFunction;
import static com.cachex.TestSupport.access;
import static org.junit.jupiter.api.Assertions.*;

class ConsistencyTest {
    private record Pair(String name, IntFunction<CachePolicy> reference,
                        IntFunction<CachePolicy> optimized) {}

    private static final List<Pair> PAIRS = List.of(
            new Pair("FIFO", FifoReference::new, FifoOptimized::new),
            new Pair("LRU",  LruReference::new,  LruOptimized::new),
            new Pair("LFU",  LfuReference::new,  LfuOptimized::new));

    private static final String[] KINDS = {"uniform", "skewed", "sequential", "loop", "recent"};
    private static final int[] CAPACITIES = {0, 1, 2, 3, 5, 10, 50};

    // 1. Reference and optimized must agree on every step
    @Test void referenceMatchesOptimizedEverywhere() {
        for (Pair p : PAIRS) {
            for (String kind : KINDS) {
                List<String> seq = TestSupport.sequence(kind, 3000, 7);
                for (int cap : CAPACITIES) {
                    CachePolicy ref = p.reference().apply(cap);
                    CachePolicy opt = p.optimized().apply(cap);
                    String where = p.name() + " " + kind + " cap=" + cap;
                    int step = 0;
                    for (String key : seq) {
                        String at = where + " step=" + step++;
                        assertEquals(access(ref, key), access(opt, key), at);
                        assertEquals(ref.getLastEvictedKey(), opt.getLastEvictedKey(), at);
                        assertEquals(ref.getCacheState(), opt.getCacheState(), at);
                    }
                    assertEquals(ref.getStats(), opt.getStats(), where);
                }
            }
        }
    }

    // 2. Rules every correct policy must obey, checked after every request
    @Test void invariantsHold() {
        for (Pair p : PAIRS) {
            for (IntFunction<CachePolicy> factory : List.of(p.reference(), p.optimized())) {
                for (String kind : KINDS) {
                    List<String> seq = TestSupport.sequence(kind, 2000, 13);
                    for (int cap : CAPACITIES) {
                        checkInvariants(factory.apply(cap), seq, p.name() + " " + kind + " cap=" + cap);
                    }
                }
            }
        }
    }

    private static void checkInvariants(CachePolicy c, List<String> seq, String label) {
        long prevEvictions = 0;
        int step = 0;
        for (String key : seq) {
            access(c, key);
            step++;
            CacheStats s = c.getStats();
            List<String> state = c.getCacheState();
            String at = label + " step=" + step;

            assertEquals(step, s.totalRequests(), at);
            assertEquals(s.totalRequests(), s.hits() + s.misses(), at);
            assertTrue(state.size() <= c.capacity(), at + " over capacity");
            assertEquals(state.size(), new HashSet<>(state).size(), at + " duplicate keys");

            String evicted = c.getLastEvictedKey();
            if (evicted != null) {
                assertFalse(state.contains(evicted), at + " evicted key still cached");
                assertEquals(prevEvictions + 1, s.evictions(), at);
            } else {
                assertEquals(prevEvictions, s.evictions(), at);
            }
            prevEvictions = s.evictions();
        }
        CacheStats s = c.getStats();
        long expected = c.capacity() == 0 ? 0 : s.misses() - c.getCacheState().size();
        assertEquals(expected, s.evictions(), label + " eviction count");
    }

    // 3. Same input, three policies, three different (hand-verified) answers
    @Test void sameSequenceDifferentPolicies() {
        List<String> seq = List.of("A", "B", "C", "A", "A", "D", "B");
        Map<String, long[]> expected = Map.of(      // {hits, misses, evictions}
                "FIFO", new long[]{3, 4, 1},
                "LRU",  new long[]{2, 5, 2},
                "LFU",  new long[]{2, 5, 2});
        for (Pair p : PAIRS) {
            for (IntFunction<CachePolicy> factory : List.of(p.reference(), p.optimized())) {
                CachePolicy c = factory.apply(3);
                for (String key : seq) access(c, key);
                long[] e = expected.get(p.name());
                assertEquals(e[0], c.getStats().hits(), p.name() + " hits");
                assertEquals(e[1], c.getStats().misses(), p.name() + " misses");
                assertEquals(e[2], c.getStats().evictions(), p.name() + " evictions");
            }
        }
    }

    // 4. reset() must return the cache to a true "fresh" state
    @Test void resetGivesIdenticalRerun() {
        List<String> seq = TestSupport.sequence("skewed", 2000, 11);
        for (Pair p : PAIRS) {
            for (IntFunction<CachePolicy> factory : List.of(p.reference(), p.optimized())) {
                CachePolicy c = factory.apply(10);
                for (String key : seq) access(c, key);
                CacheStats firstStats = c.getStats();
                List<String> firstState = c.getCacheState();

                c.reset();
                for (String key : seq) access(c, key);

                assertEquals(firstStats, c.getStats(), p.name());
                assertEquals(firstState, c.getCacheState(), p.name());
            }
        }
    }

    // 5. Null keys and values must be rejected consistently without changing state/counters
    @Test void nullKeysAndValuesAreRejected() {
        for (Pair p : PAIRS) {
            for (IntFunction<CachePolicy> f : List.of(p.reference(), p.optimized())) {
                CachePolicy c = f.apply(3);
                assertThrows(NullPointerException.class, () -> c.get(null), p.name());
                assertThrows(NullPointerException.class, () -> c.put(null, 1), p.name());
                assertThrows(NullPointerException.class, () -> c.put("A", null), p.name());
                assertEquals(0, c.getStats().totalRequests(), p.name());
                assertTrue(c.getCacheState().isEmpty(), p.name());
            }
        }
    }

    // 6. put() must never alter hit or miss counters
    @Test void putNeverChangesHitOrMissCounters() {
        for (Pair p : PAIRS) {
            for (IntFunction<CachePolicy> f : List.of(p.reference(), p.optimized())) {
                CachePolicy c = f.apply(2);
                c.put("A", 1); c.put("B", 2); c.put("A", 9); c.put("C", 3);
                CacheStats s = c.getStats();
                assertEquals(0, s.totalRequests(), p.name());
                assertEquals(0, s.hits(), p.name());
                assertEquals(0, s.misses(), p.name());
            }
        }
    }

    private static void assertTrace(
            List<IntFunction<CachePolicy>> factories,
            int capacity,
            List<String> seq,
            List<Boolean> expectedPattern,
            List<String> expectedEvictions,
            List<String> expectedFinalState) {
        for (IntFunction<CachePolicy> factory : factories) {
            CachePolicy c = factory.apply(capacity);
            List<Boolean> hits = new java.util.ArrayList<>();
            List<String> evictions = new java.util.ArrayList<>();
            for (String key : seq) {
                hits.add(access(c, key));
                if (c.getLastEvictedKey() != null) evictions.add(c.getLastEvictedKey());
            }
            assertEquals(expectedPattern, hits, c.name());
            assertEquals(expectedEvictions, evictions, c.name());
            assertEquals(expectedFinalState, c.getCacheState(), c.name());
        }
    }

    // 7. Faculty Example 1 (FIFO vs LRU Divergence): cap=2, [A, B, A, C]
    @Test void facultyExample1FifoVsLruDivergence() {
        List<String> seq = List.of("A", "B", "A", "C");
        List<Boolean> pattern = List.of(false, false, true, false); // [miss, miss, hit, miss]
        assertTrace(List.of(FifoReference::new, FifoOptimized::new), 2, seq,
                pattern, List.of("A"), List.of("B", "C"));
        assertTrace(List.of(LruReference::new, LruOptimized::new), 2, seq,
                pattern, List.of("B"), List.of("A", "C"));
    }

    // 8. Faculty Example 2 (LRU vs LFU Divergence): cap=2, [A, A, A, B, C, D]
    @Test void facultyExample2LruVsLfuDivergence() {
        List<String> seq = List.of("A", "A", "A", "B", "C", "D");
        List<Boolean> pattern = List.of(false, true, true, false, false, false);
        assertTrace(List.of(LruReference::new, LruOptimized::new), 2, seq,
                pattern, List.of("A", "B"), List.of("C", "D"));
        assertTrace(List.of(LfuReference::new, LfuOptimized::new), 2, seq,
                pattern, List.of("B", "C"), List.of("D", "A"));
    }

    // 9. Faculty Exercise Trace: cap=2, [X, Y, X, Z, X, W]
    @Test void facultyExerciseTrace() {
        List<String> seq = List.of("X", "Y", "X", "Z", "X", "W");
        List<Boolean> pattern = List.of(false, false, true, false, true, false);
        assertTrace(List.of(LruReference::new, LruOptimized::new), 2, seq,
                pattern, List.of("Y", "Z"), List.of("X", "W"));
        assertTrace(List.of(LfuReference::new, LfuOptimized::new), 2, seq,
                pattern, List.of("Y", "Z"), List.of("W", "X"));
    }
}
