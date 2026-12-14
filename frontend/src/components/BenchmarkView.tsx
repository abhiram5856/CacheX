import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ChartNoAxesCombined,
  Flame,
  Loader2,
  Play,
  RefreshCw,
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
  AXIS_TICK_STYLE,
  CHART_TOOLTIP_STYLE,
  SUITE_DESCRIPTIONS,
  WORKLOAD_CATALOG,
  formatBytes,
  formatHitRatio,
  formatLatencyNs,
  formatThroughput,
  pairBenchmarkRows,
  parseStrictInt,
} from "../utils/cacheHelpers";
import { VerdictStrip } from "./InsightComponents";
import { EmptyStateCard, ErrorBanner, LoadingPanel } from "./StatusStates";

type BenchmarkSourceMode = "saved" | "live";
type LatencyChartMode = "latency" | "speedup";

export function BenchmarkView() {
  const [sourceMode, setSourceMode] = useState<BenchmarkSourceMode>("saved");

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

  const [datasetFilter, setDatasetFilter] = useState<string>("ALL");
  const [workloadFilter, setWorkloadFilter] = useState<string>("ALL");
  const [latencyChartMode, setLatencyChartMode] =
    useState<LatencyChartMode>("latency");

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
      setLiveError("Select at least one workload.");
      return;
    }

    const capacity = parseStrictInt(liveCapacityInput);
    const universeSize = parseStrictInt(liveUniverseInput);
    const seed = parseStrictInt(liveSeedInput, true);
    const warmupRuns = parseStrictInt(liveWarmupInput);
    const measuredRuns = parseStrictInt(liveMeasuredInput);
    const memoryRuns = parseStrictInt(liveMemoryInput);

    if (capacity === null || capacity < 0) {
      setLiveError("Capacity must be 0 or greater.");
      return;
    }
    if (universeSize === null || universeSize < 1) {
      setLiveError("Universe size must be at least 1.");
      return;
    }
    if (seed === null) {
      setLiveError("Seed must be a valid integer.");
      return;
    }
    if (warmupRuns === null || warmupRuns < 0 || warmupRuns > 20) {
      setLiveError("Warmup runs must be between 0 and 20.");
      return;
    }
    if (measuredRuns === null || measuredRuns < 1 || measuredRuns > 30) {
      setLiveError("Measured runs must be between 1 and 30.");
      return;
    }
    if (memoryRuns === null || memoryRuns < 0 || memoryRuns > 10) {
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
        "Reference O(n) ms": p.reference
          ? Number((p.reference.medianNs / 1_000_000).toFixed(4))
          : 0,
        "Optimized O(1) ms": p.optimized
          ? Number((p.optimized.medianNs / 1_000_000).toFixed(4))
          : 0,
        "Speedup (x)": p.speedup !== null ? Number(p.speedup.toFixed(1)) : 0,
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
      })),
    [chartPairedSubset]
  );

  const benchmarkVerdict = useMemo(() => {
    if (filteredPaired.length === 0) return null;
    const withSpeedup = filteredPaired.filter(
      (r) => r.speedup !== null && r.reference && r.optimized
    );
    const bestSpeed = withSpeedup.reduce(
      (best, cur) =>
        (cur.speedup ?? 0) > (best?.speedup ?? 0) ? cur : best,
      withSpeedup[0] ?? null
    );
    if (!bestSpeed || !bestSpeed.reference || !bestSpeed.optimized) {
      return null;
    }

    return {
      title: `Peak speedup: ${(bestSpeed.speedup ?? 1).toFixed(1)}x (${bestSpeed.dataset} · ${bestSpeed.workloadShort} · ${bestSpeed.policy})`,
      detail: `${formatLatencyNs(bestSpeed.reference.medianNs)} O(n) → ${formatLatencyNs(bestSpeed.optimized.medianNs)} O(1)`,
    };
  }, [filteredPaired]);

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-800 bg-[#0f1420] p-0.5">
          <button
            type="button"
            onClick={() => setSourceMode("saved")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              sourceMode === "saved"
                ? "bg-slate-800 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Saved Suites (E1-E5)
          </button>
          <button
            type="button"
            onClick={() => setSourceMode("live")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              sourceMode === "live"
                ? "bg-slate-800 text-emerald-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Live Benchmark
          </button>
        </div>

        {sourceMode === "saved" && (
          <button
            type="button"
            onClick={() => void loadSuitesAndDefault()}
            disabled={isLoading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0f1420] px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-700 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            Refresh Suites
          </button>
        )}
      </section>

      {sourceMode === "saved" ? (
        <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <div className="grid gap-4 lg:grid-cols-3">
            <div>
              <label
                htmlFor="saved-suite-select"
                className="block text-xs font-medium text-slate-400"
              >
                Benchmark Suite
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
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
              >
                {(suites.length > 0 ? suites : [selectedSuite]).map((s) => (
                  <option key={s} value={s}>
                    {SUITE_DESCRIPTIONS[s]
                      ? `${s} — ${SUITE_DESCRIPTIONS[s]}`
                      : s}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0a0e17] px-4 py-3 lg:col-span-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Environment {loadedSuiteName ? `(${loadedSuiteName})` : ""}
              </p>
              {savedEnv ? (
                <div className="mt-1.5 grid gap-2 text-xs text-slate-300 sm:grid-cols-3">
                  <span>
                    Java {savedEnv.javaVersion ?? "?"} ({savedEnv.jvm ?? "JVM"})
                  </span>
                  <span>
                    {savedEnv.os ?? "?"} · {savedEnv.cpuCores ?? "?"} cores
                  </span>
                  <span>
                    cap {savedConfig?.capacity ?? "?"}, warmup{" "}
                    {savedConfig?.warmupRuns ?? "?"}, runs{" "}
                    {savedConfig?.measuredRuns ?? "?"}
                  </span>
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">
                  Select a suite to inspect hardware &amp; JVM details.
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
        <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">
                Live Benchmark (SMALL / MEDIUM)
              </h3>
            </div>
            {liveExecutedAt && (
              <span className="text-xs text-emerald-400">
                Last run {liveExecutedAt}
              </span>
            )}
          </div>

          <form onSubmit={handleRunLiveBenchmark} className="mt-4 space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <span className="block text-xs font-medium text-slate-400">
                  Dataset
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(["SMALL", "MEDIUM"] as const).map((ds) => (
                    <button
                      key={ds}
                      type="button"
                      onClick={() => setLiveDataset(ds)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                        liveDataset === ds
                          ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
                          : "border-slate-800 bg-[#0a0e17] text-slate-400 hover:text-slate-200"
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
                  className="block text-xs font-medium text-slate-400"
                >
                  Capacity (&ge; 0)
                </label>
                <input
                  id="live-bench-cap"
                  type="number"
                  min={0}
                  value={liveCapacityInput}
                  onChange={(e) => setLiveCapacityInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
                />
              </div>

              <div>
                <label
                  htmlFor="live-bench-universe"
                  className="block text-xs font-medium text-slate-400"
                >
                  Universe Size
                </label>
                <input
                  id="live-bench-universe"
                  type="number"
                  min={1}
                  value={liveUniverseInput}
                  onChange={(e) => setLiveUniverseInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
                />
              </div>

              <div>
                <label
                  htmlFor="live-bench-seed"
                  className="block text-xs font-medium text-slate-400"
                >
                  Seed
                </label>
                <input
                  id="live-bench-seed"
                  type="number"
                  value={liveSeedInput}
                  onChange={(e) => setLiveSeedInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
                />
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="sm:col-span-3">
                <span className="block text-xs font-medium text-slate-400">
                  Workloads
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {WORKLOAD_CATALOG.map((w) => {
                    const active = liveWorkloads.includes(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleLiveWorkload(w.id)}
                        className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                          active
                            ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300"
                            : "border-slate-800 bg-[#0a0e17] text-slate-400 hover:border-slate-700"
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
                  className="block text-xs font-medium text-slate-400"
                >
                  Warmup (0-20)
                </label>
                <input
                  id="live-bench-warmup"
                  type="number"
                  min={0}
                  max={20}
                  value={liveWarmupInput}
                  onChange={(e) => setLiveWarmupInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
                />
              </div>

              <div>
                <label
                  htmlFor="live-bench-measured"
                  className="block text-xs font-medium text-slate-400"
                >
                  Measured (1-30)
                </label>
                <input
                  id="live-bench-measured"
                  type="number"
                  min={1}
                  max={30}
                  value={liveMeasuredInput}
                  onChange={(e) => setLiveMeasuredInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
                />
              </div>

              <div>
                <label
                  htmlFor="live-bench-memory"
                  className="block text-xs font-medium text-slate-400"
                >
                  Memory (0-10)
                </label>
                <input
                  id="live-bench-memory"
                  type="number"
                  min={0}
                  max={10}
                  value={liveMemoryInput}
                  onChange={(e) => setLiveMemoryInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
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
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {liveLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {liveLoading ? "Running..." : "Run Live Benchmark"}
            </button>
          </form>
        </section>
      )}

      {isLoading && (
        <LoadingPanel
          title={
            sourceMode === "saved"
              ? `Loading ${selectedSuite}...`
              : `Running live ${liveDataset} benchmark...`
          }
        />
      )}

      {!isLoading && activeRows.length === 0 && (
        <EmptyStateCard
          icon={ChartNoAxesCombined}
          title={
            sourceMode === "saved"
              ? "No saved benchmark rows"
              : "No live benchmark run yet"
          }
          description={
            sourceMode === "saved"
              ? "Select a saved suite or ensure FastAPI is running."
              : "Configure dataset and click Run Live Benchmark above."
          }
        />
      )}

      {!isLoading && activeRows.length > 0 && (
        <>
          {/* Filter Bar */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0f1420] px-4 py-3">
            <span className="text-xs text-slate-300 tabular-nums">
              {sourceMode === "saved"
                ? `Saved: ${loadedSuiteName ?? selectedSuite}`
                : `Live (${liveExecutedAt ?? "now"})`}{" "}
              · {filteredPaired.length} pair
              {filteredPaired.length === 1 ? "" : "s"}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by dataset"
                value={datasetFilter}
                onChange={(e) => setDatasetFilter(e.target.value)}
                className="rounded-md border border-slate-800 bg-[#0a0e17] px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-cyan-500/60"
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
                className="rounded-md border border-slate-800 bg-[#0a0e17] px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-cyan-500/60"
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

          {benchmarkVerdict && (
            <VerdictStrip
              tone="accent"
              title={benchmarkVerdict.title}
              detail={benchmarkVerdict.detail}
            />
          )}

          {/* KPI Summary Cards */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                title: "Peak Speedup",
                value:
                  peakSpeedup !== null ? `${peakSpeedup.toFixed(1)}x` : "--",
                description: "Ref O(n) / Opt O(1)",
                color: "text-cyan-400",
              },
              {
                title: "Fastest Median",
                value:
                  fastestOptMedianNs !== null
                    ? formatLatencyNs(fastestOptMedianNs)
                    : "--",
                description: "Lowest O(1) duration",
                color: "text-slate-100",
              },
              {
                title: "Peak Throughput",
                value:
                  peakOptThroughput !== null
                    ? formatThroughput(peakOptThroughput)
                    : "--",
                description: "Max measured ops/sec",
                color: "text-emerald-400",
              },
              {
                title: "Max Retained Heap",
                value:
                  maxRetainedHeap !== null ? formatBytes(maxRetainedHeap) : "--",
                description: "Live cache footprint",
                color: "text-purple-400",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-4"
              >
                <p className="text-xs text-slate-400">{card.title}</p>
                <h3
                  className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${card.color}`}
                >
                  {card.value}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {card.description}
                </p>
              </div>
            ))}
          </section>

          {/* Charts */}
          <section className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200">
                    {latencyChartMode === "latency"
                      ? "Median Latency (ms)"
                      : "Speedup Multiplier (x)"}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {latencyChartMode === "latency"
                      ? "Lower is faster"
                      : "Reference divided by Optimized"}
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-800 bg-[#0a0e17] p-0.5">
                  <button
                    type="button"
                    onClick={() => setLatencyChartMode("latency")}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      latencyChartMode === "latency"
                        ? "bg-slate-800 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Latency
                  </button>
                  <button
                    type="button"
                    onClick={() => setLatencyChartMode("speedup")}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      latencyChartMode === "speedup"
                        ? "bg-slate-800 text-emerald-300"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Speedup (x)
                  </button>
                </div>
              </div>
              <div className="mt-4 h-64 w-full rounded-lg border border-slate-800/80 bg-[#0a0e17] p-3">
                <ResponsiveContainer width="100%" height="100%">
                  {latencyChartMode === "latency" ? (
                    <BarChart data={latencyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="label"
                        stroke="#64748b"
                        tick={AXIS_TICK_STYLE}
                      />
                      <YAxis
                        stroke="#64748b"
                        tick={AXIS_TICK_STYLE}
                        unit="ms"
                      />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Legend
                        wrapperStyle={{ fontSize: "11.5px", color: "#94a3b8" }}
                      />
                      <Bar
                        dataKey="Reference O(n) ms"
                        fill="#fb7185"
                        radius={[3, 3, 0, 0]}
                      />
                      <Bar
                        dataKey="Optimized O(1) ms"
                        fill="#22d3ee"
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  ) : (
                    <BarChart data={latencyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="label"
                        stroke="#64748b"
                        tick={AXIS_TICK_STYLE}
                      />
                      <YAxis
                        stroke="#64748b"
                        tick={AXIS_TICK_STYLE}
                        unit="x"
                      />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        formatter={(value) => [`${value}x faster`, "Speedup"]}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: "11.5px", color: "#94a3b8" }}
                      />
                      <Bar
                        dataKey="Speedup (x)"
                        fill="#34d399"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-200">
                  Retained Heap Memory (KB)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Reference vs Optimized footprint
                </p>
              </div>
              <div className="mt-4 h-64 w-full rounded-lg border border-slate-800/80 bg-[#0a0e17] p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={memoryAndHitChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="label"
                      stroke="#64748b"
                      tick={AXIS_TICK_STYLE}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={AXIS_TICK_STYLE}
                      unit="KB"
                    />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    <Legend
                      wrapperStyle={{ fontSize: "11.5px", color: "#94a3b8" }}
                    />
                    <Bar
                      dataKey="Ref Heap (KB)"
                      fill="#94a3b8"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="Opt Heap (KB)"
                      fill="#c084fc"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Metrics Table */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
            <h3 className="text-sm font-semibold text-slate-200">
              Benchmark Metrics
            </h3>
            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-800/80">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#0a0e17] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Dataset</th>
                    <th className="px-3 py-2.5 font-medium">Workload</th>
                    <th className="px-3 py-2.5 font-medium">Cap</th>
                    <th className="px-3 py-2.5 font-medium">Policy</th>
                    <th className="px-3 py-2.5 font-medium">Ref Median</th>
                    <th className="px-3 py-2.5 font-medium">Opt Median</th>
                    <th className="px-3 py-2.5 font-medium">Speedup</th>
                    <th className="px-3 py-2.5 font-medium">Throughput</th>
                    <th className="px-3 py-2.5 font-medium">CV%</th>
                    <th className="px-3 py-2.5 font-medium">Heap Ref / Opt</th>
                    <th className="px-3 py-2.5 font-medium">Alloc / Run</th>
                    <th className="px-3 py-2.5 font-medium">Hit Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-[#0c101a] tabular-nums">
                  {filteredPaired.map((row) => {
                    const primary = row.optimized ?? row.reference;
                    if (!primary) return null;
                    return (
                      <tr key={row.key} className="hover:bg-slate-800/30">
                        <td className="px-3 py-2.5 font-medium text-slate-200">
                          {row.dataset}
                          <span className="block text-[10px] font-normal text-slate-500">
                            {row.requests.toLocaleString()} req
                          </span>
                        </td>
                        <td
                          className="px-3 py-2.5 text-slate-300"
                          title={row.workload}
                        >
                          {row.workloadShort}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-300">
                          {row.capacity}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-cyan-300">
                          {row.policy}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-rose-300">
                          {row.reference
                            ? formatLatencyNs(row.reference.medianNs)
                            : "--"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-cyan-300">
                          {row.optimized
                            ? formatLatencyNs(row.optimized.medianNs)
                            : "--"}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-emerald-300">
                          {row.speedup !== null
                            ? `${row.speedup.toFixed(1)}x`
                            : "--"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-200">
                          {row.optimized
                            ? formatThroughput(row.optimized.throughputOpsPerSec)
                            : "--"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-400">
                          {row.optimized
                            ? `${row.optimized.cvPercent.toFixed(1)}%`
                            : "--"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-purple-300">
                          {row.reference
                            ? formatBytes(row.reference.retainedHeapBytes)
                            : "--"}{" "}
                          /{" "}
                          {row.optimized
                            ? formatBytes(row.optimized.retainedHeapBytes)
                            : "--"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-300">
                          {row.optimized
                            ? formatBytes(row.optimized.allocatedBytesPerRun)
                            : "--"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-100">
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
