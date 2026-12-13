export type PageName =
  | "Dashboard"
  | "Cache Simulator"
  | "Policy Comparison"
  | "Workload Lab"
  | "Benchmark Analytics";

export type PolicyName = "FIFO" | "LRU" | "LFU";

export type ImplementationMode = "optimized" | "reference";

export type WorkloadType = "uniform" | "zipfian" | "recency" | "sequential";

export type LiveDataset = "SMALL" | "MEDIUM";

export interface HealthResponse {
  ok: boolean;
  jarPresent: boolean;
  javaFound: boolean;
  javaVersion: number | null;
  javaOk: boolean;
}

export interface ApiValidationDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  ok: false;
  error: string;
  details?: ApiValidationDetail[];
}

export interface CacheStats {
  totalRequests: number;
  hits: number;
  misses: number;
  evictions: number;
  hitRatio: number; // 0..1
  missRatio: number; // 0..1
}

export interface StepRecord {
  step: number;
  key: string;
  hit: boolean;
  evictedKey: string | null;
  state: string[]; // state[0] is next eviction victim
}

export interface SimulateRequest {
  algorithm: PolicyName;
  capacity: number;
  requests: string[];
  implementation?: ImplementationMode;
  includeSteps?: boolean;
}

export interface SimulationPolicyResult {
  algorithm: PolicyName;
  implementation: ImplementationMode;
  capacity: number;
  stats: CacheStats;
  steps: StepRecord[];
}

export interface SimulateResponse extends SimulationPolicyResult {
  ok: true;
}

export interface CompareRequest {
  capacity: number;
  requests: string[];
  algorithms?: PolicyName[];
  implementation?: ImplementationMode;
  includeSteps?: boolean;
}

export interface CompareResponse {
  ok: true;
  capacity: number;
  implementation: ImplementationMode;
  totalRequests: number;
  results: SimulationPolicyResult[];
}

export interface WorkloadRequest {
  type: WorkloadType;
  numRequests: number;
  universeSize: number;
  seed?: number;
  skew?: number;
  repeatProbability?: number;
  window?: number;
}

export interface WorkloadResponse {
  ok: true;
  description: string;
  requests: string[];
}

export interface SimulateWorkloadRequest extends WorkloadRequest {
  capacity: number;
  algorithms?: PolicyName[];
  implementation?: ImplementationMode;
}

export interface SimulateWorkloadResponse {
  ok: true;
  workloadDescription: string;
  numRequests: number;
  capacity: number;
  implementation: ImplementationMode;
  results: SimulationPolicyResult[];
}

export interface BenchmarkRequest {
  datasets?: LiveDataset[];
  workloads?: WorkloadType[];
  capacity?: number;
  universeSize?: number;
  seed?: number;
  warmupRuns?: number;
  measuredRuns?: number;
  memoryRuns?: number;
}

export interface BenchmarkRow {
  dataset: string;
  workload: string;
  requests: number;
  capacity: number;
  policy: PolicyName;
  implementation: ImplementationMode;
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
  hitRatio: number; // 0..1
}

export interface BenchmarkSuitesResponse {
  ok: true;
  suites: string[];
}

export interface BenchmarkEnvironment {
  javaVersion?: string;
  jvm?: string;
  os?: string;
  cpuCores?: string;
  maxHeapMB?: string;
  gc?: string;
  generatedAt?: string;
}

export interface BenchmarkSuiteConfig {
  warmupRuns?: number;
  measuredRuns?: number;
  memoryRuns?: number;
  capacity?: number;
  universeSize?: number;
}

export interface SavedBenchmarkResponse {
  ok: true;
  suite: string;
  tool?: string;
  environment?: BenchmarkEnvironment;
  config?: BenchmarkSuiteConfig;
  results: BenchmarkRow[];
}

export interface LiveBenchmarkResponse {
  ok: true;
  results: BenchmarkRow[];
}

export interface ActivityHistoryItem {
  id: string;
  timestamp: string;
  kind: "simulate" | "compare" | "workload";
  label: string;
  capacity: number;
  implementation: ImplementationMode;
  totalRequests: number;
  bestPolicy: PolicyName;
  hitRatio: number; // 0..1
  hits: number;
  misses: number;
  evictions: number;
}
