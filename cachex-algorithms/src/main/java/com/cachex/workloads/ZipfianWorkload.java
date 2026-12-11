package com.cachex.workloads;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

public class ZipfianWorkload extends BaseWorkload {
    private final double skew;     // s: 0 = uniform, 1 = classic Zipf, larger = more skewed

    public ZipfianWorkload(int numRequests, int universeSize, long seed, double skew) {
        super(numRequests, universeSize, seed);
        if (skew < 0) throw new IllegalArgumentException("skew must be >= 0");
        this.skew = skew;
    }

    @Override public String name() { return "Zipfian"; }

    @Override public String description() {
        return "Zipfian(requests=" + numRequests + ", universe=" + universeSize
                + ", seed=" + seed + ", skew=" + skew + ")";
    }

    // cumulative probabilities: cdf[i] = P(rank <= i+1)
    private double[] buildCdf() {
        double[] cdf = new double[universeSize];
        double sum = 0;
        for (int k = 1; k <= universeSize; k++) {
            sum += 1.0 / Math.pow(k, skew);
            cdf[k - 1] = sum;
        }
        for (int i = 0; i < universeSize; i++) cdf[i] /= sum;   // normalize to 0..1
        cdf[universeSize - 1] = 1.0;                            // guard against rounding
        return cdf;
    }

    @Override public List<String> generate() {
        double[] cdf = buildCdf();
        Random rnd = new Random(seed);
        List<String> out = new ArrayList<>(numRequests);
        for (int i = 0; i < numRequests; i++) {
            double u = rnd.nextDouble();                        // 0 <= u < 1
            int idx = Arrays.binarySearch(cdf, u);
            if (idx < 0) idx = -idx - 1;                        // first cdf entry >= u
            out.add(key(Math.min(idx, universeSize - 1)));      // rank 1 -> P0 (most popular)
        }
        return out;
    }
}
