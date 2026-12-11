package com.cachex;

import com.cachex.algorithms.lru.LruOptimized;
import com.cachex.interfaces.CachePolicy;
import com.cachex.model.CacheStats;
import com.cachex.reference.LruReference;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Random;
import static org.junit.jupiter.api.Assertions.*;

class LruTest {
    private static List<CachePolicy> both(int cap) {
        return List.of(new LruReference(cap), new LruOptimized(cap));
    }

    private static boolean access(CachePolicy c, String key) {
        if (c.get(key) != null) return true;
        c.put(key, key.hashCode());
        return false;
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

    @Test void hitRefreshesRecency() {
        for (CachePolicy c : both(2)) {
            for (String k : new String[]{"A", "B", "A", "C"}) access(c, k);
            assertEquals("B", c.getLastEvictedKey());     // FIFO would evict A here
            assertEquals(List.of("A", "C"), c.getCacheState());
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

    @Test void updateExistingKeyRefreshesRecency() {
        for (CachePolicy c : both(2)) {
            c.put("A", 1); c.put("B", 2);
            c.put("A", 99);                               // A becomes most recent
            c.put("C", 3);                                // so B is evicted
            assertEquals("B", c.getLastEvictedKey());
            assertEquals(List.of("A", "C"), c.getCacheState());
            assertEquals(99, c.get("A"));
        }
    }

    @Test void invalidCapacity() {
        assertThrows(IllegalArgumentException.class, () -> new LruReference(-1));
        assertThrows(IllegalArgumentException.class, () -> new LruOptimized(-1));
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
        for (int cap : new int[]{0, 1, 2, 5, 10, 25}) {
            CachePolicy ref = new LruReference(cap), opt = new LruOptimized(cap);
            Random rnd = new Random(42);                  // fixed seed
            for (int i = 0; i < 5000; i++) {
                String key = "K" + rnd.nextInt(50);
                assertEquals(access(ref, key), access(opt, key), "cap " + cap + " step " + i);
                assertEquals(ref.getLastEvictedKey(), opt.getLastEvictedKey(), "cap " + cap + " step " + i);
                assertEquals(ref.getCacheState(), opt.getCacheState(), "cap " + cap + " step " + i);
            }
            assertEquals(ref.getStats(), opt.getStats());
        }
    }
}
