package com.cachex;

import com.cachex.interfaces.CachePolicy;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

final class TestSupport {
    private TestSupport() {}

    // cache-aside: get, and on a miss put. Returns true on a hit.
    static boolean access(CachePolicy c, String key) {
        if (c.get(key) != null) return true;
        c.put(key, key.hashCode());
        return false;
    }

    static List<String> sequence(String kind, int n, long seed) {
        Random rnd = new Random(seed);
        List<Integer> ids = new ArrayList<>(n);
        List<String> out = new ArrayList<>(n);
        for (int i = 0; i < n; i++) {
            int id;
            switch (kind) {
                case "uniform":    id = rnd.nextInt(60); break;
                case "skewed":     id = rnd.nextInt(rnd.nextInt(60) + 1); break; // favors small ids
                case "sequential": id = i; break;                                // all unique
                case "loop":       id = i % 12; break;                           // small cycle
                case "recent":                                                   // often repeats a recent id
                    id = (i > 0 && rnd.nextInt(10) < 7)
                            ? ids.get(i - 1 - rnd.nextInt(Math.min(i, 5)))
                            : rnd.nextInt(60);
                    break;
                default: throw new IllegalArgumentException("unknown kind " + kind);
            }
            ids.add(id);
            out.add("K" + id);
        }
        return out;
    }
}
