package com.cachex.model;

public record CacheStats(String algorithm, int capacity,
        long totalRequests, long hits, long misses, long evictions) {
    public double hitRatio()  { return totalRequests == 0 ? 0 : (double) hits / totalRequests; }
    public double missRatio() { return totalRequests == 0 ? 0 : (double) misses / totalRequests; }
}
