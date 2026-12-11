package com.cachex.algorithms.lru;

import java.util.ArrayList;
import java.util.List;

class DoublyLinkedList {
    static class Node {
        final String key;
        Integer value;
        Node prev, next;
        Node(String key, Integer value) { this.key = key; this.value = value; }
    }

    private final Node head = new Node(null, null);   // sentinel
    private final Node tail = new Node(null, null);   // sentinel
    private int size;

    DoublyLinkedList() { head.next = tail; tail.prev = head; }

    // insert just before tail = most recently used position
    void addLast(Node n) {
        n.prev = tail.prev;
        n.next = tail;
        tail.prev.next = n;
        tail.prev = n;
        size++;
    }

    // unlink a node we already hold a reference to
    void remove(Node n) {
        n.prev.next = n.next;
        n.next.prev = n.prev;
        n.prev = null;
        n.next = null;
        size--;
    }

    void moveToLast(Node n) { remove(n); addLast(n); }

    // removes and returns the least recently used node (null if empty)
    Node removeFirst() {
        if (size == 0) return null;
        Node n = head.next;
        remove(n);
        return n;
    }

    void clear() { head.next = tail; tail.prev = head; size = 0; }

    List<String> keys() {
        List<String> keys = new ArrayList<>();
        for (Node n = head.next; n != tail; n = n.next) keys.add(n.key);
        return keys;
    }
}
