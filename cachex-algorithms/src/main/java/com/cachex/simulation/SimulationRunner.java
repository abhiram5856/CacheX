package com.cachex.simulation;

import com.cachex.interfaces.CachePolicy;
import com.cachex.model.StepRecord;
import java.util.ArrayList;
import java.util.List;

public final class SimulationRunner {
    private SimulationRunner() {}

    // cache-aside: get; on a miss, "load from database" = put
    public static SimulationResult run(CachePolicy cache, List<String> requests, boolean includeSteps) {
        cache.reset();
        List<StepRecord> steps = new ArrayList<>();
        int step = 0;
        for (String key : requests) {
            step++;
            boolean hit = cache.get(key) != null;
            if (!hit) cache.put(key, 1);
            if (includeSteps) {
                steps.add(new StepRecord(step, key, hit, cache.getLastEvictedKey(), cache.getCacheState()));
            }
        }
        return new SimulationResult(cache.getStats(), steps);
    }
}
