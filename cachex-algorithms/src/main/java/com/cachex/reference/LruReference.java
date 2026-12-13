package com.cachex.reference;

import com.cachex.algorithms.BaseCache;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedList;
import java.util.List;
import java.util.Objects;

public class LruReference extends BaseCache {
    private static class Entry {
        final String key;
        Integer value;
        Entry(String key, Integer value) { this.key = key; this.value = value; }
    }

    private final LinkedList<Entry> entries = new LinkedList<>(); // head = least recently used

    public LruReference(int capacity) { super("LRU", capacity); }

    @Override
    public Integer get(String key) {
        Objects.requireNonNull(key, "key must not be null");
        lastEvictedKey = null;
        for (Iterator<Entry> it = entries.iterator(); it.hasNext(); ) { // O(n) scan
            Entry e = it.next();
            if (e.key.equals(key)) {
                it.remove();                            // O(1) at iterator position
                entries.addLast(e);                     // now most recently used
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
        for (Iterator<Entry> it = entries.iterator(); it.hasNext(); ) {
            Entry e = it.next();
            if (e.key.equals(key)) {                    // update counts as a use
                e.value = value;
                it.remove();
                entries.addLast(e);
                return;
            }
        }
        if (capacity == 0) return;
        if (entries.size() == capacity) {
            lastEvictedKey = entries.removeFirst().key; // least recently used
            evictions++;
        }
        entries.addLast(new Entry(key, value));
    }

    @Override public void reset() { entries.clear(); resetCounters(); }

    @Override public List<String> getCacheState() {
        List<String> keys = new ArrayList<>();
        for (Entry e : entries) keys.add(e.key);
        return keys;                                    // LRU -> MRU
    }
}
