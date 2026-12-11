package com.cachex.reference;

import com.cachex.algorithms.BaseCache;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public class LruReference extends BaseCache {
    private static class Entry {
        final String key;
        Integer value;
        Entry(String key, Integer value) { this.key = key; this.value = value; }
    }

    private final List<Entry> entries = new ArrayList<>(); // index 0 = least recently used

    public LruReference(int capacity) { super("LRU", capacity); }

    @Override
    public Integer get(String key) {
        Objects.requireNonNull(key, "key must not be null");
        lastEvictedKey = null;
        for (int i = 0; i < entries.size(); i++) {      // O(n) scan
            Entry e = entries.get(i);
            if (e.key.equals(key)) {
                entries.remove(i);                      // O(n) shift
                entries.add(e);                         // now most recently used
                hits++;
                return e.value;
            }
        }
        misses++;
        return null;
    }

    @Override
    public void put(String key, Integer value) {
        Objects.requireNonNull(key, "key must not be null");
        Objects.requireNonNull(value, "value must not be null");
        lastEvictedKey = null;
        for (int i = 0; i < entries.size(); i++) {
            Entry e = entries.get(i);
            if (e.key.equals(key)) {                    // update counts as a use
                e.value = value;
                entries.remove(i);
                entries.add(e);
                return;
            }
        }
        if (capacity == 0) return;
        if (entries.size() == capacity) {
            lastEvictedKey = entries.remove(0).key;     // least recently used
            evictions++;
        }
        entries.add(new Entry(key, value));
    }

    @Override public void reset() { entries.clear(); resetCounters(); }

    @Override public List<String> getCacheState() {
        List<String> keys = new ArrayList<>();
        for (Entry e : entries) keys.add(e.key);
        return keys;                                    // LRU -> MRU
    }
}
