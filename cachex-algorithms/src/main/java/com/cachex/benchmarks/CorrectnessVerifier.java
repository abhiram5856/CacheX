package com.cachex.benchmarks;

import com.cachex.interfaces.CachePolicy;
import java.util.Objects;

public final class CorrectnessVerifier {
    private CorrectnessVerifier() {}

    private static boolean access(CachePolicy c, String key) {
        if (c.get(key) != null) return true;
        c.put(key, 1);
        return false;
    }

    // Compares hit/miss and evicted key on every step, full state every 1000 steps and at the end.
    public static void verify(CachePolicy reference, CachePolicy optimized, String[] requests, int length) {
        reference.reset();
        optimized.reset();
        for (int i = 0; i < length; i++) {
            String key = requests[i];
            boolean refHit = access(reference, key);
            boolean optHit = access(optimized, key);
            if (refHit != optHit)
                fail(reference, i, key, "hit/miss differs (reference=" + refHit + ", optimized=" + optHit + ")");
            if (!Objects.equals(reference.getLastEvictedKey(), optimized.getLastEvictedKey()))
                fail(reference, i, key, "evicted key differs");
            if ((i % 1000 == 0 || i == length - 1)
                    && !reference.getCacheState().equals(optimized.getCacheState()))
                fail(reference, i, key, "cache state differs");
        }
        if (!reference.getStats().equals(optimized.getStats()))
            throw new IllegalStateException(reference.name() + ": final statistics differ");
    }

    private static void fail(CachePolicy c, int step, String key, String why) {
        throw new IllegalStateException(c.name() + " reference and optimized disagree at request "
                + step + " (key " + key + "): " + why);
    }
}
