import type { CSSProperties } from "react";
import type {
  BenchmarkRow,
  PolicyName,
  StepRecord,
  WorkloadType,
} from "../types/cachex";

export const CHART_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: "#0c1425",
  borderColor: "#1e293b",
  borderRadius: "0.75rem",
  color: "#f1f5f9",
  fontSize: "12px",
  boxShadow: "0 12px 30px rgba(2, 6, 23, 0.55)",
};

export const AXIS_TICK_STYLE = {
  fill: "#94a3b8",
  fontSize: 11.5,
};

export interface PolicyMeta {
  id: PolicyName;
  label: string;
  description: string;
  accentBar: string;
  accentText: string;
  accentHex: string;
  optimizedComplexity: string;
  referenceComplexity: string;
  spaceComplexity: string;
  dataStructure: string;
  evictionRule: string;
}

export const POLICIES: PolicyMeta[] = [
  {
    id: "FIFO",
    label: "FIFO",
    description: "First In, First Out",
    accentBar: "bg-blue-400",
    accentText: "text-blue-400",
    accentHex: "#60a5fa",
    optimizedComplexity: "O(1) avg",
    referenceComplexity: "O(n)",
    spaceComplexity: "O(capacity)",
    dataStructure: "HashMap + Deque (LinkedList)",
    evictionRule: "Evicts the oldest inserted entry; cache hits do not change queue order.",
  },
  {
    id: "LRU",
    label: "LRU",
    description: "Least Recently Used",
    accentBar: "bg-cyan-400",
    accentText: "text-cyan-400",
    accentHex: "#22d3ee",
    optimizedComplexity: "O(1) avg",
    referenceComplexity: "O(n)",
    spaceComplexity: "O(capacity)",
    dataStructure: "HashMap + Sentinel DoublyLinkedList",
    evictionRule: "Evicts the least recently accessed entry; hits promote the key to MRU tail.",
  },
  {
    id: "LFU",
    label: "LFU",
    description: "Least Frequently Used",
    accentBar: "bg-purple-400",
    accentText: "text-purple-400",
    accentHex: "#c084fc",
    optimizedComplexity: "O(1) avg",
    referenceComplexity: "O(n)",
    spaceComplexity: "O(capacity)",
    dataStructure: "HashMap + Frequency-Bucket DoublyLinkedLists + minFreq",
    evictionRule: "Evicts lowest-frequency entry (ties broken by oldest/LRU in minFreq bucket).",
  },
];

export interface PresetSequence {
  id: string;
  label: string;
  badge: string;
  capacity: number;
  requests: string[];
  note: string;
}

export const PRESET_SEQUENCES: PresetSequence[] = [
  {
    id: "example-split",
    label: "Example 1: Policy Split",
    badge: "cap=2",
    capacity: 2,
    requests: ["A", "B", "A", "C", "A", "D", "E", "A"],
    note: "All 3 policies separate cleanly: FIFO 12.5% (1H), LRU 25.0% (2H), LFU 37.5% (3H).",
  },
  {
    id: "example-recency",
    label: "Example 2: Recency",
    badge: "cap=2",
    capacity: 2,
    requests: ["A", "B", "A", "C", "A"],
    note: "FIFO evicts A on C (20.0%), while LRU and LFU keep A alive for a hit (40.0%).",
  },
  {
    id: "example-frequency",
    label: "Example 3: Hot Key",
    badge: "cap=2",
    capacity: 2,
    requests: ["A", "A", "A", "B", "C", "D", "A"],
    note: "FIFO and LRU drop hot key A (28.6%), whereas LFU preserves A (freq 3) to hit 42.9%.",
  },
  {
    id: "amazon-catalog",
    label: "Amazon Catalog",
    badge: "cap=3",
    capacity: 3,
    requests: [
      "ECHO-DOT",
      "FIRE-TV",
      "ECHO-DOT",
      "KINDLE",
      "USB-HUB",
      "ECHO-DOT",
      "AIRTAG",
      "WEBCAM",
      "DOCK",
      "ECHO-DOT",
    ],
    note: "Amazon product catalog query trace: FIFO 10.0% (1H), LRU 20.0% (2H), LFU 30.0% (3H).",
  },
  {
    id: "zero-capacity",
    label: "Zero Capacity",
    badge: "cap=0",
    capacity: 0,
    requests: ["ASIN-B01", "ASIN-B01", "ASIN-B02"],
    note: "Capacity 0 stores nothing: 0% hits and 0 evictions.",
  },
];

