package com.cachex.reference;

import com.cachex.algorithms.BaseCache;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public class FifoReference extends BaseCache {
    private static class Entry {
        final String key;
        Integer value;
        Entry(String key, Integer value) { this.key = key; this.value = value; }
    }

    private final List<Entry> entries = new ArrayList<>(); // index 0 = oldest

    public FifoReference(int capacity) { super("FIFO", capacity); }

    @Override
    public Integer get(String key) {
        Objects.requireNonNull(key, "key must not be null");
        lastEvictedKey = null;
        for (Entry e : entries) {                 // linear scan: O(n)
            if (e.key.equals(key)) { hits++; return e.value; }
        }
        misses++;
        return null;
    }

    @Override
    public void put(String key, Integer value) {
        Objects.requireNonNull(key, "key must not be null");
        Objects.requireNonNull(value, "value must not be null");
        lastEvictedKey = null;
        for (Entry e : entries) {                 // existing key: update only
            if (e.key.equals(key)) { e.value = value; return; }
        }
        if (capacity == 0) return;                // nothing can be stored
        if (entries.size() == capacity) {
            lastEvictedKey = entries.remove(0).key; // O(n) shift
            evictions++;
        }
        entries.add(new Entry(key, value));
    }

    @Override public void reset() { entries.clear(); resetCounters(); }

    @Override public List<String> getCacheState() {
        List<String> keys = new ArrayList<>();
        for (Entry e : entries) keys.add(e.key);
        return keys;                              // oldest -> newest
    }
}
