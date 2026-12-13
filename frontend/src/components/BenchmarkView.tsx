import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Archive,
  ChartNoAxesCombined,
  Clock3,
  Cpu,
  Database,
  Flame,
  Loader2,
  Play,
  RefreshCw,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ApiError,
  fetchBenchmarkSuites,
  fetchSavedBenchmark,
  runLiveBenchmark,
} from "../services/api";
import type {
  BenchmarkEnvironment,
  BenchmarkRow,
  BenchmarkSuiteConfig,
  LiveDataset,
  WorkloadType,
} from "../types/cachex";
import {
  SUITE_DESCRIPTIONS,
  WORKLOAD_CATALOG,
  formatBytes,
  formatHitRatio,
  formatLatencyNs,
  formatThroughput,
  pairBenchmarkRows,
} from "../utils/cacheHelpers";
import { EmptyStateCard, ErrorBanner, LoadingPanel } from "./StatusStates";

type BenchmarkSourceMode = "saved" | "live";

export function BenchmarkView() {
  const [sourceMode, setSourceMode] = useState<BenchmarkSourceMode>("saved");

  // Saved suite state
  const [suites, setSuites] = useState<string[]>([]);
  const [selectedSuite, setSelectedSuite] = useState<string>("e1-cap100");
  const [suitesLoading, setSuitesLoading] = useState<boolean>(true);
  const [savedLoading, setSavedLoading] = useState<boolean>(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedRows, setSavedRows] = useState<BenchmarkRow[]>([]);
  const [savedEnv, setSavedEnv] = useState<BenchmarkEnvironment | null>(null);
  const [savedConfig, setSavedConfig] = useState<BenchmarkSuiteConfig | null>(
    null
  );
  const [loadedSuiteName, setLoadedSuiteName] = useState<string | null>(null);

  // Live benchmark state
  const [liveDataset, setLiveDataset] = useState<LiveDataset>("SMALL");
  const [liveWorkloads, setLiveWorkloads] = useState<WorkloadType[]>([
    "uniform",
    "zipfian",
    "recency",
    "sequential",
  ]);
  const [liveCapacityInput, setLiveCapacityInput] = useState<string>("100");
  const [liveUniverseInput, setLiveUniverseInput] = useState<string>("1000");
  const [liveSeedInput, setLiveSeedInput] = useState<string>("42");
  const [liveWarmupInput, setLiveWarmupInput] = useState<string>("3");
  const [liveMeasuredInput, setLiveMeasuredInput] = useState<string>("5");
  const [liveMemoryInput, setLiveMemoryInput] = useState<string>("2");
  const [liveLoading, setLiveLoading] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveRows, setLiveRows] = useState<BenchmarkRow[]>([]);
  const [liveExecutedAt, setLiveExecutedAt] = useState<string | null>(null);

  // Shared display filters
  const [datasetFilter, setDatasetFilter] = useState<string>("ALL");
  const [workloadFilter, setWorkloadFilter] = useState<string>("ALL");

  const loadSuiteData = useCallback(async (suiteName: string) => {
    setSavedLoading(true);
    setSavedError(null);
    try {
      const data = await fetchSavedBenchmark(suiteName);
      setSavedRows(data.results);
      setSavedEnv(data.environment ?? null);
      setSavedConfig(data.config ?? null);
      setLoadedSuiteName(data.suite);
      setDatasetFilter("ALL");
      setWorkloadFilter("ALL");
    } catch (err) {
      setSavedError(
        err instanceof ApiError
          ? err.message
          : `Failed to load saved suite '${suiteName}'.`
      );
    } finally {
      setSavedLoading(false);
    }
  }, []);

  const loadSuitesAndDefault = useCallback(async () => {
    setSuitesLoading(true);
    setSavedError(null);
    try {
      const res = await fetchBenchmarkSuites();
      setSuites(res.suites);
      const preferred = res.suites.includes("e1-cap100")
        ? "e1-cap100"
        : res.suites[0];
      if (preferred) {
        setSelectedSuite(preferred);
        await loadSuiteData(preferred);
      }
    } catch (err) {
      setSavedError(
        err instanceof ApiError
          ? err.message
          : "Unable to fetch saved benchmark suites from backend."
      );
    } finally {
      setSuitesLoading(false);
    }
  }, [loadSuiteData]);

  useEffect(() => {
    const controller = new AbortController();
    fetchBenchmarkSuites(controller.signal)
      .then((res) => {
        setSuites(res.suites);
        const preferred = res.suites.includes("e1-cap100")
          ? "e1-cap100"
          : res.suites[0];
        if (!preferred) return null;
        setSelectedSuite(preferred);
        return fetchSavedBenchmark(preferred, controller.signal);
      })
      .then((data) => {
        if (!data) return;
        setSavedRows(data.results);
        setSavedEnv(data.environment ?? null);
        setSavedConfig(data.config ?? null);
        setLoadedSuiteName(data.suite);
        setDatasetFilter("ALL");
        setWorkloadFilter("ALL");
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setSavedError(
          err instanceof ApiError
            ? err.message
            : "Unable to fetch saved benchmark suites from backend."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSuitesLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  async function handleRunLiveBenchmark(e?: React.FormEvent<HTMLFormElement>) {
    if (e) e.preventDefault();

    if (liveWorkloads.length === 0) {
      setLiveError("Select at least one workload for the live benchmark.");
      return;
    }

    const capacity = Number.parseInt(liveCapacityInput, 10);
    const universeSize = Number.parseInt(liveUniverseInput, 10);
    const seed = Number.parseInt(liveSeedInput, 10);
    const warmupRuns = Number.parseInt(liveWarmupInput, 10);
    const measuredRuns = Number.parseInt(liveMeasuredInput, 10);
    const memoryRuns = Number.parseInt(liveMemoryInput, 10);

    if (Number.isNaN(capacity) || capacity < 0) {
      setLiveError("Capacity must be 0 or greater.");
      return;
    }
    if (Number.isNaN(universeSize) || universeSize < 1) {
      setLiveError("Universe size must be at least 1.");
      return;
    }
    if (Number.isNaN(seed)) {
      setLiveError("Seed must be a valid integer.");
      return;
    }
    if (Number.isNaN(warmupRuns) || warmupRuns < 0 || warmupRuns > 20) {
      setLiveError("Warmup runs must be between 0 and 20.");
      return;
    }
    if (Number.isNaN(measuredRuns) || measuredRuns < 1 || measuredRuns > 30) {
      setLiveError("Measured runs must be between 1 and 30.");
      return;
    }
    if (Number.isNaN(memoryRuns) || memoryRuns < 0 || memoryRuns > 10) {
      setLiveError("Memory runs must be between 0 and 10.");
      return;
    }

    setLiveLoading(true);
    setLiveError(null);
    try {
      const response = await runLiveBenchmark({
        datasets: [liveDataset],
        workloads: liveWorkloads,
        capacity,
        universeSize,
        seed,
        warmupRuns,
        measuredRuns,
        memoryRuns,
      });
      setLiveRows(response.results);
      setLiveExecutedAt(new Date().toLocaleTimeString());
      setDatasetFilter("ALL");
      setWorkloadFilter("ALL");
    } catch (err) {
      setLiveError(
        err instanceof ApiError
          ? err.message
          : "Live benchmark execution failed."
      );
    } finally {
      setLiveLoading(false);
    }
  }

  function toggleLiveWorkload(w: WorkloadType) {
    setLiveWorkloads((prev) =>
      prev.includes(w) ? prev.filter((item) => item !== w) : [...prev, w]
    );
  }

  const activeRows = sourceMode === "saved" ? savedRows : liveRows;
  const activeError = sourceMode === "saved" ? savedError : liveError;
  const isLoading =
    sourceMode === "saved" ? suitesLoading || savedLoading : liveLoading;

  const availableDatasets = useMemo(
    () => Array.from(new Set(activeRows.map((r) => r.dataset))),
    [activeRows]
  );

  const pairedAll = useMemo(() => pairBenchmarkRows(activeRows), [activeRows]);

  const availableWorkloads = useMemo(
    () => Array.from(new Set(pairedAll.map((p) => p.workloadShort))),
    [pairedAll]
  );

  const filteredPaired = useMemo(
    () =>
      pairedAll.filter((item) => {
        if (datasetFilter !== "ALL" && item.dataset !== datasetFilter) {
          return false;
        }
        if (workloadFilter !== "ALL" && item.workloadShort !== workloadFilter) {
          return false;
        }
        return true;
      }),
    [pairedAll, datasetFilter, workloadFilter]
  );

  // KPI calculations strictly from real backend numbers
  const speedups = filteredPaired
    .map((p) => p.speedup)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const peakSpeedup = speedups.length > 0 ? Math.max(...speedups) : null;

  const optimizedRows = filteredPaired
    .map((p) => p.optimized)
    .filter((r): r is BenchmarkRow => Boolean(r));

  const fastestOptMedianNs =
    optimizedRows.length > 0
      ? Math.min(...optimizedRows.map((r) => r.medianNs))
      : null;

  const peakOptThroughput =
    optimizedRows.length > 0
      ? Math.max(...optimizedRows.map((r) => r.throughputOpsPerSec))
      : null;

  const allFilteredFlatRows = filteredPaired.flatMap((p) =>
    [p.reference, p.optimized].filter((r): r is BenchmarkRow => Boolean(r))
  );
  const maxRetainedHeap =
    allFilteredFlatRows.length > 0
      ? Math.max(...allFilteredFlatRows.map((r) => r.retainedHeapBytes))
      : null;

  const chartPairedSubset = useMemo(() => {
    // Keep chart readable: if multiple datasets exist and ALL is selected, prefer the largest dataset
    let subset = filteredPaired;
    if (datasetFilter === "ALL" && availableDatasets.length > 1) {
      const preferredDataset = availableDatasets[availableDatasets.length - 1];
      subset = filteredPaired.filter((p) => p.dataset === preferredDataset);
    }
    return subset.slice(0, 12);
  }, [filteredPaired, datasetFilter, availableDatasets]);

  const latencyChartData = useMemo(
    () =>
      chartPairedSubset.map((p) => ({
        label: `${p.workloadShort.slice(0, 4)}-${p.policy}`,
        fullLabel: `${p.dataset} • ${p.workloadShort} • ${p.policy}`,
        "Reference O(n) ms": p.reference
          ? Number((p.reference.medianNs / 1_000_000).toFixed(4))
          : 0,
        "Optimized O(1) ms": p.optimized
          ? Number((p.optimized.medianNs / 1_000_000).toFixed(4))
          : 0,
      })),
    [chartPairedSubset]
  );

  const memoryAndHitChartData = useMemo(
    () =>
      chartPairedSubset.map((p) => ({
        label: `${p.workloadShort.slice(0, 4)}-${p.policy}`,
        "Ref Heap (KB)": p.reference
          ? Number((p.reference.retainedHeapBytes / 1024).toFixed(2))
          : 0,
        "Opt Heap (KB)": p.optimized
          ? Number((p.optimized.retainedHeapBytes / 1024).toFixed(2))
          : 0,
        "Hit Ratio (%)": p.optimized
          ? Number((p.optimized.hitRatio * 100).toFixed(2))
          : p.reference
          ? Number((p.reference.hitRatio * 100).toFixed(2))
          : 0,
      })),
    [chartPairedSubset]
  );

  return (
    <>
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Benchmark Analytics
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Inspect measured Java engine latency, speedup, throughput, and heap
            memory across saved suites and live runs.
          </p>
        </div>

        {/* Distinct Saved vs Live Source Switcher */}
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#0e1728] p-1">
          <button
            type="button"
            onClick={() => setSourceMode("saved")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              sourceMode === "saved"
                ? "bg-cyan-500/15 text-cyan-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Saved Suites (E1–E5)
          </button>
          <button
            type="button"
            onClick={() => setSourceMode("live")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              sourceMode === "live"
                ? "bg-emerald-500/15 text-emerald-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Live Benchmark
          </button>
        </div>
      </section>

      {/* Controls Section */}
      {sourceMode === "saved" ? (
        <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  Saved Suite Data
                </span>
                <h3 className="font-semibold">Precomputed Benchmark Reports</h3>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Loaded directly from{" "}
                <code className="text-cyan-300">
                  GET /api/benchmarks/saved
                </code>{" "}
                (Role A&apos;s verified OpenJDK benchmark JSON files).
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadSuitesAndDefault()}
              disabled={isLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111c2e] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
              Refresh Suites
            </button>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-3">
            <div>
              <label
                htmlFor="saved-suite-select"
                className="block text-xs font-medium text-slate-300"
              >
                Select Saved Suite
              </label>
              <select
                id="saved-suite-select"
                value={selectedSuite}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedSuite(next);
                  void loadSuiteData(next);
                }}
                disabled={suites.length === 0 || isLoading}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
              >
                {(suites.length > 0 ? suites : [selectedSuite]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-slate-500">
                {SUITE_DESCRIPTIONS[selectedSuite] ??
                  "Precomputed Java benchmark output"}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4 lg:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recorded Benchmark Environment{" "}
                {loadedSuiteName ? `(${loadedSuiteName})` : ""}
              </p>
              {savedEnv ? (
                <div className="mt-2 grid gap-2 text-xs text-slate-300 sm:grid-cols-3">
                  <div>
                    <span className="text-slate-500">JVM: </span>
                    Java {savedEnv.javaVersion ?? "?"} ({savedEnv.jvm ?? "JVM"})
                  </div>
                  <div>
                    <span className="text-slate-500">Hardware: </span>
                    {savedEnv.os ?? "?"} • {savedEnv.cpuCores ?? "?"} cores
                  </div>
                  <div>
                    <span className="text-slate-500">Config: </span>
                    cap={savedConfig?.capacity ?? "?"}, warmup=
                    {savedConfig?.warmupRuns ?? "?"}, measured=
                    {savedConfig?.measuredRuns ?? "?"}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  Select a saved suite to inspect JVM and hardware metadata.
                </p>
              )}
            </div>
          </div>

          {activeError && (
            <div className="mt-4">
              <ErrorBanner
                message={activeError}
                onRetry={() => void loadSuiteData(selectedSuite)}
              />
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  Live Engine Run
                </span>
                <h3 className="font-semibold">
                  On-Demand Live Benchmark (POST /api/benchmark)
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Spawns the Java engine to measure real wall-clock latency,
                throughput, and memory. Restricted to{" "}
                <code className="text-emerald-300">SMALL</code> (1,000 req) and{" "}
                <code className="text-emerald-300">MEDIUM</code> (10,000 req)
                datasets by the backend.
              </p>
            </div>
            {liveExecutedAt && (
              <span className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                Last live run at {liveExecutedAt}
              </span>
            )}
          </div>

          <form onSubmit={handleRunLiveBenchmark} className="mt-5 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <span className="block text-xs font-medium text-slate-300">
                  Dataset Size
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(["SMALL", "MEDIUM"] as const).map((ds) => (
                    <button
                      key={ds}
                      type="button"
                      onClick={() => setLiveDataset(ds)}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        liveDataset === ds
                          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                          : "border-slate-800 bg-[#0a1220] text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      {ds} ({ds === "SMALL" ? "1k" : "10k"})
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="live-bench-cap"
                  className="block text-xs font-medium text-slate-300"
                >
                  Capacity (&ge; 0)
                </label>
                <input
                  id="live-bench-cap"
                  type="number"
                  min={0}
                  value={liveCapacityInput}
                  onChange={(e) => setLiveCapacityInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label
                  htmlFor="live-bench-universe"
                  className="block text-xs font-medium text-slate-300"
                >
                  Universe Size (&ge; 1)
                </label>
                <input
                  id="live-bench-universe"
                  type="number"
                  min={1}
                  value={liveUniverseInput}
                  onChange={(e) => setLiveUniverseInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label
                  htmlFor="live-bench-seed"
                  className="block text-xs font-medium text-slate-300"
                >
                  Seed
                </label>
                <input
                  id="live-bench-seed"
                  type="number"
                  value={liveSeedInput}
                  onChange={(e) => setLiveSeedInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <div className="sm:col-span-3">
                <span className="block text-xs font-medium text-slate-300">
                  Workloads to Benchmark
                </span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {WORKLOAD_CATALOG.map((w) => {
                    const active = liveWorkloads.includes(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleLiveWorkload(w.id)}
                        className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                          active
                            ? "border-cyan-400/40 bg-cyan-400/15 text-cyan-200"
                            : "border-slate-800 bg-[#0a1220] text-slate-400 hover:border-slate-700"
                        }`}
                      >
                        {w.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="live-bench-warmup"
                  className="block text-xs font-medium text-slate-300"
                >
                  Warmup (0–20)
                </label>
                <input
                  id="live-bench-warmup"
                  type="number"
                  min={0}
                  max={20}
                  value={liveWarmupInput}
                  onChange={(e) => setLiveWarmupInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label
                  htmlFor="live-bench-measured"
                  className="block text-xs font-medium text-slate-300"
                >
                  Measured (1–30)
                </label>
                <input
                  id="live-bench-measured"
                  type="number"
                  min={1}
                  max={30}
                  value={liveMeasuredInput}
                  onChange={(e) => setLiveMeasuredInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>

              <div>
                <label
                  htmlFor="live-bench-memory"
                  className="block text-xs font-medium text-slate-300"
                >
                  Memory Runs (0–10)
                </label>
                <input
                  id="live-bench-memory"
                  type="number"
                  min={0}
                  max={10}
                  value={liveMemoryInput}
                  onChange={(e) => setLiveMemoryInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>
            </div>

            {activeError && (
              <ErrorBanner
                message={activeError}
                onRetry={() => void handleRunLiveBenchmark()}
              />
            )}

            <button
              type="submit"
              disabled={liveLoading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {liveLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {liveLoading ? "Running Live Benchmark..." : "Run Live Benchmark"}
            </button>
          </form>
        </section>
      )}

      {isLoading && (
        <LoadingPanel
          title={
            sourceMode === "saved"
              ? `Loading saved benchmark suite '${selectedSuite}'...`
              : `Running live ${liveDataset} benchmark in Java engine...`
          }
          description={
            sourceMode === "saved"
              ? "Fetching verified benchmark JSON from /api/benchmarks/saved."
              : "Executing warmup, timed runs, and memory profiling via /api/benchmark."
          }
        />
      )}

      {!isLoading && activeRows.length === 0 && (
        <EmptyStateCard
          icon={ChartNoAxesCombined}
          title={
            sourceMode === "saved"
              ? "No saved benchmark rows loaded"
              : "No live benchmark run yet"
          }
          description={
            sourceMode === "saved"
              ? "Select a saved suite above or verify that the FastAPI backend is running."
              : "Configure dataset (SMALL or MEDIUM) and workloads above, then click Run Live Benchmark."
          }
        />
      )}

      {!isLoading && activeRows.length > 0 && (
        <>
          {/* Filter Bar */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0e1728] px-5 py-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  sourceMode === "saved"
                    ? "bg-cyan-400/15 text-cyan-300"
                    : "bg-emerald-400/15 text-emerald-300"
                }`}
              >
                {sourceMode === "saved"
                  ? `SAVED: ${loadedSuiteName ?? selectedSuite}`
                  : `LIVE RESULT (${liveExecutedAt ?? "now"})`}
              </span>
              <span className="text-slate-400">
                Showing {filteredPaired.length} Reference vs Optimized pairs (
                {allFilteredFlatRows.length} rows)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by dataset"
                value={datasetFilter}
                onChange={(e) => setDatasetFilter(e.target.value)}
                className="rounded-lg border border-slate-800 bg-[#0a1220] px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-cyan-400/60"
              >
                <option value="ALL">All Datasets</option>
                {availableDatasets.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by workload"
                value={workloadFilter}
                onChange={(e) => setWorkloadFilter(e.target.value)}
                className="rounded-lg border border-slate-800 bg-[#0a1220] px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-cyan-400/60"
              >
                <option value="ALL">All Workloads</option>
                {availableWorkloads.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* KPI Summary Cards */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                title: "Peak Algorithmic Speedup",
                value:
                  peakSpeedup !== null ? `${peakSpeedup.toFixed(1)}x` : "--",
                description: "Ref O(n) median / Opt O(1) median",
                icon: Zap,
                color: "text-cyan-400",
                bg: "bg-cyan-400/10",
              },
              {
                title: "Fastest Optimized Median",
                value:
                  fastestOptMedianNs !== null
                    ? formatLatencyNs(fastestOptMedianNs)
                    : "--",
                description: "Lowest measured run median across selection",
                icon: Clock3,
                color: "text-blue-400",
                bg: "bg-blue-400/10",
              },
              {
                title: "Peak Optimized Throughput",
                value:
                  peakOptThroughput !== null
                    ? formatThroughput(peakOptThroughput)
                    : "--",
                description: "Maximum measured ops/sec",
                icon: Activity,
                color: "text-emerald-400",
                bg: "bg-emerald-400/10",
              },
              {
                title: "Max Retained Heap",
                value:
                  maxRetainedHeap !== null ? formatBytes(maxRetainedHeap) : "--",
                description: "Measured JVM retained heap footprint",
                icon: Database,
                color: "text-purple-400",
                bg: "bg-purple-400/10",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-2xl border border-slate-800 bg-[#0e1728] p-5"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-400">{card.title}</p>
                    <div className={`rounded-xl p-2.5 ${card.bg}`}>
                      <Icon className={`h-5 w-5 ${card.color}`} />
                    </div>
                  </div>
                  <h3 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
                    {card.value}
                  </h3>
                  <p className="mt-2 text-xs text-slate-500">
                    {card.description}
                  </p>
                </div>
              );
            })}
          </section>

          {/* Charts */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold">
                    Reference O(n) vs Optimized O(1) Median Latency
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Measured median run duration in milliseconds (lower is
                    faster)
                  </p>
                </div>
                <Cpu className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="mt-5 h-72 w-full rounded-xl border border-slate-800 bg-[#0a1220] p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={latencyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="label"
                      stroke="#94a3b8"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      unit="ms"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0e1728",
                        borderColor: "#1e293b",
                        borderRadius: "0.75rem",
                        color: "#f1f5f9",
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: "12px", color: "#cbd5e1" }}
                    />
                    <Bar
                      dataKey="Reference O(n) ms"
                      fill="#fb7185"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Optimized O(1) ms"
                      fill="#22d3ee"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold">
                    Retained Heap Memory: Reference vs Optimized
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Space-time trade-off measured in KB by Role A MemoryMeter
                  </p>
                </div>
                <Database className="h-4 w-4 text-purple-400" />
              </div>
              <div className="mt-5 h-72 w-full rounded-xl border border-slate-800 bg-[#0a1220] p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={memoryAndHitChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="label"
                      stroke="#94a3b8"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      unit="KB"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0e1728",
                        borderColor: "#1e293b",
                        borderRadius: "0.75rem",
                        color: "#f1f5f9",
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: "12px", color: "#cbd5e1" }}
                    />
                    <Bar
                      dataKey="Ref Heap (KB)"
                      fill="#94a3b8"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Opt Heap (KB)"
                      fill="#c084fc"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Full Paired Results Table */}
          <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">
                  Detailed Benchmark Metrics Table
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Real measurements returned by the backend (speedup = Reference
                  median / Optimized median)
                </p>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#111c2e] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-3 font-medium">Dataset</th>
                    <th className="px-3 py-3 font-medium">Workload</th>
                    <th className="px-3 py-3 font-medium">Cap</th>
                    <th className="px-3 py-3 font-medium">Policy</th>
                    <th className="px-3 py-3 font-medium">Ref Median</th>
                    <th className="px-3 py-3 font-medium">Opt Median</th>
                    <th className="px-3 py-3 font-medium">Speedup</th>
                    <th className="px-3 py-3 font-medium">Opt Throughput</th>
                    <th className="px-3 py-3 font-medium">Opt CV%</th>
                    <th className="px-3 py-3 font-medium">
                      Heap (Ref / Opt)
                    </th>
                    <th className="px-3 py-3 font-medium">Opt Alloc/Run</th>
                    <th className="px-3 py-3 font-medium">Hit Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                  {filteredPaired.map((row) => {
                    const primary = row.optimized ?? row.reference;
                    if (!primary) return null;
                    return (
                      <tr key={row.key} className="hover:bg-[#111c2e]/60">
                        <td className="px-3 py-3 font-semibold text-slate-200">
                          {row.dataset}
                          <span className="block text-[10px] font-normal text-slate-500">
                            {row.requests.toLocaleString()} req
                          </span>
                        </td>
                        <td
                          className="px-3 py-3 text-slate-300"
                          title={row.workload}
                        >
                          {row.workloadShort}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-300">
                          {row.capacity}
                        </td>
                        <td className="px-3 py-3 font-semibold text-cyan-300">
                          {row.policy}
                        </td>
                        <td className="px-3 py-3 font-mono text-rose-300">
                          {row.reference
                            ? formatLatencyNs(row.reference.medianNs)
                            : "--"}
                        </td>
                        <td className="px-3 py-3 font-mono text-cyan-300">
                          {row.optimized
                            ? formatLatencyNs(row.optimized.medianNs)
                            : "--"}
                        </td>
                        <td className="px-3 py-3 font-mono font-semibold text-emerald-300">
                          {row.speedup !== null
                            ? `${row.speedup.toFixed(1)}x`
                            : "--"}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-200">
                          {row.optimized
                            ? formatThroughput(row.optimized.throughputOpsPerSec)
                            : "--"}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-400">
                          {row.optimized
                            ? `${row.optimized.cvPercent.toFixed(1)}%`
                            : "--"}
                        </td>
                        <td className="px-3 py-3 font-mono text-purple-300">
                          {row.reference
                            ? formatBytes(row.reference.retainedHeapBytes)
                            : "--"}{" "}
                          /{" "}
                          {row.optimized
                            ? formatBytes(row.optimized.retainedHeapBytes)
                            : "--"}
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-300">
                          {row.optimized
                            ? formatBytes(row.optimized.allocatedBytesPerRun)
                            : "--"}
                        </td>
                        <td className="px-3 py-3 font-mono font-semibold text-cyan-200">
                          {formatHitRatio(primary.hitRatio)}
                          <span className="block text-[10px] font-normal text-slate-500">
                            {primary.hits.toLocaleString()}H /{" "}
                            {primary.misses.toLocaleString()}M /{" "}
                            {primary.evictions.toLocaleString()}E
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
