package com.cachex.cli;

import com.cachex.benchmarks.*;
import com.cachex.interfaces.CachePolicy;
import com.cachex.model.CacheStats;
import com.cachex.simulation.SimulationResult;
import com.cachex.simulation.SimulationRunner;
import com.cachex.workloads.*;
import java.util.*;
import java.util.function.IntFunction;

final class CommandHandler {
    static final int MAX_STEP_REQUESTS = 50_000;
    static final int MAX_WORKLOAD_REQUESTS = 1_000_000;

    Map<String, Object> handle(Request r) {
        if (r.command == null) throw new IllegalArgumentException("'command' is required");
        switch (r.command) {
            case "simulate":  return simulate(r);
            case "compare":   return compare(r);
            case "workload":  return workload(r);
            case "benchmark": return benchmark(r);
            default:
                throw new IllegalArgumentException("unknown command '" + r.command
                        + "' (use simulate, compare, workload or benchmark)");
        }
    }

    private Map<String, Object> simulate(Request r) {
        List<String> requests = requireRequests(r);
        boolean steps = wantSteps(r, requests);
        return simulateOne(policyName(r.algorithm), implName(r.implementation),
                requireCapacity(r), requests, steps);
    }

    private Map<String, Object> compare(Request r) {
        List<String> requests = requireRequests(r);
        boolean steps = wantSteps(r, requests);
        int capacity = requireCapacity(r);
        String impl = implName(r.implementation);
        List<String> algorithms = (r.algorithms == null || r.algorithms.isEmpty())
                ? PolicyRegistry.POLICIES
                : r.algorithms.stream().map(CommandHandler::policyName).toList();
        List<Map<String, Object>> results = new ArrayList<>();
        for (String a : algorithms) results.add(simulateOne(a, impl, capacity, requests, steps));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("capacity", capacity);
        out.put("implementation", impl);
        out.put("totalRequests", requests.size());
        out.put("results", results);
        return out;
    }

    private Map<String, Object> workload(Request r) {
        if (r.type == null) throw new IllegalArgumentException("'type' is required (uniform, zipfian, recency, sequential)");
        if (r.numRequests == null) throw new IllegalArgumentException("'numRequests' is required");
        if (r.universeSize == null) throw new IllegalArgumentException("'universeSize' is required");
        if (r.numRequests > MAX_WORKLOAD_REQUESTS)
            throw new IllegalArgumentException("numRequests must be at most " + MAX_WORKLOAD_REQUESTS);
        int n = r.numRequests, u = r.universeSize;
        long seed = r.seed == null ? 42 : r.seed;
        WorkloadGenerator g;
        switch (r.type.toLowerCase(Locale.ROOT)) {
            case "uniform":    g = new UniformWorkload(n, u, seed); break;
            case "zipfian":    g = new ZipfianWorkload(n, u, seed, r.skew == null ? 1.0 : r.skew); break;
            case "recency":    g = new RecencyBiasedWorkload(n, u, seed,
                                    r.repeatProbability == null ? 0.7 : r.repeatProbability,
                                    r.window == null ? 10 : r.window); break;
            case "sequential": g = new SequentialWorkload(n, u); break;
            default: throw new IllegalArgumentException("unknown workload type '" + r.type + "'");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("description", g.description());
        out.put("requests", g.generate());
        return out;
    }

    private Map<String, Object> benchmark(Request r) {
        BenchmarkConfig cfg = new BenchmarkConfig(
                r.warmupRuns == null ? 5 : r.warmupRuns,
                r.measuredRuns == null ? 15 : r.measuredRuns,
                r.memoryRuns == null ? 5 : r.memoryRuns,
                r.capacity == null ? 100 : r.capacity,
                r.universeSize == null ? 1000 : r.universeSize,
                Integer.MAX_VALUE);
        long seed = r.seed == null ? 42 : r.seed;
        Map<String, IntFunction<WorkloadGenerator>> available =
                StandardWorkloads.create(cfg.universeSize(), seed);
        List<String> datasets = (r.datasets == null || r.datasets.isEmpty()) ? List.of("SMALL") : r.datasets;
        List<String> workloads = (r.workloads == null || r.workloads.isEmpty())
                ? new ArrayList<>(available.keySet()) : r.workloads;

        BenchmarkRunner runner = new BenchmarkRunner(cfg);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (String d : datasets) {
            Dataset ds;
            try {
                ds = Dataset.valueOf(d.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                throw new IllegalArgumentException("unknown dataset '" + d + "' (use SMALL, MEDIUM, LARGE, STRESS)");
            }
            for (String w : workloads) {
                IntFunction<WorkloadGenerator> factory = available.get(w.trim().toLowerCase(Locale.ROOT));
                if (factory == null)
                    throw new IllegalArgumentException("unknown workload '" + w + "' (use " + available.keySet() + ")");
                for (BenchmarkResult br : runner.run(ds, factory)) rows.add(ReportWriter.toMap(br));
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("results", rows);
        return out;
    }

    // ---- helpers ----

    private static Map<String, Object> simulateOne(String algorithm, String impl, int capacity,
                                                   List<String> requests, boolean includeSteps) {
        CachePolicy cache = PolicyRegistry.get(algorithm, impl).factory().apply(capacity);
        SimulationResult res = SimulationRunner.run(cache, requests, includeSteps);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("algorithm", algorithm);
        out.put("implementation", impl);
        out.put("capacity", capacity);
        out.put("stats", statsMap(res.stats()));
        out.put("steps", res.steps());
        return out;
    }

    private static Map<String, Object> statsMap(CacheStats s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalRequests", s.totalRequests());
        m.put("hits", s.hits());
        m.put("misses", s.misses());
        m.put("evictions", s.evictions());
        m.put("hitRatio", s.hitRatio());
        m.put("missRatio", s.missRatio());
        return m;
    }

    private static List<String> requireRequests(Request r) {
        if (r.requests == null) throw new IllegalArgumentException("'requests' is required (array of strings)");
        for (String s : r.requests)
            if (s == null) throw new IllegalArgumentException("'requests' must not contain null");
        return r.requests;
    }

    private static int requireCapacity(Request r) {
        if (r.capacity == null) throw new IllegalArgumentException("'capacity' is required");
        return r.capacity;                      // negative values are rejected by the cache itself
    }

    private static boolean wantSteps(Request r, List<String> requests) {
        boolean steps = r.includeSteps == null || r.includeSteps;
        if (steps && requests.size() > MAX_STEP_REQUESTS)
            throw new IllegalArgumentException("too many requests (" + requests.size()
                    + ") for a step trace: send at most " + MAX_STEP_REQUESTS
                    + " or set includeSteps to false");
        return steps;
    }

    private static String policyName(String s) {
        if (s == null) throw new IllegalArgumentException("'algorithm' is required (FIFO, LRU or LFU)");
        String p = s.trim().toUpperCase(Locale.ROOT);
        if (!PolicyRegistry.POLICIES.contains(p))
            throw new IllegalArgumentException("unknown algorithm '" + s + "' (use FIFO, LRU or LFU)");
        return p;
    }

    private static String implName(String s) {
        if (s == null) return "optimized";
        String i = s.trim().toLowerCase(Locale.ROOT);
        if (!i.equals("reference") && !i.equals("optimized"))
            throw new IllegalArgumentException("unknown implementation '" + s + "' (use reference or optimized)");
        return i;
    }
}
