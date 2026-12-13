import type {
  ApiErrorBody,
  ApiValidationDetail,
  BenchmarkRequest,
  BenchmarkSuitesResponse,
  CompareRequest,
  CompareResponse,
  HealthResponse,
  LiveBenchmarkResponse,
  SavedBenchmarkResponse,
  SimulateRequest,
  SimulateResponse,
  SimulateWorkloadRequest,
  SimulateWorkloadResponse,
  WorkloadRequest,
  WorkloadResponse,
} from "../types/cachex";

const rawBase = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
export const API_BASE = rawBase.trim().replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  isNetworkError: boolean;
  details?: ApiValidationDetail[];

  constructor(
    message: string,
    status: number,
    options?: { isNetworkError?: boolean; details?: ApiValidationDetail[] }
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNetworkError = options?.isNetworkError ?? false;
    this.details = options?.details;
  }
}

function buildUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  allowNonOkJson?: boolean
): Promise<T> {
  const url = buildUrl(path);
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    const targetHint = API_BASE || "Vite proxy (/api -> http://127.0.0.1:8000)";
    throw new ApiError(
      `Unable to reach CacheX backend at ${targetHint}. Ensure the FastAPI server is running.`,
      0,
      { isNetworkError: true }
    );
  }

  let parsed: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ApiError(
        `Unexpected non-JSON response from backend (HTTP ${response.status}).`,
        response.status
      );
    }
  }

  if (allowNonOkJson && parsed && typeof parsed === "object") {
    return parsed as T;
  }

  if (!response.ok) {
    const errBody = parsed as Partial<ApiErrorBody> | null;
    const message =
      errBody && typeof errBody.error === "string" && errBody.error.trim()
        ? errBody.error
        : `Request failed with HTTP ${response.status}`;
    throw new ApiError(message, response.status, {
      details: Array.isArray(errBody?.details) ? errBody.details : undefined,
    });
  }

  return parsed as T;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  // /health returns 503 with JSON diagnostic body when jar or Java is missing
  return requestJson<HealthResponse>("/health", { method: "GET", signal }, true);
}

export function runSimulate(
  payload: SimulateRequest,
  signal?: AbortSignal
): Promise<SimulateResponse> {
  return requestJson<SimulateResponse>("/api/simulate", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export function runCompare(
  payload: CompareRequest,
  signal?: AbortSignal
): Promise<CompareResponse> {
  return requestJson<CompareResponse>("/api/compare", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export function generateWorkload(
  payload: WorkloadRequest,
  signal?: AbortSignal
): Promise<WorkloadResponse> {
  return requestJson<WorkloadResponse>("/api/workload", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export function simulateWorkload(
  payload: SimulateWorkloadRequest,
  signal?: AbortSignal
): Promise<SimulateWorkloadResponse> {
  return requestJson<SimulateWorkloadResponse>("/api/simulate-workload", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export function fetchBenchmarkSuites(
  signal?: AbortSignal
): Promise<BenchmarkSuitesResponse> {
  return requestJson<BenchmarkSuitesResponse>("/api/benchmarks/suites", {
    method: "GET",
    signal,
  });
}

export function fetchSavedBenchmark(
  suite: string,
  signal?: AbortSignal
): Promise<SavedBenchmarkResponse> {
  const params = new URLSearchParams({ suite });
  return requestJson<SavedBenchmarkResponse>(
    `/api/benchmarks/saved?${params.toString()}`,
    { method: "GET", signal }
  );
}

export function runLiveBenchmark(
  payload: BenchmarkRequest,
  signal?: AbortSignal
): Promise<LiveBenchmarkResponse> {
  return requestJson<LiveBenchmarkResponse>("/api/benchmark", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}
