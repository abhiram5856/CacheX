package com.cachex.jmh;

import com.cachex.benchmarks.PolicyRegistry;
import com.cachex.interfaces.CachePolicy;
import com.cachex.workloads.ZipfianWorkload;
import org.openjdk.jmh.annotations.*;
import org.openjdk.jmh.infra.Blackhole;

import java.util.concurrent.TimeUnit;

/**
 * Forked JMH cross-check of CacheX policies on a 10,000-request Zipfian workload
 * (matching MEDIUM capacity=100 in BenchmarkMain), enabling -prof gc verification.
 */
@BenchmarkMode(Mode.AverageTime)
@OutputTimeUnit(TimeUnit.NANOSECONDS)
@State(Scope.Thread)
@Warmup(iterations = 3, time = 1, timeUnit = TimeUnit.SECONDS)
@Measurement(iterations = 5, time = 1, timeUnit = TimeUnit.SECONDS)
@Fork(1)
public class CacheBenchmark {

    @Param({"FIFO", "LRU", "LFU"})
    public String policy;

    @Param({"reference", "optimized"})
    public String implementation;

    @Param({"100"})
    public int capacity;

    private String[] requests;
    private CachePolicy cache;

    @Setup(Level.Trial)
    public void setup() {
        requests = new ZipfianWorkload(10_000, 1_000, 42L, 1.0).generate().toArray(new String[0]);
        cache = PolicyRegistry.get(policy, implementation).factory().apply(capacity);
    }

    @Benchmark
    @OperationsPerInvocation(10_000)
    public void zipfianWorkloadPass(Blackhole bh) {
        cache.reset();
        for (String key : requests) {
            Integer v = cache.get(key);
            if (v == null) {
                cache.put(key, 1);
            }
            bh.consume(v);
        }
        bh.consume(cache.getStats());
    }
}