export const WORKLOAD_CATALOG: {
  id: WorkloadType;
  label: string;
  shortLabel: string;
  description: string;
  expectedWinner: string;
}[] = [
  {
    id: "zipfian",
    label: "Zipfian (Skewed Popularity)",
    shortLabel: "Zipfian",
    description:
      "Power-law product popularity where a small set of hot SKUs receives most traffic.",
    expectedWinner: "LFU typically leads",
  },
  {
    id: "recency",
    label: "Recency-Biased (Burst Locality)",
    shortLabel: "Recency-Biased",
    description:
      "Temporal locality bursts where recently viewed SKUs are rapidly re-requested within a sliding window.",
    expectedWinner: "LRU typically leads",
  },
  {
    id: "uniform",
    label: "Uniform (Random)",
    shortLabel: "Uniform",
    description:
      "Every SKU in the catalog universe has equal probability of being queried.",
    expectedWinner: "Policies perform similarly (~cap/universe)",
  },
  {
    id: "sequential",
    label: "Sequential (Catalog Scan)",
    shortLabel: "Sequential",
    description:
      "Linear scan across SKU-1..SKU-universe cycling cleanly past cache capacity.",
    expectedWinner: "0% hits when universe > capacity",
  },
];

export const SUITE_DESCRIPTIONS: Record<string, string> = {
  "e1-cap100": "E1: Full SMALL→STRESS sweep (capacity=100, universe=1000)",
  "e2-cap10": "E2 (Low Capacity): SMALL→LARGE at capacity=10",
  "e2-cap500": "E2 (High Capacity): SMALL→LARGE at capacity=500 (crossover point)",
  "e3-memory": "E3: Retained heap & per-run allocation at capacity=5000",
  "e4-run1": "E4 Run 1: Reproducibility check (seed=42)",
  "e4-run2": "E4 Run 2: Reproducibility check (seed=42)",
  "e5-seed7": "E5: Alternate seed generalization (seed=7)",
  smoke: "Smoke Suite: Quick SMALL validation across all 4 workloads",
};

export function parseStrictInt(
  raw: string,
  allowNegative = false
): number | null {
  const trimmed = raw.trim();
  const pattern = allowNegative ? /^-?\d+$/ : /^\d+$/;
  if (!pattern.test(trimmed)) return null;
  const value = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(value) ? value : null;
}

export function parseCapacityAndRequests(
  capacityRaw: string,
  sequenceRaw: string,
  options?: { requireStepsLimit?: boolean }
): { capacity: number; requests: string[] } | { error: string } {
  const capacity = parseStrictInt(capacityRaw);
  if (capacity === null || capacity < 0) {
    return { error: "Please enter a non-negative integer capacity (0 or greater)." };
  }

  // Support comma, semicolon, newline, or whitespace separation
  const requests = sequenceRaw
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  if (requests.length === 0) {
    return {
      error:
        "Please enter at least one request key (e.g. A, B, C, A or SKU-101, SKU-102).",
    };
  }

  if (options?.requireStepsLimit && requests.length > 50_000) {
    return {
      error:
        "Step-by-step traces are capped at 50,000 requests by the engine. Disable step trace or shorten the sequence.",
    };
  }

  return { capacity, requests };
}

export interface LfuBucket {
  freq: number;
  keys: string[];
}

export interface DerivedStepInfo {
  step: StepRecord;
  prevState: string[];
  prevLfuFrequencies: Record<string, number>;
  promotedFromIndex: number | null;
  lfuFrequencies: Record<string, number>;
  lfuBuckets: LfuBucket[];
  minFreq: number | null;
  hitsSoFar: number;
  missesSoFar: number;
  evictionsSoFar: number;
  hitRatioSoFar: number;
}

/**
 * Replays StepRecord[] returned by the Java engine to derive exact LFU frequencies,
 * minFreq buckets, LRU promotion metadata, and cumulative counters per step.
 */
