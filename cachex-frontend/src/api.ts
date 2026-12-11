import type {
  Algorithm,
  CompareResponse,
  DatasetName,
  HealthResponse,
  Implementation,
  SavedBenchmarkResponse,
  SimulateResponse,
  SimulateWorkloadResponse,
  WorkloadResponse,
  WorkloadType,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, "") ?? "";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail =
      (data as { error?: string; detail?: string }).error ||
      (data as { detail?: string }).detail ||
      `Request failed (${res.status})`;
    throw new Error(detail);
  }
  return data as T;
}

export function getHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health");
}

export function simulatePolicy(body: {
  algorithm: Algorithm;
  capacity: number;
  requests: string[];
  implementation: Implementation;
  includeSteps: boolean;
}): Promise<SimulateResponse> {
  return requestJson<SimulateResponse>("/api/simulate", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function comparePolicies(body: {
  algorithms?: Algorithm[];
  capacity: number;
  requests: string[];
  implementation: Implementation;
  includeSteps: boolean;
}): Promise<CompareResponse> {
  return requestJson<CompareResponse>("/api/compare", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function generateWorkload(body: {
  type: WorkloadType;
  numRequests: number;
  universeSize: number;
  seed: number;
  skew?: number;
  repeatProbability?: number;
  window?: number;
}): Promise<WorkloadResponse> {
  return requestJson<WorkloadResponse>("/api/workload", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function simulateWorkload(body: {
  workload: {
    type: WorkloadType;
    numRequests: number;
    universeSize: number;
    seed: number;
    skew?: number;
    repeatProbability?: number;
    window?: number;
  };
  capacity: number;
  algorithms?: Algorithm[];
  implementation: Implementation;
  includeSteps: boolean;
}): Promise<SimulateWorkloadResponse> {
  return requestJson<SimulateWorkloadResponse>("/api/simulate-workload", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function getSavedBenchmarks(suite = "e1-cap100"): Promise<SavedBenchmarkResponse> {
  return requestJson<SavedBenchmarkResponse>(`/api/benchmarks/saved?suite=${encodeURIComponent(suite)}`);
}

export function runLiveBenchmark(body: {
  datasets: DatasetName[];
  workloads: WorkloadType[];
  capacity: number;
  universeSize: number;
  seed: number;
  warmupRuns: number;
  measuredRuns: number;
  memoryRuns: number;
}): Promise<{ ok: boolean; results: SavedBenchmarkResponse["results"] }> {
  return requestJson("/api/benchmark", {
    method: "POST",
    body: JSON.stringify(body),
  });
}
