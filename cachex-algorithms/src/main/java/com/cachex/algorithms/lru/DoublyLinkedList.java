package com.cachex.algorithms.lru;

import java.util.ArrayList;
import java.util.List;

public class DoublyLinkedList {
    public static class Node {
        public final String key;
        public Integer value;
        public int freq = 1;
        Node prev, next;
        public Node(String key, Integer value) { this.key = key; this.value = value; }
    }

    private final Node head = new Node(null, null);   // sentinel
    private final Node tail = new Node(null, null);   // sentinel
    private int size;

    public DoublyLinkedList() { head.next = tail; tail.prev = head; }

    // insert just before tail = most recently used / newest position
    public void addLast(Node n) {
        n.prev = tail.prev;
        n.next = tail;
        tail.prev.next = n;
        tail.prev = n;
        size++;
    }

    // unlink a node we already hold a reference to
    public void remove(Node n) {
        n.prev.next = n.next;
        n.next.prev = n.prev;
        n.prev = null;
        n.next = null;
        size--;
    }

    public void moveToLast(Node n) { remove(n); addLast(n); }

    // removes and returns the oldest / least recently used node (null if empty)
    public Node removeFirst() {
        if (size == 0) return null;
        Node n = head.next;
        remove(n);
        return n;
    }

    public boolean isEmpty() { return size == 0; }

    public void clear() { head.next = tail; tail.prev = head; size = 0; }

    public List<String> keys() {
        List<String> keys = new ArrayList<>();
        for (Node n = head.next; n != tail; n = n.next) keys.add(n.key);
        return keys;
    }
}