export function deriveStepsMetadata(
  steps: StepRecord[],
  policy: PolicyName
): DerivedStepInfo[] {
  const freqMap = new Map<string, number>();
  let prevState: string[] = [];
  let prevLfuFrequencies: Record<string, number> = {};
  let hitsSoFar = 0;
  let missesSoFar = 0;
  let evictionsSoFar = 0;

  return steps.map((step) => {
    const stateSet = new Set(step.state);

    if (step.hit) {
      hitsSoFar++;
    } else {
      missesSoFar++;
    }
    if (step.evictedKey !== null) {
      evictionsSoFar++;
      freqMap.delete(step.evictedKey);
    }

    if (step.hit) {
      freqMap.set(step.key, (freqMap.get(step.key) ?? 0) + 1);
    } else if (stateSet.has(step.key)) {
      freqMap.set(step.key, 1);
    }

    // Reconcile keys in case capacity=0 or unusual edge cases
    for (const k of Array.from(freqMap.keys())) {
      if (!stateSet.has(k)) {
        freqMap.delete(k);
      }
    }

    let promotedFromIndex: number | null = null;
    if (policy === "LRU" && step.hit) {
      const idx = prevState.indexOf(step.key);
      if (idx !== -1 && idx < prevState.length - 1) {
        promotedFromIndex = idx;
      }
    }

    const lfuFrequencies: Record<string, number> = {};
    const bucketMap = new Map<number, string[]>();
    let minFreq: number | null = null;

    for (const k of step.state) {
      const f = freqMap.get(k) ?? 1;
      lfuFrequencies[k] = f;
      if (minFreq === null || f < minFreq) {
        minFreq = f;
      }
      const list = bucketMap.get(f);
      if (list) {
        list.push(k);
      } else {
        bucketMap.set(f, [k]);
      }
    }

    const lfuBuckets: LfuBucket[] = Array.from(bucketMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([freq, keys]) => ({ freq, keys }));

    const info: DerivedStepInfo = {
      step,
      prevState,
      prevLfuFrequencies,
      promotedFromIndex,
      lfuFrequencies,
      lfuBuckets,
      minFreq,
      hitsSoFar,
      missesSoFar,
      evictionsSoFar,
      hitRatioSoFar: step.step > 0 ? hitsSoFar / step.step : 0,
    };

    prevState = step.state;
    prevLfuFrequencies = lfuFrequencies;
    return info;
  });
}

export function formatHitRatio(ratio: number, decimals = 2): string {
  return `${(ratio * 100).toFixed(decimals)}%`;
}

export function formatLatencyNs(ns: number): string {
  if (!Number.isFinite(ns)) return "--";
  if (ns < 1_000) return `${ns.toFixed(1)} ns`;
  if (ns < 1_000_000) return `${(ns / 1_000).toFixed(2)} µs`;
  if (ns < 1_000_000_000) return `${(ns / 1_000_000).toFixed(2)} ms`;
  return `${(ns / 1_000_000_000).toFixed(2)} s`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return "--";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatThroughput(opsPerSec: number): string {
  if (!Number.isFinite(opsPerSec)) return "--";
  if (opsPerSec >= 1_000_000) return `${(opsPerSec / 1_000_000).toFixed(2)}M ops/s`;
  if (opsPerSec >= 1_000) return `${(opsPerSec / 1_000).toFixed(1)}K ops/s`;
  return `${Math.round(opsPerSec)} ops/s`;
}

export function shortWorkloadName(workloadLabel: string): string {
  const parenIdx = workloadLabel.indexOf("(");
  return parenIdx > 0 ? workloadLabel.slice(0, parenIdx) : workloadLabel;
}

export interface PairedBenchmarkRow {
  key: string;
  dataset: string;
  workload: string;
  workloadShort: string;
  requests: number;
  capacity: number;
  policy: PolicyName;
  reference?: BenchmarkRow;
  optimized?: BenchmarkRow;
  speedup: number | null;
  memoryRatio: number | null;
}

export function pairBenchmarkRows(rows: BenchmarkRow[]): PairedBenchmarkRow[] {
  const map = new Map<string, PairedBenchmarkRow>();
  for (const row of rows) {
    const key = `${row.dataset}|${row.workload}|${row.capacity}|${row.policy}`;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        dataset: row.dataset,
        workload: row.workload,
        workloadShort: shortWorkloadName(row.workload),
        requests: row.requests,
        capacity: row.capacity,
        policy: row.policy,
        speedup: null,
        memoryRatio: null,
      };
      map.set(key, entry);
    }
    if (row.implementation === "reference") {
      entry.reference = row;
    } else {
      entry.optimized = row;
    }
    if (entry.reference && entry.optimized && entry.optimized.medianNs > 0) {
      entry.speedup = entry.reference.medianNs / entry.optimized.medianNs;
    }
    if (
      entry.reference &&
      entry.optimized &&
      entry.reference.retainedHeapBytes > 0
    ) {
      entry.memoryRatio =
        entry.optimized.retainedHeapBytes / entry.reference.retainedHeapBytes;
    }
  }
  return Array.from(map.values());
}
