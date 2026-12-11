package com.cachex.simulation;

import com.cachex.algorithms.fifo.FifoOptimized;
import com.cachex.algorithms.lfu.LfuOptimized;
import com.cachex.algorithms.lru.LruOptimized;
import com.cachex.interfaces.CachePolicy;
import com.cachex.model.CacheStats;
import com.cachex.workloads.*;
import java.util.List;
import java.util.function.IntFunction;

public class WorkloadDemo {
    public static void main(String[] args) {
        int requests = 10_000, universe = 1_000, capacity = 100;
        long seed = 42;

        List<WorkloadGenerator> workloads = List.of(
                new UniformWorkload(requests, universe, seed),
                new ZipfianWorkload(requests, universe, seed, 1.0),
                new RecencyBiasedWorkload(requests, universe, seed, 0.7, 10),
                new SequentialWorkload(requests, universe));

        List<IntFunction<CachePolicy>> policies =
                List.of(FifoOptimized::new, LruOptimized::new, LfuOptimized::new);

        for (WorkloadGenerator w : workloads) {
            List<String> sequence = w.generate();            // generated once, shared by all policies
            System.out.println(w.description() + ", capacity=" + capacity);
            for (IntFunction<CachePolicy> factory : policies) {
                CachePolicy cache = factory.apply(capacity);
                for (String key : sequence) {
                    if (cache.get(key) == null) cache.put(key, 1);
                }
                CacheStats s = cache.getStats();
                System.out.printf("  %-5s hits=%d misses=%d evictions=%d hitRatio=%.4f%n",
                        s.algorithm(), s.hits(), s.misses(), s.evictions(), s.hitRatio());
            }
        }
    }
}
