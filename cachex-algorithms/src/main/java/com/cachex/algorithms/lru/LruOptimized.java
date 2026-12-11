package com.cachex.algorithms.lru;

import com.cachex.algorithms.BaseCache;
import com.cachex.algorithms.lru.DoublyLinkedList.Node;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

public class LruOptimized extends BaseCache {
    private final Map<String, Node> map = new HashMap<>();
    private final DoublyLinkedList list = new DoublyLinkedList();

    public LruOptimized(int capacity) { super("LRU", capacity); }

    @Override
    public Integer get(String key) {
        Objects.requireNonNull(key, "key must not be null");
        lastEvictedKey = null;
        Node n = map.get(key);                       // O(1) average
        if (n == null) { misses++; return null; }
        hits++;
        list.moveToLast(n);                          // O(1) pointer changes
        return n.value;
    }

    @Override
    public void put(String key, Integer value) {
        Objects.requireNonNull(key, "key must not be null");
        Objects.requireNonNull(value, "value must not be null");
        lastEvictedKey = null;
        Node n = map.get(key);
        if (n != null) {                             // update counts as a use
            n.value = value;
            list.moveToLast(n);
            return;
        }
        if (capacity == 0) return;
        if (map.size() == capacity) {
            Node lru = list.removeFirst();           // O(1)
            map.remove(lru.key);
            lastEvictedKey = lru.key;
            evictions++;
        }
        Node fresh = new Node(key, value);
        list.addLast(fresh);
        map.put(key, fresh);
    }

    @Override public void reset() { map.clear(); list.clear(); resetCounters(); }

    @Override public List<String> getCacheState() { return list.keys(); }
}
