package com.cachex;

import com.cachex.cli.Main;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import static org.junit.jupiter.api.Assertions.*;

class CliTest {
    private static JsonObject call(String json, int expectedExit) {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int exit = Main.run(new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)),
                new PrintStream(buf, true, StandardCharsets.UTF_8));
        assertEquals(expectedExit, exit, buf.toString(StandardCharsets.UTF_8));
        return JsonParser.parseString(buf.toString(StandardCharsets.UTF_8)).getAsJsonObject();
    }

    private static final String SEQ = "[\"A\",\"B\",\"C\",\"A\",\"D\",\"B\"]";

    @Test void simulateLruKnownSequence() {
        JsonObject r = call("{\"command\":\"simulate\",\"algorithm\":\"LRU\",\"capacity\":3,\"requests\":" + SEQ + "}", 0);
        assertTrue(r.get("ok").getAsBoolean());
        JsonObject stats = r.getAsJsonObject("stats");
        assertEquals(1, stats.get("hits").getAsInt());
        assertEquals(5, stats.get("misses").getAsInt());
        assertEquals(2, stats.get("evictions").getAsInt());
        assertEquals(1.0 / 6, stats.get("hitRatio").getAsDouble(), 1e-12);
        JsonArray steps = r.getAsJsonArray("steps");
        assertEquals(6, steps.size());
        assertTrue(steps.get(0).getAsJsonObject().get("evictedKey").isJsonNull());
        assertTrue(steps.get(3).getAsJsonObject().get("hit").getAsBoolean());
        assertEquals("B", steps.get(4).getAsJsonObject().get("evictedKey").getAsString());
        assertEquals("[\"A\",\"D\",\"B\"]", steps.get(5).getAsJsonObject().get("state").toString());
    }

    @Test void compareReturnsAllThreePolicies() {
        JsonObject r = call("{\"command\":\"compare\",\"capacity\":3,\"requests\":" + SEQ + "}", 0);
        JsonArray results = r.getAsJsonArray("results");
        assertEquals(3, results.size());
        String[] names = {"FIFO", "LRU", "LFU"};
        int[] hits = {2, 1, 1};
        for (int i = 0; i < 3; i++) {
            JsonObject one = results.get(i).getAsJsonObject();
            assertEquals(names[i], one.get("algorithm").getAsString());
            assertEquals(hits[i], one.getAsJsonObject("stats").get("hits").getAsInt(), names[i]);
        }
    }

    @Test void referenceAndOptimizedAgree() {
        for (String p : new String[]{"FIFO", "LRU", "LFU"}) {
            String base = "{\"command\":\"simulate\",\"algorithm\":\"" + p + "\",\"capacity\":3,\"requests\":" + SEQ;
            JsonObject ref = call(base + ",\"implementation\":\"reference\"}", 0);
            JsonObject opt = call(base + ",\"implementation\":\"optimized\"}", 0);
            assertEquals(ref.get("stats"), opt.get("stats"), p);
            assertEquals(ref.get("steps"), opt.get("steps"), p);
        }
    }

    @Test void stepsCanBeSwitchedOff() {
        JsonObject r = call("{\"command\":\"simulate\",\"algorithm\":\"FIFO\",\"capacity\":2,"
                + "\"includeSteps\":false,\"requests\":" + SEQ + "}", 0);
        assertEquals(0, r.getAsJsonArray("steps").size());
        assertEquals(6, r.getAsJsonObject("stats").get("totalRequests").getAsInt());
    }

    @Test void workloadIsReproducible() {
        String req = "{\"command\":\"workload\",\"type\":\"zipfian\",\"numRequests\":500,"
                + "\"universeSize\":50,\"seed\":9}";
        JsonObject a = call(req, 0), b = call(req, 0);
        assertEquals(500, a.getAsJsonArray("requests").size());
        assertEquals(a.get("requests"), b.get("requests"));
        assertTrue(a.getAsJsonArray("requests").get(0).getAsString().startsWith("P"));
    }

    @Test void benchmarkCommandReturnsSixRows() {
        JsonObject r = call("{\"command\":\"benchmark\",\"datasets\":[\"SMALL\"],\"workloads\":[\"uniform\"],"
                + "\"capacity\":50,\"universeSize\":200,\"warmupRuns\":1,\"measuredRuns\":2,\"memoryRuns\":1}", 0);
        assertEquals(6, r.getAsJsonArray("results").size());
    }

    @Test void badRequestsReturnErrorJson() {
        String[] bad = {
            "{\"command\":\"explode\"}",
            "{\"command\":\"simulate\",\"algorithm\":\"MRU\",\"capacity\":3,\"requests\":[\"A\"]}",
            "{\"command\":\"simulate\",\"algorithm\":\"LRU\",\"capacity\":-1,\"requests\":[\"A\"]}",
            "{\"command\":\"simulate\",\"algorithm\":\"LRU\",\"capacity\":3}",
            "{\"command\":\"simulate\",\"algorithm\":\"LRU\",\"requests\":[\"A\"]}",
            "{not json",
            "   "
        };
        for (String json : bad) {
            JsonObject r = call(json, 1);
            assertFalse(r.get("ok").getAsBoolean(), json);
            assertFalse(r.get("error").getAsString().isEmpty(), json);
        }
    }

    @Test void stepTraceHasARequestLimit() {
        StringBuilder sb = new StringBuilder("{\"command\":\"simulate\",\"algorithm\":\"LRU\",\"capacity\":3,\"requests\":[");
        for (int i = 0; i < 50_001; i++) sb.append(i == 0 ? "" : ",").append("\"K").append(i % 10).append('"');
        sb.append("]}");
        JsonObject r = call(sb.toString(), 1);
        assertTrue(r.get("error").getAsString().contains("includeSteps"));
    }
}
