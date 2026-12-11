package com.cachex.algorithms;

import com.cachex.interfaces.CachePolicy;
import com.cachex.model.CacheStats;

public abstract class BaseCache implements CachePolicy {
    private final String name;
    protected final int capacity;
    protected long hits, misses, evictions;
    protected String lastEvictedKey;

    protected BaseCache(String name, int capacity) {
        if (capacity < 0) throw new IllegalArgumentException("capacity must be >= 0");
        this.name = name;
        this.capacity = capacity;
    }

    @Override public String name() { return name; }
    @Override public int capacity() { return capacity; }
    @Override public String getLastEvictedKey() { return lastEvictedKey; }

    @Override public CacheStats getStats() {
        return new CacheStats(name, capacity, hits + misses, hits, misses, evictions);
    }

    protected void resetCounters() {
        hits = misses = evictions = 0;
        lastEvictedKey = null;
    }
}
