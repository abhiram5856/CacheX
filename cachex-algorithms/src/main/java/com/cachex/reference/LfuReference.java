package com.cachex.reference;

import com.cachex.algorithms.BaseCache;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedList;
import java.util.List;
import java.util.Objects;

public class LfuReference extends BaseCache {
    private static class Entry {
        final String key;
        Integer value;
        int freq = 1;
        long lastUsed;                       // logical clock for tie-breaking
        Entry(String key, Integer value) { this.key = key; this.value = value; }
    }

    private final LinkedList<Entry> entries = new LinkedList<>();
    private long clock = 0;

    public LfuReference(int capacity) { super("LFU", capacity); }

    private Entry find(String key) {         // O(n) scan
        for (Entry e : entries) if (e.key.equals(key)) return e;
        return null;
    }

    @Override
    public Integer get(String key) {
        Objects.requireNonNull(key, "key must not be null");
        lastEvictedKey = null;
        Entry e = find(key);
        if (e == null) { misses++; return null; }
        hits++;
        e.freq++;
        e.lastUsed = ++clock;
        return e.value;
    }

    @Override
    public void put(String key, Integer value) {
        Objects.requireNonNull(key, "key must not be null");
        Objects.requireNonNull(value, "value must not be null");
        lastEvictedKey = null;
        Entry e = find(key);
        if (e != null) {                      // update counts as a use
            e.value = value;
            e.freq++;
            e.lastUsed = ++clock;
            return;
        }
        if (capacity == 0) return;
        if (entries.size() == capacity) {
            Entry victim = entries.getFirst(); // scan for lowest freq, then oldest use
            for (Entry c : entries) {
                if (c.freq < victim.freq
                        || (c.freq == victim.freq && c.lastUsed < victim.lastUsed)) {
                    victim = c;
                }
            }
            entries.remove(victim);
            lastEvictedKey = victim.key;
            evictions++;
        }
        Entry fresh = new Entry(key, value);
        fresh.lastUsed = ++clock;
        entries.addLast(fresh);
    }

    @Override public void reset() { entries.clear(); clock = 0; resetCounters(); }

    @Override public List<String> getCacheState() {
        List<Entry> sorted = new ArrayList<>(entries);
        sorted.sort(Comparator.comparingInt((Entry e) -> e.freq)
                              .thenComparingLong(e -> e.lastUsed));
        List<String> keys = new ArrayList<>();
        for (Entry e : sorted) keys.add(e.key);
        return keys;                          // next victim first
    }
}
