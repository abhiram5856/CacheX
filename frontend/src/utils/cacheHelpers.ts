import type {
  BenchmarkRow,
  PolicyName,
  StepRecord,
  WorkloadType,
} from "../types/cachex";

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
    id: "faculty-ex1",
    label: "Faculty Ex 1",
    badge: "cap=2",
    capacity: 2,
    requests: ["A", "B", "A", "C"],
    note: "FIFO evicts A on C, whereas LRU promotes A on hit and evicts B.",
  },
  {
    id: "faculty-ex2",
    label: "Faculty Ex 2",
    badge: "cap=2",
    capacity: 2,
    requests: ["A", "A", "A", "B", "C", "D"],
    note: "LRU evicts A then B; LFU retains hot key A (freq 3) and evicts B then C.",
  },
  {
    id: "faculty-exercise",
    label: "Faculty Exercise",
    badge: "cap=2",
    capacity: 2,
    requests: ["X", "Y", "X", "Z", "X", "W"],
    note: "Both LRU & LFU achieve 2 hits, 4 misses, 2 evictions with X surviving.",
  },
  {
    id: "flash-sale",
    label: "E-Commerce Flash Sale",
    badge: "cap=3",
    capacity: 3,
    requests: [
      "SKU-PHONE",
      "SKU-PHONE",
      "SKU-PHONE",
      "SKU-CASE",
      "SKU-CABLE",
      "SKU-CHARGER",
      "SKU-CABLE",
      "SKU-EARBUDS",
    ],
    note: "Simulates high-frequency flagship SKU queries alongside bursty accessories.",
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

export function parseCapacityAndRequests(
  capacityRaw: string,
  sequenceRaw: string,
  options?: { requireStepsLimit?: boolean }
): { capacity: number; requests: string[] } | { error: string } {
  const trimmedCap = capacityRaw.trim();
  if (!/^\d+$/.test(trimmedCap)) {
    return { error: "Please enter a non-negative integer capacity (0 or greater)." };
  }
  const capacity = Number.parseInt(trimmedCap, 10);
  if (!Number.isSafeInteger(capacity) || capacity < 0) {
    return { error: "Cache capacity must be 0 or greater." };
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
  promotedFromIndex: number | null;
  lfuFrequencies: Record<string, number>;
  lfuBuckets: LfuBucket[];
  minFreq: number | null;
}

/**
 * Replays StepRecord[] returned by the Java engine to derive exact LFU frequencies,
 * minFreq buckets, and LRU promotion metadata without modifying backend schemas.
 */
export function deriveStepsMetadata(
  steps: StepRecord[],
  policy: PolicyName
): DerivedStepInfo[] {
  const freqMap = new Map<string, number>();
  let prevState: string[] = [];

  return steps.map((step) => {
    const stateSet = new Set(step.state);

    if (step.evictedKey !== null) {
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
      promotedFromIndex,
      lfuFrequencies,
      lfuBuckets,
      minFreq,
    };

    prevState = step.state;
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
