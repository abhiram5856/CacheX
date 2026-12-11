package com.cachex;

import com.cachex.algorithms.fifo.FifoOptimized;
import com.cachex.benchmarks.*;
import com.cachex.interfaces.CachePolicy;
import com.cachex.reference.FifoReference;
import com.cachex.workloads.ZipfianWorkload;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class BenchmarkTest {
    @Test void medianOddAndEven() {
        assertEquals(3.0, TimingSummary.of(new long[]{5, 1, 3}).medianNs());
        assertEquals(2.5, TimingSummary.of(new long[]{4, 1, 3, 2}).medianNs());
    }

    @Test void summaryStatistics() {
        TimingSummary t = TimingSummary.of(new long[]{2, 4, 4, 4, 5, 5, 7, 9});
        assertEquals(4.5, t.medianNs(), 1e-9);
        assertEquals(5.0, t.meanNs(), 1e-9);
        assertEquals(2.0, t.minNs(), 1e-9);
        assertEquals(9.0, t.maxNs(), 1e-9);
        assertEquals(Math.sqrt(32.0 / 7), t.stdDevNs(), 1e-9);      // sample std deviation
        assertEquals(0.0, TimingSummary.of(new long[]{7}).stdDevNs());
    }

    @Test void verifierAcceptsCorrectImplementations() {
        String[] req = TestSupport.sequence("skewed", 2000, 3).toArray(new String[0]);
        for (String p : PolicyRegistry.POLICIES) {
            CachePolicy ref = PolicyRegistry.get(p, "reference").factory().apply(10);
            CachePolicy opt = PolicyRegistry.get(p, "optimized").factory().apply(10);
            assertDoesNotThrow(() -> CorrectnessVerifier.verify(ref, opt, req, req.length), p);
        }
    }

    @Test void verifierDetectsBrokenImplementation() {
        CachePolicy broken = new FifoReference(5) {
            @Override public void put(String key, Integer value) { /* never stores anything */ }
        };
        CachePolicy good = new FifoOptimized(5);
        String[] req = {"A", "B", "A", "C", "A"};
        assertThrows(IllegalStateException.class,
                () -> CorrectnessVerifier.verify(broken, good, req, req.length));
    }

    @Test void runnerAndReports(@TempDir Path dir) throws IOException {
        BenchmarkConfig cfg = new BenchmarkConfig(1, 3, 1, 50, 200, Integer.MAX_VALUE);
        List<BenchmarkResult> results = new BenchmarkRunner(cfg)
                .run(Dataset.SMALL, n -> new ZipfianWorkload(n, 200, 42, 1.0));
        assertEquals(6, results.size());
        for (String p : PolicyRegistry.POLICIES) {
            BenchmarkResult ref = pick(results, p, "reference");
            BenchmarkResult opt = pick(results, p, "optimized");
            assertEquals(ref.hits(), opt.hits(), p);
            assertEquals(ref.misses(), opt.misses(), p);
            assertEquals(ref.evictions(), opt.evictions(), p);
            assertTrue(opt.timing().medianNs() > 0, p);
            assertEquals(3, opt.measuredRuns());
            assertEquals(Dataset.SMALL.requests, opt.requests());
            assertTrue(opt.hitRatio() >= 0 && opt.hitRatio() <= 1);
        }

        Path csv = dir.resolve("out/b.csv"), json = dir.resolve("out/b.json");
        ReportWriter.writeCsv(results, csv);
        ReportWriter.writeJson(results, cfg, json);
        List<String> lines = Files.readAllLines(csv);
        assertEquals(7, lines.size());                               // header + 6 rows
        assertTrue(lines.get(0).startsWith("dataset,workload,"));
        String text = Files.readString(json);
        assertTrue(text.contains("\"results\""));
        assertEquals(6, text.split("\"implementation\"", -1).length - 1);
    }

    @Test void referenceSkippedAboveLimit() {
        BenchmarkConfig cfg = new BenchmarkConfig(1, 2, 1, 50, 200, 500);   // SMALL has 1,000 requests
        List<BenchmarkResult> results = new BenchmarkRunner(cfg)
                .run(Dataset.SMALL, n -> new ZipfianWorkload(n, 200, 42, 1.0));
        assertEquals(3, results.size());
        for (BenchmarkResult r : results) assertEquals("optimized", r.implementation());
    }

    @Test void invalidConfigRejected() {
        assertThrows(IllegalArgumentException.class, () -> new BenchmarkConfig(-1, 3, 1, 10, 10, 100));
        assertThrows(IllegalArgumentException.class, () -> new BenchmarkConfig(1, 0, 1, 10, 10, 100));
        assertThrows(IllegalArgumentException.class, () -> new BenchmarkConfig(1, 3, 0, 10, 10, 100));
        assertThrows(IllegalArgumentException.class, () -> new BenchmarkConfig(1, 3, 1, 0, 10, 100));
        assertThrows(IllegalArgumentException.class, () -> new BenchmarkConfig(1, 3, 1, 10, 0, 100));
        assertThrows(IllegalArgumentException.class, () -> new BenchmarkConfig(1, 3, 1, 10, 10, 0));
    }

    private static BenchmarkResult pick(List<BenchmarkResult> all, String policy, String impl) {
        return all.stream()
                .filter(r -> r.policy().equals(policy) && r.implementation().equals(impl))
                .findFirst().orElseThrow();
    }
}
