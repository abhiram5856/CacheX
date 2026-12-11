export type Algorithm = "FIFO" | "LRU" | "LFU";
export type Implementation = "optimized" | "reference";
export type WorkloadType = "uniform" | "zipfian" | "recency" | "sequential";
export type DatasetName = "SMALL" | "MEDIUM" | "LARGE" | "STRESS";

export interface HealthResponse {
  ok: boolean;
  service: string;
  jarPath: string;
  jarPresent: boolean;
  javaBin: string;
}

export interface CacheStats {
  totalRequests: number;
  hits: number;
  misses: number;
  evictions: number;
  hitRatio: number;
  missRatio: number;
}

export interface StepRecord {
  step: number;
  key: string;
  hit: boolean;
  evictedKey: string | null;
  state: string[];
}

export interface SimulateResult {
  algorithm: Algorithm;
  implementation: Implementation;
  capacity: number;
  stats: CacheStats;
  steps: StepRecord[];
}

export interface SimulateResponse extends SimulateResult {
  ok: boolean;
}

export interface CompareResponse {
  ok: boolean;
  capacity: number;
  implementation: Implementation;
  totalRequests: number;
  results: SimulateResult[];
}

export interface WorkloadResponse {
  ok: boolean;
  description: string;
  requests: string[];
}

export interface SimulateWorkloadResponse {
  ok: boolean;
  workloadDescription: string;
  capacity: number;
  implementation: Implementation;
  totalRequests: number;
  results: SimulateResult[];
}

export interface BenchmarkRow {
  dataset: DatasetName;
  workload: string;
  requests: number;
  capacity: number;
  policy: Algorithm;
  implementation: Implementation;
  warmupRuns: number;
  measuredRuns: number;
  medianNs: number;
  meanNs: number;
  minNs: number;
  maxNs: number;
  stdDevNs: number;
  cvPercent: number;
  avgLatencyNs: number;
  throughputOpsPerSec: number;
  retainedHeapBytes: number;
  allocatedBytesPerRun: number;
  hits: number;
  misses: number;
  evictions: number;
  hitRatio: number;
}

export interface SavedBenchmarkResponse {
  tool: string;
  environment?: Record<string, string>;
  config?: {
    warmupRuns: number;
    measuredRuns: number;
    memoryRuns: number;
    capacity: number;
    universeSize: number;
  };
  results: BenchmarkRow[];
}
