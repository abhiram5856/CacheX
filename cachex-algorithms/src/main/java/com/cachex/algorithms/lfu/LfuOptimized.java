package com.cachex.algorithms.lfu;

import com.cachex.algorithms.BaseCache;
import com.cachex.algorithms.lru.DoublyLinkedList;
import com.cachex.algorithms.lru.DoublyLinkedList.Node;
import java.util.*;

public class LfuOptimized extends BaseCache {
    private final Map<String, Node> map = new HashMap<>();
    private final Map<Integer, DoublyLinkedList> buckets = new HashMap<>();
    private int minFreq = 0;

    public LfuOptimized(int capacity) { super("LFU", capacity); }

    @Override
    public Integer get(String key) {
        Objects.requireNonNull(key, "key must not be null");
        lastEvictedKey = null;
        Node n = map.get(key);
        if (n == null) { misses++; return null; }
        hits++;
        touch(n);
        return n.value;
    }

    @Override
    public void put(String key, Integer value) {
        Objects.requireNonNull(key, "key must not be null");
        Objects.requireNonNull(value, "value must not be null");
        lastEvictedKey = null;
        Node n = map.get(key);
        if (n != null) {                      // update counts as a use
            n.value = value;
            touch(n);
            return;
        }
        if (capacity == 0) return;
        if (map.size() == capacity) evict();
        Node fresh = new Node(key, value);
        map.put(key, fresh);
        buckets.computeIfAbsent(1, f -> new DoublyLinkedList()).addLast(fresh);
        minFreq = 1;                          // a new key always has the lowest freq
    }

    // move node from bucket f to bucket f+1 in O(1) without allocating a new node
    private void touch(Node n) {
        DoublyLinkedList old = buckets.get(n.freq);
        old.remove(n);
        if (old.isEmpty()) {
            buckets.remove(n.freq);
            if (minFreq == n.freq) minFreq++; // our node now lives in freq+1
        }
        n.freq++;
        buckets.computeIfAbsent(n.freq, f -> new DoublyLinkedList()).addLast(n);
    }

    private void evict() {
        DoublyLinkedList bucket = buckets.get(minFreq);
        Node victim = bucket.removeFirst();   // oldest in the lowest bucket (LRU tie-break)
        if (bucket.isEmpty()) buckets.remove(minFreq);
        map.remove(victim.key);
        lastEvictedKey = victim.key;
        evictions++;
    }

    @Override public void reset() {
        map.clear(); buckets.clear(); minFreq = 0; resetCounters();
    }

    @Override public List<String> getCacheState() {   // reporting only, not a hot path
        List<Integer> freqs = new ArrayList<>(buckets.keySet());
        Collections.sort(freqs);
        List<String> keys = new ArrayList<>();
        for (int f : freqs) keys.addAll(buckets.get(f).keys());
        return keys;                                   // next victim first
    }
}
