package com.cachex.interfaces;

import com.cachex.model.CacheStats;
import java.util.List;

public interface CachePolicy {
    String name();
    int capacity();
    Integer get(String key);
    void put(String key, Integer value);
    void reset();
    CacheStats getStats();
    List<String> getCacheState();
    String getLastEvictedKey();
}
