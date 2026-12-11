package com.cachex.benchmarks;

import com.cachex.algorithms.fifo.FifoOptimized;
import com.cachex.algorithms.lfu.LfuOptimized;
import com.cachex.algorithms.lru.LruOptimized;
import com.cachex.interfaces.CachePolicy;
import com.cachex.reference.FifoReference;
import com.cachex.reference.LfuReference;
import com.cachex.reference.LruReference;
import java.util.List;
import java.util.function.IntFunction;

public final class PolicyRegistry {
    private PolicyRegistry() {}

    public record Entry(String policy, String implementation, IntFunction<CachePolicy> factory) {}

    public static final List<String> POLICIES = List.of("FIFO", "LRU", "LFU");

    public static List<Entry> all() {
        return List.of(
                new Entry("FIFO", "reference", FifoReference::new),
                new Entry("FIFO", "optimized", FifoOptimized::new),
                new Entry("LRU", "reference", LruReference::new),
                new Entry("LRU", "optimized", LruOptimized::new),
                new Entry("LFU", "reference", LfuReference::new),
                new Entry("LFU", "optimized", LfuOptimized::new));
    }

    public static Entry get(String policy, String implementation) {
        for (Entry e : all())
            if (e.policy().equals(policy) && e.implementation().equals(implementation)) return e;
        throw new IllegalArgumentException("unknown policy " + policy + "/" + implementation);
    }
}
