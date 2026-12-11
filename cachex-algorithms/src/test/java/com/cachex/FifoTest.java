package com.cachex;

import com.cachex.algorithms.fifo.FifoOptimized;
import com.cachex.interfaces.CachePolicy;
import com.cachex.model.CacheStats;
import com.cachex.reference.FifoReference;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Random;
import static org.junit.jupiter.api.Assertions.*;

class FifoTest {
    private static List<CachePolicy> both(int cap) {
        return List.of(new FifoReference(cap), new FifoOptimized(cap));
    }

    // cache-aside: get, and on a miss put
    private static boolean access(CachePolicy c, String key) {
        if (c.get(key) != null) return true;
        c.put(key, key.hashCode());
        return false;
    }

    @Test void emptySequence() {
        for (CachePolicy c : both(3)) {
            CacheStats s = c.getStats();
            assertEquals(0, s.totalRequests());
            assertEquals(0.0, s.hitRatio());
            assertTrue(c.getCacheState().isEmpty());
        }
    }

    @Test void capacityZero() {
        for (CachePolicy c : both(0)) {
            for (String k : new String[]{"A", "A", "B"}) assertFalse(access(c, k));
            assertEquals(3, c.getStats().misses());
            assertEquals(0, c.getStats().evictions());
            assertTrue(c.getCacheState().isEmpty());
        }
    }

    @Test void capacityOne() {
        for (CachePolicy c : both(1)) {
            for (String k : new String[]{"A", "A", "B", "A"}) access(c, k);
            CacheStats s = c.getStats();
            assertEquals(1, s.hits());
            assertEquals(3, s.misses());
            assertEquals(2, s.evictions());
        }
    }

    @Test void hitDoesNotRefreshOrder() {
        for (CachePolicy c : both(2)) {
            for (String k : new String[]{"A", "B", "A", "C"}) access(c, k);
            assertEquals("A", c.getLastEvictedKey());     // A is oldest even though just hit
            assertEquals(List.of("B", "C"), c.getCacheState());
        }
    }

    @Test void repeatedRequests() {
        for (CachePolicy c : both(3)) {
            for (int i = 0; i < 5; i++) access(c, "X");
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

    @Test void updateExistingKeyDoesNotEvict() {
        for (CachePolicy c : both(2)) {
            c.put("A", 1); c.put("B", 2); c.put("A", 99);
            assertEquals(99, c.get("A"));
            assertEquals(0, c.getStats().evictions());
            assertEquals(List.of("A", "B"), c.getCacheState());
        }
    }

    @Test void invalidCapacity() {
        assertThrows(IllegalArgumentException.class, () -> new FifoReference(-1));
        assertThrows(IllegalArgumentException.class, () -> new FifoOptimized(-1));
    }

    @Test void resetClearsEverything() {
        for (CachePolicy c : both(2)) {
            access(c, "A"); access(c, "B"); access(c, "C");
            c.reset();
            assertEquals(0, c.getStats().totalRequests());
            assertEquals(0, c.getStats().evictions());
            assertTrue(c.getCacheState().isEmpty());
            assertNull(c.getLastEvictedKey());
        }
    }

    @Test void referenceMatchesOptimizedOnRandomInput() {
        CachePolicy ref = new FifoReference(10), opt = new FifoOptimized(10);
        Random rnd = new Random(42);                       // fixed seed
        for (int i = 0; i < 5000; i++) {
            String key = "K" + rnd.nextInt(50);
            assertEquals(access(ref, key), access(opt, key), "hit/miss differs at step " + i);
            assertEquals(ref.getLastEvictedKey(), opt.getLastEvictedKey(), "evicted differs at step " + i);
            assertEquals(ref.getCacheState(), opt.getCacheState(), "state differs at step " + i);
        }
        assertEquals(ref.getStats(), opt.getStats());      // records compare by value
    }
}
