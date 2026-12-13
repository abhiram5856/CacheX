import { useMemo, useState } from "react";
import {
  ArrowRight,
  FlaskConical,
  Loader2,
  Play,
  Scale,
  Shuffle,
  Trophy,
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
  generateWorkload,
  simulateWorkload,
} from "../services/api";
import type {
  ActivityHistoryItem,
  ImplementationMode,
  SimulateWorkloadResponse,
  WorkloadResponse,
  WorkloadType,
} from "../types/cachex";
import {
  POLICIES,
  WORKLOAD_CATALOG,
  formatHitRatio,
} from "../utils/cacheHelpers";
import { EmptyStateCard, ErrorBanner, LoadingPanel } from "./StatusStates";

interface WorkloadLabViewProps {
  onSendToSimulator: (sequence: string, capacity: number) => void;
  onSendToComparison: (sequence: string, capacity: number) => void;
  onRecordHistory: (item: Omit<ActivityHistoryItem, "id" | "timestamp">) => void;
}

interface TradeOffProofState {
  recency: SimulateWorkloadResponse;
  zipfian: SimulateWorkloadResponse;
}

export function WorkloadLabView({
  onSendToSimulator,
  onSendToComparison,
  onRecordHistory,
}: WorkloadLabViewProps) {
  const [workloadType, setWorkloadType] = useState<WorkloadType>("zipfian");
  const [numRequestsInput, setNumRequestsInput] = useState<string>("10000");
  const [universeSizeInput, setUniverseSizeInput] = useState<string>("1000");
  const [capacityInput, setCapacityInput] = useState<string>("100");
  const [seedInput, setSeedInput] = useState<string>("42");
  const [skewInput, setSkewInput] = useState<string>("1.0");
  const [repeatProbInput, setRepeatProbInput] = useState<string>("0.7");
  const [windowInput, setWindowInput] = useState<string>("10");
  const [implementation, setImplementation] =
    useState<ImplementationMode>("optimized");

  const [simLoading, setSimLoading] = useState<boolean>(false);
  const [genLoading, setGenLoading] = useState<boolean>(false);
  const [proofLoading, setProofLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [simResult, setSimResult] = useState<SimulateWorkloadResponse | null>(
    null
  );
  const [generatedTrace, setGeneratedTrace] = useState<WorkloadResponse | null>(
    null
  );
  const [tradeOffProof, setTradeOffProof] =
    useState<TradeOffProofState | null>(null);

  function buildWorkloadParams():
    | {
        type: WorkloadType;
        numRequests: number;
        universeSize: number;
        capacity: number;
        seed: number;
        skew?: number;
        repeatProbability?: number;
        window?: number;
      }
    | { error: string } {
    const numRequests = Number.parseInt(numRequestsInput, 10);
    if (Number.isNaN(numRequests) || numRequests < 0 || numRequests > 1_000_000) {
      return { error: "Number of requests must be between 0 and 1,000,000." };
    }
    const universeSize = Number.parseInt(universeSizeInput, 10);
    if (Number.isNaN(universeSize) || universeSize < 1) {
      return { error: "Universe size must be at least 1." };
    }
    const capacity = Number.parseInt(capacityInput, 10);
    if (Number.isNaN(capacity) || capacity < 0) {
      return { error: "Cache capacity must be 0 or greater." };
    }
    const seed = Number.parseInt(seedInput, 10);
    if (Number.isNaN(seed)) {
      return { error: "Seed must be a valid integer." };
    }

    let skew: number | undefined;
    let repeatProbability: number | undefined;
    let windowVal: number | undefined;

    if (workloadType === "zipfian") {
      skew = Number.parseFloat(skewInput);
      if (Number.isNaN(skew) || skew < 0) {
        return { error: "Zipfian skew must be 0 or greater." };
      }
    }

    if (workloadType === "recency") {
      repeatProbability = Number.parseFloat(repeatProbInput);
      if (
        Number.isNaN(repeatProbability) ||
        repeatProbability < 0 ||
        repeatProbability > 1
      ) {
        return { error: "Repeat probability must be between 0 and 1." };
      }
      windowVal = Number.parseInt(windowInput, 10);
      if (Number.isNaN(windowVal) || windowVal < 1) {
        return { error: "Recency window must be at least 1." };
      }
    }

    return {
      type: workloadType,
      numRequests,
      universeSize,
      capacity,
      seed,
      skew,
      repeatProbability,
      window: windowVal,
    };
  }

  async function handleSimulateWorkload(e?: React.FormEvent<HTMLFormElement>) {
    if (e) e.preventDefault();
    const parsed = buildWorkloadParams();
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }

    setSimLoading(true);
    setError(null);
    try {
      const response = await simulateWorkload({
        type: parsed.type,
        numRequests: parsed.numRequests,
        universeSize: parsed.universeSize,
        seed: parsed.seed,
        skew: parsed.skew,
        repeatProbability: parsed.repeatProbability,
        window: parsed.window,
        capacity: parsed.capacity,
        algorithms: ["FIFO", "LRU", "LFU"],
        implementation,
      });
      setSimResult(response);
      if (response.results.length > 0) {
        const best = response.results.reduce((a, b) =>
          b.stats.hitRatio > a.stats.hitRatio ? b : a
        );
        onRecordHistory({
          kind: "workload",
          label: `Workload ${parsed.type} (${parsed.numRequests.toLocaleString()})`,
          capacity: response.capacity,
          implementation: response.implementation,
          totalRequests: response.numRequests,
          bestPolicy: best.algorithm,
          hitRatio: best.stats.hitRatio,
          hits: best.stats.hits,
          misses: best.stats.misses,
          evictions: best.stats.evictions,
        });
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to simulate workload."
      );
    } finally {
      setSimLoading(false);
    }
  }

  async function handleGenerateTrace() {
    const parsed = buildWorkloadParams();
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    if (parsed.numRequests > 50_000) {
      setError(
        "Trace preview generates raw request arrays in memory; use <= 50,000 requests for trace preview, or click Simulate Workload for up to 1,000,000."
      );
      return;
    }

    setGenLoading(true);
    setError(null);
    try {
      const response = await generateWorkload({
        type: parsed.type,
        numRequests: parsed.numRequests,
        universeSize: parsed.universeSize,
        seed: parsed.seed,
        skew: parsed.skew,
        repeatProbability: parsed.repeatProbability,
        window: parsed.window,
      });
      setGeneratedTrace(response);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to generate workload trace."
      );
    } finally {
      setGenLoading(false);
    }
  }

  async function handleRunTradeOffProof() {
    setProofLoading(true);
    setError(null);
    try {
      const [recency, zipfian] = await Promise.all([
        simulateWorkload({
          type: "recency",
          numRequests: 10_000,
          universeSize: 1000,
          seed: 42,
          repeatProbability: 0.7,
          window: 10,
          capacity: 100,
          algorithms: ["FIFO", "LRU", "LFU"],
          implementation: "optimized",
        }),
        simulateWorkload({
          type: "zipfian",
          numRequests: 10_000,
          universeSize: 1000,
          seed: 42,
          skew: 1.0,
          capacity: 100,
          algorithms: ["FIFO", "LRU", "LFU"],
          implementation: "optimized",
        }),
      ]);
      setTradeOffProof({ recency, zipfian });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to execute Recency vs Zipfian trade-off proof."
      );
    } finally {
      setProofLoading(false);
    }
  }

  const activeCatalogMeta =
    WORKLOAD_CATALOG.find((w) => w.id === workloadType) ?? WORKLOAD_CATALOG[0];

  const simChartData = useMemo(() => {
    if (!simResult) return [];
    return simResult.results.map((r) => ({
      policy: r.algorithm,
      hitRate: Number((r.stats.hitRatio * 100).toFixed(2)),
      Hits: r.stats.hits,
      Misses: r.stats.misses,
      Evictions: r.stats.evictions,
    }));
  }, [simResult]);

  const topKeysFrequency = useMemo(() => {
    if (!generatedTrace) return [];
    const counts = new Map<string, number>();
    for (const k of generatedTrace.requests) {
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([key, count]) => ({
        key,
        count,
        share:
          generatedTrace.requests.length > 0
            ? (count / generatedTrace.requests.length) * 100
            : 0,
      }));
  }, [generatedTrace]);

  const proofChartData = useMemo(() => {
    if (!tradeOffProof) return [];
    const recMap = new Map(
      tradeOffProof.recency.results.map((r) => [r.algorithm, r.stats.hitRatio * 100])
    );
    const zipMap = new Map(
      tradeOffProof.zipfian.results.map((r) => [r.algorithm, r.stats.hitRatio * 100])
    );
    return POLICIES.map((p) => ({
      policy: p.id,
      "Recency-Biased (%)": Number((recMap.get(p.id) ?? 0).toFixed(2)),
      "Zipfian (%)": Number((zipMap.get(p.id) ?? 0).toFixed(2)),
    }));
  }, [tradeOffProof]);

  const recencyLruGap = useMemo(() => {
    if (!tradeOffProof) return null;
    const lru =
      tradeOffProof.recency.results.find((r) => r.algorithm === "LRU")?.stats
        .hitRatio ?? 0;
    const lfu =
      tradeOffProof.recency.results.find((r) => r.algorithm === "LFU")?.stats
        .hitRatio ?? 0;
    return (lru - lfu) * 100;
  }, [tradeOffProof]);

  const zipfianLfuGap = useMemo(() => {
    if (!tradeOffProof) return null;
    const lfu =
      tradeOffProof.zipfian.results.find((r) => r.algorithm === "LFU")?.stats
        .hitRatio ?? 0;
    const lru =
      tradeOffProof.zipfian.results.find((r) => r.algorithm === "LRU")?.stats
        .hitRatio ?? 0;
    return (lfu - lru) * 100;
  }, [tradeOffProof]);

  const isAnyLoading = simLoading || genLoading || proofLoading;

  return (
    <>
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Workload Lab
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Generate reproducible e-commerce SKU workloads (Uniform, Zipfian,
            Recency-Biased, Sequential) and prove policy trade-offs.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-4 py-2.5 text-xs font-medium text-cyan-300">
          <FlaskConical className="h-4 w-4 shrink-0" />
          /api/workload &amp; /api/simulate-workload
        </div>
      </section>

      {/* Workload Generator & Simulation Config */}
      <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">Workload Configuration</h3>
            <p className="mt-1 text-xs text-slate-500">
              All 4 generator models provided by{" "}
              <code className="text-cyan-300">cachex.jar</code> (up to
              1,000,000 requests).
            </p>
          </div>
        </div>

        <form onSubmit={handleSimulateWorkload} className="mt-6 space-y-6">
          {/* Workload Type Selector */}
          <div>
            <span className="block text-sm font-medium text-slate-300">
              Workload Distribution
            </span>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {WORKLOAD_CATALOG.map((item) => {
                const selected = workloadType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setWorkloadType(item.id)}
                    className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-200"
                        : "border-slate-800 bg-[#0a1220] text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <p className="text-sm font-semibold">{item.shortLabel}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {item.expectedWinner}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              {activeCatalogMeta.description}
            </p>
          </div>

          {/* Numeric Inputs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="wl-num-requests"
                className="block text-xs font-medium text-slate-300"
              >
                Requests (0–1,000,000)
              </label>
              <input
                id="wl-num-requests"
                type="number"
                min={0}
                max={1_000_000}
                value={numRequestsInput}
                onChange={(e) => setNumRequestsInput(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label
                htmlFor="wl-universe"
                className="block text-xs font-medium text-slate-300"
              >
                Universe Size (SKUs)
              </label>
              <input
                id="wl-universe"
                type="number"
                min={1}
                value={universeSizeInput}
                onChange={(e) => setUniverseSizeInput(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label
                htmlFor="wl-capacity"
                className="block text-xs font-medium text-slate-300"
              >
                Cache Capacity (&ge; 0)
              </label>
              <input
                id="wl-capacity"
                type="number"
                min={0}
                value={capacityInput}
                onChange={(e) => setCapacityInput(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label
                htmlFor="wl-seed"
                className="block text-xs font-medium text-slate-300"
              >
                Random Seed
              </label>
              <input
                id="wl-seed"
                type="number"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300">
                Implementation
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(["optimized", "reference"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setImplementation(mode)}
                    className={`cursor-pointer rounded-xl border px-2.5 py-2.5 text-xs font-semibold capitalize transition ${
                      implementation === mode
                        ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-300"
                        : "border-slate-800 bg-[#0a1220] text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Workload-specific parameters */}
          {workloadType === "zipfian" && (
            <div className="grid gap-4 rounded-xl border border-slate-800 bg-[#0a1220] p-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="wl-skew"
                  className="block text-xs font-medium text-slate-300"
                >
                  Zipfian Skew Exponent (&ge; 0, default 1.0)
                </label>
                <input
                  id="wl-skew"
                  type="number"
                  step="0.1"
                  min={0}
                  value={skewInput}
                  onChange={(e) => setSkewInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0e1728] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>
              <p className="self-center text-xs text-slate-400">
                Higher skew concentrates more traffic on top-ranked SKUs,
                amplifying LFU&apos;s advantage over FIFO and LRU.
              </p>
            </div>
          )}

          {workloadType === "recency" && (
            <div className="grid gap-4 rounded-xl border border-slate-800 bg-[#0a1220] p-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="wl-repeat-prob"
                  className="block text-xs font-medium text-slate-300"
                >
                  Repeat Probability (0–1, default 0.7)
                </label>
                <input
                  id="wl-repeat-prob"
                  type="number"
                  step="0.05"
                  min={0}
                  max={1}
                  value={repeatProbInput}
                  onChange={(e) => setRepeatProbInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0e1728] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>
              <div>
                <label
                  htmlFor="wl-window"
                  className="block text-xs font-medium text-slate-300"
                >
                  Recency Window (&ge; 1, default 10)
                </label>
                <input
                  id="wl-window"
                  type="number"
                  min={1}
                  value={windowInput}
                  onChange={(e) => setWindowInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0e1728] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400/60"
                />
              </div>
            </div>
          )}

          {error && (
            <ErrorBanner
              message={error}
              onRetry={() => void handleSimulateWorkload()}
            />
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isAnyLoading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-60"
            >
              {simLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {simLoading
                ? "Running Workload..."
                : "Generate & Compare Policies"}
            </button>

            <button
              type="button"
              onClick={() => void handleGenerateTrace()}
              disabled={isAnyLoading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-[#111c2e] px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-600 disabled:opacity-60"
            >
              {genLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Shuffle className="h-4 w-4 text-cyan-400" />
              )}
              {genLoading ? "Generating..." : "Preview Generated Trace"}
            </button>
          </div>
        </form>
      </section>

      {simLoading && (
        <LoadingPanel
          title="Simulating workload across FIFO, LRU, and LFU..."
          description="Calling /api/simulate-workload to generate the trace and evaluate all three policies."
        />
      )}

      {/* Workload Simulation Results */}
      {!simLoading && (
        <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">
                Workload Policy Comparison Results
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {simResult
                  ? `${simResult.workloadDescription} • capacity=${simResult.capacity} • ${simResult.implementation}`
                  : "Click Generate & Compare Policies above to evaluate FIFO, LRU, and LFU on this workload."}
              </p>
            </div>
            {simResult && (
              <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-cyan-300">
                {simResult.numRequests.toLocaleString()} requests simulated
              </span>
            )}
          </div>

          {simResult ? (
            <div className="mt-6 space-y-6">
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Policy</th>
                      <th className="px-4 py-3 font-medium">Hit Ratio</th>
                      <th className="px-4 py-3 font-medium">Hits</th>
                      <th className="px-4 py-3 font-medium">Misses</th>
                      <th className="px-4 py-3 font-medium">Evictions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                    {simResult.results.map((res) => {
                      const bestRatio = Math.max(
                        ...simResult.results.map((r) => r.stats.hitRatio)
                      );
                      const isWinner =
                        bestRatio > 0 && res.stats.hitRatio === bestRatio;
                      const meta = POLICIES.find(
                        (p) => p.id === res.algorithm
                      );
                      return (
                        <tr
                          key={res.algorithm}
                          className="hover:bg-[#111c2e]/60"
                        >
                          <td className="px-4 py-3 font-semibold text-slate-100">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`h-2.5 w-2.5 rounded-full ${
                                  meta?.accentBar ?? "bg-cyan-400"
                                }`}
                              />
                              <span>{res.algorithm}</span>
                              {isWinner && (
                                <span className="inline-flex items-center gap-1 rounded bg-emerald-400/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                  <Trophy className="h-3 w-3" />
                                  Winner
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-cyan-300">
                            {formatHitRatio(res.stats.hitRatio)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-emerald-400">
                            {res.stats.hits.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-rose-400">
                            {res.stats.misses.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-orange-400">
                            {res.stats.evictions.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                  <h4 className="text-sm font-medium text-slate-300">
                    Hit Ratio (%) by Policy
                  </h4>
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={simChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis
                          dataKey="policy"
                          stroke="#94a3b8"
                          tick={{ fill: "#94a3b8", fontSize: 12 }}
                        />
                        <YAxis
                          domain={[0, 100]}
                          stroke="#94a3b8"
                          tick={{ fill: "#94a3b8", fontSize: 12 }}
                          unit="%"
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0e1728",
                            borderColor: "#1e293b",
                            borderRadius: "0.75rem",
                            color: "#f1f5f9",
                          }}
                          formatter={(value) => [`${value}%`, "Hit Ratio"]}
                        />
                        <Bar
                          dataKey="hitRate"
                          fill="#22d3ee"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={56}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                  <h4 className="text-sm font-medium text-slate-300">
                    Hits vs Misses vs Evictions
                  </h4>
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={simChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis
                          dataKey="policy"
                          stroke="#94a3b8"
                          tick={{ fill: "#94a3b8", fontSize: 12 }}
                        />
                        <YAxis
                          stroke="#94a3b8"
                          tick={{ fill: "#94a3b8", fontSize: 12 }}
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
                          dataKey="Hits"
                          fill="#34d399"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="Misses"
                          fill="#fb7185"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="Evictions"
                          fill="#fb923c"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6">
              <EmptyStateCard
                icon={FlaskConical}
                title="No workload simulation yet"
                description="Select Uniform, Zipfian, Recency-Biased, or Sequential above and click Generate & Compare Policies."
                minHeightClass="min-h-44"
              />
            </div>
          )}
        </section>
      )}

      {/* Generated Trace Preview (from /api/workload) */}
      {generatedTrace && (
        <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Generated Workload Trace</h3>
              <p className="mt-1 text-xs text-slate-400">
                {generatedTrace.description} &bull;{" "}
                {generatedTrace.requests.length.toLocaleString()} keys generated
                via <code className="text-cyan-300">/api/workload</code>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  onSendToSimulator(
                    generatedTrace.requests.join(", "),
                    Number.parseInt(capacityInput, 10) || 10
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-400/20"
              >
                Send to Simulator
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onSendToComparison(
                    generatedTrace.requests.join(", "),
                    Number.parseInt(capacityInput, 10) || 10
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111c2e] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600"
              >
                Send to Policy Comparison
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4 lg:col-span-2">
              <p className="mb-2 text-xs font-medium text-slate-400">
                Sample Sequence (first{" "}
                {Math.min(80, generatedTrace.requests.length)} keys)
              </p>
              <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                {generatedTrace.requests.slice(0, 80).map((key, idx) => (
                  <span
                    key={`${idx}-${key}`}
                    className="rounded-md border border-slate-800 bg-[#111c2e] px-2 py-0.5 font-mono text-xs text-slate-300"
                  >
                    {key}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
              <p className="mb-2 text-xs font-medium text-slate-400">
                Top Repeated Keys
              </p>
              <div className="space-y-2">
                {topKeysFrequency.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="font-mono text-cyan-300">{item.key}</span>
                    <span className="text-slate-400">
                      {item.count.toLocaleString()} ({item.share.toFixed(1)}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Required Trade-Off Proof: Recency-Biased vs Zipfian */}
      <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-cyan-400" />
              <h3 className="font-semibold">
                Policy Trade-Off Proof: Recency-Biased vs Zipfian
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Runs both <strong className="text-slate-200">Recency-Biased</strong>{" "}
              and <strong className="text-slate-200">Zipfian</strong> (10,000
              requests, universe=1,000, capacity=100, seed=42) via{" "}
              <code className="text-cyan-300">/api/simulate-workload</code> to
              prove no single policy wins every workload.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleRunTradeOffProof()}
            disabled={isAnyLoading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/25 disabled:opacity-60"
          >
            {proofLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Scale className="h-4 w-4" />
            )}
            {proofLoading
              ? "Running Proof..."
              : "Run Recency vs Zipfian Proof"}
          </button>
        </div>

        {proofLoading && (
          <div className="mt-6">
            <LoadingPanel
              title="Running side-by-side Recency-Biased & Zipfian simulations..."
              description="Comparing FIFO, LRU, and LFU across 10,000 requests per workload."
            />
          </div>
        )}

        {!proofLoading && tradeOffProof && (
          <div className="mt-6 space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/5 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Recency-Biased Winner: LRU
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-100">
                  LRU leads LFU by{" "}
                  {recencyLruGap !== null
                    ? `+${recencyLruGap.toFixed(2)} percentage points`
                    : "--"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Stale historical frequencies pollute LFU during shifting hot
                  windows, whereas LRU adapts immediately.
                </p>
              </div>

              <div className="rounded-xl border border-purple-400/25 bg-purple-400/5 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                  Zipfian Winner: LFU
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-100">
                  LFU leads LRU by{" "}
                  {zipfianLfuGap !== null
                    ? `+${zipfianLfuGap.toFixed(2)} percentage points`
                    : "--"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Skewed traffic keeps the same popular SKUs hot long-term; LFU
                  protects them from occasional cold bursts.
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Policy</th>
                      <th className="px-4 py-3 font-medium">Recency Hit %</th>
                      <th className="px-4 py-3 font-medium">Zipfian Hit %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                    {POLICIES.map((p) => {
                      const rec = tradeOffProof.recency.results.find(
                        (r) => r.algorithm === p.id
                      );
                      const zip = tradeOffProof.zipfian.results.find(
                        (r) => r.algorithm === p.id
                      );
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-semibold text-slate-100">
                            {p.id}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-cyan-300">
                            {rec ? formatHitRatio(rec.stats.hitRatio) : "--"}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-purple-300">
                            {zip ? formatHitRatio(zip.stats.hitRatio) : "--"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={proofChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="policy"
                        stroke="#94a3b8"
                        tick={{ fill: "#94a3b8", fontSize: 12 }}
                      />
                      <YAxis
                        domain={[0, 100]}
                        stroke="#94a3b8"
                        tick={{ fill: "#94a3b8", fontSize: 12 }}
                        unit="%"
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
                        dataKey="Recency-Biased (%)"
                        fill="#22d3ee"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="Zipfian (%)"
                        fill="#c084fc"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
