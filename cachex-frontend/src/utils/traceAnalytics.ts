import type { Algorithm, SimulateResult, StepRecord } from "../types";

export interface KeyMeta {
  key: string;
  freq: number;
  insertedAt: number;
  lastUsedAt: number;
}

export interface StepInsight {
  step: StepRecord;
  prevState: string[];
  actionLabel: string;
  reason: string;
  keyMeta: Record<string, KeyMeta>;
  minFreq: number | null;
  lfuBuckets: { freq: number; keys: string[] }[];
  hits: number;
  misses: number;
  evictions: number;
  hitRatio: number;
}

/**
 * Reconstructs exact per-key metadata (insertion step, last-used step, frequency,
 * and LFU frequency buckets) from a SimulationRunner cache-aside step trace.
 */
export function buildStepInsights(result: SimulateResult): StepInsight[] {
  const insights: StepInsight[] = [];
  const metaMap = new Map<string, KeyMeta>();

  let hits = 0;
  let misses = 0;
  let evictions = 0;
  let prevState: string[] = [];

  for (const step of result.steps) {
    if (step.hit) {
      hits += 1;
      const existing = metaMap.get(step.key);
      if (existing) {
        existing.freq += 1;
        existing.lastUsedAt = step.step;
      }
    } else {
      misses += 1;
      if (step.evictedKey) {
        evictions += 1;
        metaMap.delete(step.evictedKey);
      }
      if (result.capacity > 0 && step.state.includes(step.key)) {
        metaMap.set(step.key, {
          key: step.key,
          freq: 1,
          insertedAt: step.step,
          lastUsedAt: step.step,
        });
      }
    }

    const total = hits + misses;
    const hitRatio = total === 0 ? 0 : hits / total;

    const keyMeta: Record<string, KeyMeta> = {};
    for (const [k, v] of metaMap.entries()) {
      keyMeta[k] = { ...v };
    }

    // Group LFU buckets in eviction order (lowest freq first, oldest in bucket first)
    const bucketMap = new Map<number, string[]>();
    for (const k of step.state) {
      const f = keyMeta[k]?.freq ?? 1;
      const list = bucketMap.get(f) ?? [];
      list.push(k);
      bucketMap.set(f, list);
    }
    const lfuBuckets = Array.from(bucketMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([freq, keys]) => ({ freq, keys }));
    const minFreq = lfuBuckets.length > 0 ? lfuBuckets[0].freq : null;

    const { actionLabel, reason } = describeStep(
      result.algorithm,
      result.capacity,
      step,
      prevState,
      keyMeta,
    );

    insights.push({
      step,
      prevState,
      actionLabel,
      reason,
      keyMeta,
      minFreq,
      lfuBuckets,
      hits,
      misses,
      evictions,
      hitRatio,
    });

    prevState = step.state;
  }

  return insights;
}

function describeStep(
  algorithm: Algorithm,
  capacity: number,
  step: StepRecord,
  prevState: string[],
  keyMeta: Record<string, KeyMeta>,
): { actionLabel: string; reason: string } {
  if (capacity === 0) {
    return {
      actionLabel: "Bypass (Cap 0)",
      reason: `Capacity is 0 — '${step.key}' missed and nothing can be stored.`,
    };
  }

  if (step.hit) {
    if (algorithm === "FIFO") {
      const pos = step.state.indexOf(step.key) + 1;
      return {
        actionLabel: "Order Unchanged",
        reason: `'${step.key}' hit at queue slot #${pos}; FIFO preserves insertion order on hits.`,
      };
    }
    if (algorithm === "LRU") {
      const oldPos = prevState.indexOf(step.key) + 1;
      return {
        actionLabel:
          oldPos === step.state.length
            ? "Already MRU"
            : `Promoted #${oldPos} → MRU`,
        reason:
          oldPos === step.state.length
            ? `'${step.key}' hit and was already the most recently used entry.`
            : `'${step.key}' hit at slot #${oldPos} and unlinked/moved to the MRU tail in O(1).`,
      };
    }
    const freq = keyMeta[step.key]?.freq ?? 1;
    return {
      actionLabel: `Freq ↑ (${freq - 1} → ${freq})`,
      reason: `'${step.key}' hit and moved from frequency bucket ${freq - 1} to bucket ${freq}.`,
    };
  }

  if (step.evictedKey) {
    if (algorithm === "FIFO") {
      return {
        actionLabel: `Dequeue '${step.evictedKey}'`,
        reason: `Cache full (${capacity}/${capacity}). Evicted oldest inserted key '${step.evictedKey}' from head; enqueued '${step.key}' at tail.`,
      };
    }
    if (algorithm === "LRU") {
      return {
        actionLabel: `Evict LRU '${step.evictedKey}'`,
        reason: `Cache full (${capacity}/${capacity}). Evicted least recently used '${step.evictedKey}' from head; inserted '${step.key}' at MRU tail.`,
      };
    }
    return {
      actionLabel: `Evict minFreq '${step.evictedKey}'`,
      reason: `Cache full (${capacity}/${capacity}). Evicted oldest entry '${step.evictedKey}' from lowest-frequency bucket; inserted '${step.key}' into bucket 1 (minFreq=1).`,
    };
  }

  return {
    actionLabel: "Insert (Warm-up)",
    reason: `Cache had free space (${step.state.length}/${capacity}). Inserted '${step.key}'.`,
  };
}
