package com.cachex.algorithms.fifo;

import com.cachex.algorithms.BaseCache;
import java.util.*;

public class FifoOptimized extends BaseCache {
    private final Map<String, Integer> map = new HashMap<>();
    private final ArrayDeque<String> queue = new ArrayDeque<>(); // front = oldest

    public FifoOptimized(int capacity) { super("FIFO", capacity); }

    @Override
    public Integer get(String key) {
        Objects.requireNonNull(key, "key must not be null");
        lastEvictedKey = null;
        Integer v = map.get(key);                 // O(1) average
        if (v == null) { misses++; return null; }
        hits++;                                   // FIFO: no reordering on hit
        return v;
    }

    @Override
    public void put(String key, Integer value) {
        Objects.requireNonNull(key, "key must not be null");
        Objects.requireNonNull(value, "value must not be null");
        lastEvictedKey = null;
        if (map.containsKey(key)) { map.put(key, value); return; }
        if (capacity == 0) return;
        if (map.size() == capacity) {
            String oldest = queue.pollFirst();    // O(1)
            map.remove(oldest);
            lastEvictedKey = oldest;
            evictions++;
        }
        map.put(key, value);
        queue.addLast(key);
    }

    @Override public void reset() { map.clear(); queue.clear(); resetCounters(); }

    @Override public List<String> getCacheState() { return new ArrayList<>(queue); }
}
