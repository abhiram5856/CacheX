package com.cachex;

import com.cachex.algorithms.lfu.LfuOptimized;
import com.cachex.interfaces.CachePolicy;
import com.cachex.model.CacheStats;
import com.cachex.reference.LfuReference;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Random;
import static org.junit.jupiter.api.Assertions.*;

class LfuTest {
    private static List<CachePolicy> both(int cap) {
        return List.of(new LfuReference(cap), new LfuOptimized(cap));
    }

    private static boolean access(CachePolicy c, String key) {
        if (c.get(key) != null) return true;
        c.put(key, key.hashCode());
        return false;
    }

    private static void run(CachePolicy c, String... keys) {
        for (String k : keys) access(c, k);
    }

    @Test void emptySequence() {
        for (CachePolicy c : both(3)) {
            assertEquals(0, c.getStats().totalRequests());
            assertEquals(0.0, c.getStats().hitRatio());
            assertTrue(c.getCacheState().isEmpty());
        }
    }

    @Test void capacityZero() {
        for (CachePolicy c : both(0)) {
            run(c, "A", "A", "B");
            assertEquals(3, c.getStats().misses());
            assertEquals(0, c.getStats().evictions());
            assertTrue(c.getCacheState().isEmpty());
        }
    }

    @Test void capacityOne() {
        for (CachePolicy c : both(1)) {
            run(c, "A", "A", "B", "A");
            CacheStats s = c.getStats();
            assertEquals(1, s.hits());
            assertEquals(3, s.misses());
            assertEquals(2, s.evictions());
        }
    }

    @Test void lowestFrequencyIsEvicted() {
        for (CachePolicy c : both(2)) {
            run(c, "A", "A", "B", "C");                 // A has freq 2, B has freq 1
            assertEquals("B", c.getLastEvictedKey());
            assertEquals(List.of("C", "A"), c.getCacheState());
        }
    }

    @Test void frequencyTieEvictsLeastRecentlyUsed() {
        for (CachePolicy c : both(2)) {
            run(c, "A", "B", "A", "B", "C");            // A and B both freq 2, A used earlier
            assertEquals("A", c.getLastEvictedKey());
            assertEquals(List.of("C", "B"), c.getCacheState());
        }
    }

    @Test void repeatedRequests() {
        for (CachePolicy c : both(3)) {
            run(c, "X", "X", "X", "X", "X");
            assertEquals(4, c.getStats().hits());
            assertEquals(1, c.getStats().misses());
        }
    }

    @Test void allUniqueRequests() {
        for (CachePolicy c : both(3)) {
            for (int i = 0; i < 10; i++) access(c, "K" + i);
            assertEquals(10, c.getStats().misses());
            assertEquals(7, c.getStats().evictions());
            assertEquals(List.of("K7", "K8", "K9"), c.getCacheState());
        }
    }

    @Test void repeatedEvictions() {
        for (CachePolicy c : both(2)) {
            run(c, "A", "A", "B", "C", "D");            // B evicted, then C evicted
            assertEquals(2, c.getStats().evictions());
            assertEquals("C", c.getLastEvictedKey());
            assertEquals(List.of("D", "A"), c.getCacheState());
        }
    }

    @Test void updateExistingKeyIncreasesFrequency() {
        for (CachePolicy c : both(2)) {
            c.put("A", 1); c.put("B", 2);
            c.put("A", 99);                             // A freq 2
            c.put("C", 3);                              // evicts B (freq 1)
            assertEquals("B", c.getLastEvictedKey());
            assertEquals(List.of("C", "A"), c.getCacheState());
            assertEquals(99, c.get("A"));
        }
    }

    @Test void invalidCapacity() {
        assertThrows(IllegalArgumentException.class, () -> new LfuReference(-1));
        assertThrows(IllegalArgumentException.class, () -> new LfuOptimized(-1));
    }

    @Test void resetClearsEverything() {
        for (CachePolicy c : both(2)) {
            run(c, "A", "A", "B", "C");
            c.reset();
            assertEquals(0, c.getStats().totalRequests());
            assertEquals(0, c.getStats().evictions());
            assertTrue(c.getCacheState().isEmpty());
            assertNull(c.getLastEvictedKey());
            run(c, "Z");                                // works normally after reset
            assertEquals(List.of("Z"), c.getCacheState());
        }
    }

    @Test void referenceMatchesOptimizedOnRandomInput() {
        for (boolean skewed : new boolean[]{false, true}) {
            for (int cap : new int[]{0, 1, 2, 5, 10, 25}) {
                CachePolicy ref = new LfuReference(cap), opt = new LfuOptimized(cap);
                Random rnd = new Random(42);            // fixed seed
                for (int i = 0; i < 5000; i++) {
                    int id = skewed ? rnd.nextInt(rnd.nextInt(50) + 1) : rnd.nextInt(50);
                    String key = "K" + id;
                    String where = "skewed=" + skewed + " cap=" + cap + " step=" + i;
                    assertEquals(access(ref, key), access(opt, key), where);
                    assertEquals(ref.getLastEvictedKey(), opt.getLastEvictedKey(), where);
                    assertEquals(ref.getCacheState(), opt.getCacheState(), where);
                }
                assertEquals(ref.getStats(), opt.getStats());
            }
        }
    }
}
