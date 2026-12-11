package com.cachex.algorithms.lfu;

import com.cachex.algorithms.BaseCache;
import java.util.*;

public class LfuOptimized extends BaseCache {
    private static class Entry {
        Integer value;
        int freq = 1;
        Entry(Integer value) { this.value = value; }
    }

    private final Map<String, Entry> map = new HashMap<>();
    private final Map<Integer, LinkedHashSet<String>> buckets = new HashMap<>();
    private int minFreq = 0;

    public LfuOptimized(int capacity) { super("LFU", capacity); }

    @Override
    public Integer get(String key) {
        Objects.requireNonNull(key, "key must not be null");
        lastEvictedKey = null;
        Entry e = map.get(key);
        if (e == null) { misses++; return null; }
        hits++;
        touch(key, e);
        return e.value;
    }

    @Override
    public void put(String key, Integer value) {
        Objects.requireNonNull(key, "key must not be null");
        Objects.requireNonNull(value, "value must not be null");
        lastEvictedKey = null;
        Entry e = map.get(key);
        if (e != null) {                      // update counts as a use
            e.value = value;
            touch(key, e);
            return;
        }
        if (capacity == 0) return;
        if (map.size() == capacity) evict();
        map.put(key, new Entry(value));
        buckets.computeIfAbsent(1, f -> new LinkedHashSet<>()).add(key);
        minFreq = 1;                          // a new key always has the lowest freq
    }

    // move key from bucket f to bucket f+1
    private void touch(String key, Entry e) {
        LinkedHashSet<String> old = buckets.get(e.freq);
        old.remove(key);
        if (old.isEmpty()) {
            buckets.remove(e.freq);
            if (minFreq == e.freq) minFreq++; // our key now lives in freq+1
        }
        e.freq++;
        buckets.computeIfAbsent(e.freq, f -> new LinkedHashSet<>()).add(key);
    }

    private void evict() {
        LinkedHashSet<String> bucket = buckets.get(minFreq);
        String victim = bucket.iterator().next();   // oldest in the lowest bucket
        bucket.remove(victim);
        if (bucket.isEmpty()) buckets.remove(minFreq);
        map.remove(victim);
        lastEvictedKey = victim;
        evictions++;
    }

    @Override public void reset() {
        map.clear(); buckets.clear(); minFreq = 0; resetCounters();
    }

    @Override public List<String> getCacheState() {   // reporting only, not a hot path
        List<Integer> freqs = new ArrayList<>(buckets.keySet());
        Collections.sort(freqs);
        List<String> keys = new ArrayList<>();
        for (int f : freqs) keys.addAll(buckets.get(f));
        return keys;                                   // next victim first
    }
}
