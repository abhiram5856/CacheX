import { useMemo, useState } from "react";
import {
  ArrowRight,
  FlaskConical,
  Loader2,
  Play,
  Scale,
  Shuffle,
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
  AXIS_TICK_STYLE,
  CHART_TOOLTIP_STYLE,
  POLICIES,
  WORKLOAD_CATALOG,
  formatHitRatio,
  parseStrictInt,
} from "../utils/cacheHelpers";
import { RatioSplitBar, VerdictStrip } from "./InsightComponents";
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
    const numRequests = parseStrictInt(numRequestsInput);
    if (numRequests === null || numRequests < 0 || numRequests > 1_000_000) {
      return { error: "Number of requests must be between 0 and 1,000,000." };
    }
    const universeSize = parseStrictInt(universeSizeInput);
    if (universeSize === null || universeSize < 1) {
      return { error: "Universe size must be at least 1." };
    }
    const capacity = parseStrictInt(capacityInput);
    if (capacity === null || capacity < 0) {
      return { error: "Cache capacity must be 0 or greater." };
    }
    const seed = parseStrictInt(seedInput, true);
    if (seed === null) {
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
      const parsedWindow = parseStrictInt(windowInput);
      if (parsedWindow === null || parsedWindow < 1) {
        return { error: "Recency window must be at least 1." };
      }
      windowVal = parsedWindow;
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
        "Trace preview allows up to 50,000 requests. Use Generate & Compare for up to 1,000,000."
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
          implementation,
        }),
        simulateWorkload({
          type: "zipfian",
          numRequests: 10_000,
          universeSize: 1000,
          seed: 42,
          skew: 1.0,
          capacity: 100,
          algorithms: ["FIFO", "LRU", "LFU"],
          implementation,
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

  const simVerdict = useMemo(() => {
    if (!simResult || simResult.results.length === 0) return null;
    const sorted = [...simResult.results].sort(
      (a, b) => b.stats.hitRatio - a.stats.hitRatio
    );
    const best = sorted[0];
    const runner = sorted[1];
    const worst = sorted[sorted.length - 1];
    if (best.stats.hitRatio === 0) {
      return {
        tone: "warn" as const,
        title: "0.00% hit ratio",
        detail: `No reuse within capacity ${simResult.capacity} across ${simResult.numRequests.toLocaleString()} requests`,
      };
    }
    const leadPp = runner ? (best.stats.hitRatio - runner.stats.hitRatio) * 100 : 0;
    const saved = best.stats.hits - worst.stats.hits;
    return {
      tone: "success" as const,
      title: `${best.algorithm} leads at ${formatHitRatio(best.stats.hitRatio)}`,
      detail: `${leadPp > 0.05 ? `+${leadPp.toFixed(2)} pp over ${runner.algorithm}, ` : ""}${saved.toLocaleString()} more hits than ${worst.algorithm}`,
    };
  }, [simResult]);

  const isAnyLoading = simLoading || genLoading || proofLoading;

  return (
    <>
      <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
        <h2 className="text-sm font-semibold text-slate-200">
          Workload Generator &amp; Comparison
        </h2>

        <form onSubmit={handleSimulateWorkload} className="mt-4 space-y-4">
          <div>
            <span className="block text-xs font-medium text-slate-400">
              Distribution
            </span>
            <div className="mt-1.5 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
              {WORKLOAD_CATALOG.map((item) => {
                const selected = workloadType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setWorkloadType(item.id)}
                    className={`cursor-pointer rounded-lg border p-3 text-left transition ${
                      selected
                        ? "border-cyan-500/50 bg-cyan-500/10 text-slate-100"
                        : "border-slate-800 bg-[#0a0e17] text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <p className="text-xs font-semibold">{item.shortLabel}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.expectedWinner}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {activeCatalogMeta.description}
            </p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="wl-num-requests"
                className="block text-xs font-medium text-slate-400"
              >
                Requests (0-1,000,000)
              </label>
              <input
                id="wl-num-requests"
                type="number"
                min={0}
                max={1_000_000}
                value={numRequestsInput}
                onChange={(e) => setNumRequestsInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
              />
            </div>

            <div>
              <label
                htmlFor="wl-universe"
                className="block text-xs font-medium text-slate-400"
              >
                Universe Size
              </label>
              <input
                id="wl-universe"
                type="number"
                min={1}
                value={universeSizeInput}
                onChange={(e) => setUniverseSizeInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
              />
            </div>

            <div>
              <label
                htmlFor="wl-capacity"
                className="block text-xs font-medium text-slate-400"
              >
                Capacity (&ge; 0)
              </label>
              <input
                id="wl-capacity"
                type="number"
                min={0}
                value={capacityInput}
                onChange={(e) => setCapacityInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
              />
            </div>

            <div>
              <label
                htmlFor="wl-seed"
                className="block text-xs font-medium text-slate-400"
              >
                Seed
              </label>
              <input
                id="wl-seed"
                type="number"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-400">
                Mode
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(["optimized", "reference"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setImplementation(mode)}
                    className={`cursor-pointer rounded-lg border px-2 py-2 text-xs font-medium capitalize transition ${
                      implementation === mode
                        ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300"
                        : "border-slate-800 bg-[#0a0e17] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {workloadType === "zipfian" && (
            <div className="grid gap-3 rounded-lg border border-slate-800 bg-[#0a0e17] p-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="wl-skew"
                  className="block text-xs font-medium text-slate-400"
                >
                  Zipfian Skew (&ge; 0)
                </label>
                <input
                  id="wl-skew"
                  type="number"
                  step="0.1"
                  min={0}
                  value={skewInput}
                  onChange={(e) => setSkewInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0f1420] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
                />
              </div>
              <p className="self-center text-xs text-slate-500">
                Higher skew concentrates requests on top keys.
              </p>
            </div>
          )}

          {workloadType === "recency" && (
            <div className="grid gap-3 rounded-lg border border-slate-800 bg-[#0a0e17] p-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="wl-repeat-prob"
                  className="block text-xs font-medium text-slate-400"
                >
                  Repeat Probability (0-1)
                </label>
                <input
                  id="wl-repeat-prob"
                  type="number"
                  step="0.05"
                  min={0}
                  max={1}
                  value={repeatProbInput}
                  onChange={(e) => setRepeatProbInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0f1420] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
                />
              </div>
              <div>
                <label
                  htmlFor="wl-window"
                  className="block text-xs font-medium text-slate-400"
                >
                  Recency Window (&ge; 1)
                </label>
                <input
                  id="wl-window"
                  type="number"
                  min={1}
                  value={windowInput}
                  onChange={(e) => setWindowInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0f1420] px-3 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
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

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={isAnyLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-60"
            >
              {simLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {simLoading ? "Running..." : "Generate & Compare"}
            </button>

            <button
              type="button"
              onClick={() => void handleGenerateTrace()}
              disabled={isAnyLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0a0e17] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-700 disabled:opacity-60"
            >
              {genLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Shuffle className="h-3.5 w-3.5 text-slate-400" />
              )}
              {genLoading ? "Generating..." : "Preview Trace"}
            </button>
          </div>
        </form>
      </section>

      {simLoading && <LoadingPanel title="Simulating workload..." />}

      {!simLoading && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">
                Workload Results
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {simResult
                  ? `${simResult.workloadDescription} · cap ${simResult.capacity} · ${simResult.implementation}`
                  : "Run Generate & Compare above."}
              </p>
            </div>
            {simResult && (
              <span className="text-xs tabular-nums text-slate-400">
                {simResult.numRequests.toLocaleString()} requests
              </span>
            )}
          </div>

          {simResult ? (
            <div className="mt-4 space-y-5">
              {simVerdict && (
                <VerdictStrip
                  tone={simVerdict.tone}
                  title={simVerdict.title}
                  detail={simVerdict.detail}
                />
              )}

              <div className="overflow-x-auto rounded-lg border border-slate-800/80">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#0a0e17] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Policy</th>
                      <th className="px-4 py-2.5 font-medium">Hit vs Miss</th>
                      <th className="px-4 py-2.5 font-medium">Hits</th>
                      <th className="px-4 py-2.5 font-medium">Misses</th>
                      <th className="px-4 py-2.5 font-medium">Evictions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-[#0c101a] tabular-nums">
                    {simResult.results.map((res) => {
                      const bestRatio = Math.max(
                        ...simResult.results.map((r) => r.stats.hitRatio)
                      );
                      const isWinner =
                        bestRatio > 0 && res.stats.hitRatio === bestRatio;
                      return (
                        <tr
                          key={res.algorithm}
                          className="hover:bg-slate-800/30"
                        >
                          <td className="px-4 py-2.5 font-medium text-slate-100">
                            <span>{res.algorithm}</span>
                            {isWinner && (
                              <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                Top
                              </span>
                            )}
                          </td>
                          <td className="min-w-[200px] px-4 py-2.5">
                            <RatioSplitBar
                              hitRatio={res.stats.hitRatio}
                              hits={res.stats.hits}
                              misses={res.stats.misses}
                              heightClass="h-1.5"
                            />
                          </td>
                          <td className="px-4 py-2.5 font-mono text-emerald-400">
                            {res.stats.hits.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-rose-400">
                            {res.stats.misses.toLocaleString()}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-amber-400">
                            {res.stats.evictions.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-800/80 bg-[#0a0e17] p-4">
                  <p className="text-xs text-slate-400">Hit Ratio (%)</p>
                  <div className="mt-3 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={simChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis
                          dataKey="policy"
                          stroke="#64748b"
                          tick={AXIS_TICK_STYLE}
                        />
                        <YAxis
                          domain={[0, 100]}
                          stroke="#64748b"
                          tick={AXIS_TICK_STYLE}
                          unit="%"
                        />
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_STYLE}
                          formatter={(value) => [`${value}%`, "Hit Ratio"]}
                        />
                        <Bar
                          dataKey="hitRate"
                          fill="#22d3ee"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={48}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800/80 bg-[#0a0e17] p-4">
                  <p className="text-xs text-slate-400">
                    Hits / Misses / Evictions
                  </p>
                  <div className="mt-3 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={simChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis
                          dataKey="policy"
                          stroke="#64748b"
                          tick={AXIS_TICK_STYLE}
                        />
                        <YAxis stroke="#64748b" tick={AXIS_TICK_STYLE} />
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                        <Legend
                          wrapperStyle={{ fontSize: "11.5px", color: "#94a3b8" }}
                        />
                        <Bar
                          dataKey="Hits"
                          fill="#34d399"
                          radius={[3, 3, 0, 0]}
                        />
                        <Bar
                          dataKey="Misses"
                          fill="#fb7185"
                          radius={[3, 3, 0, 0]}
                        />
                        <Bar
                          dataKey="Evictions"
                          fill="#fbbf24"
                          radius={[3, 3, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <EmptyStateCard
                icon={FlaskConical}
                title="No workload results yet"
                description="Select a distribution above and click Generate & Compare."
                minHeightClass="min-h-36"
              />
            </div>
          )}
        </section>
      )}

      {generatedTrace && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">
                Generated Trace
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {generatedTrace.description} ·{" "}
                {generatedTrace.requests.length.toLocaleString()} keys
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const cap = parseStrictInt(capacityInput);
                  onSendToSimulator(
                    generatedTrace.requests.join(", "),
                    cap !== null && cap >= 0 ? cap : 10
                  );
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-1.5 text-xs text-cyan-300 transition hover:border-slate-700"
              >
                Open in Simulator
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const cap = parseStrictInt(capacityInput);
                  onSendToComparison(
                    generatedTrace.requests.join(", "),
                    cap !== null && cap >= 0 ? cap : 10
                  );
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-1.5 text-xs text-slate-200 transition hover:border-slate-700"
              >
                Compare Policies
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-[#0a0e17] p-4 lg:col-span-2">
              <p className="mb-2 text-xs text-slate-500">
                Sample Sequence (first{" "}
                {Math.min(80, generatedTrace.requests.length)} keys)
              </p>
              <div className="flex max-h-36 flex-wrap gap-1 overflow-y-auto">
                {generatedTrace.requests.slice(0, 80).map((key, idx) => (
                  <span
                    key={`${idx}-${key}`}
                    className="rounded border border-slate-800 bg-[#111726] px-2 py-0.5 font-mono text-[11px] text-slate-300"
                  >
                    {key}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0a0e17] p-4">
              <p className="mb-2.5 text-xs text-slate-500">
                Top Repeated Keys
              </p>
              <div className="space-y-2 tabular-nums">
                {topKeysFrequency.map((item) => {
                  const maxShare = Math.max(
                    ...topKeysFrequency.map((x) => x.share),
                    1
                  );
                  const barPct = Math.max(4, (item.share / maxShare) * 100);
                  return (
                    <div key={item.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-slate-200">
                          {item.key}
                        </span>
                        <span className="text-slate-400">
                          {item.count.toLocaleString()} ({item.share.toFixed(1)}
                          %)
                        </span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          style={{ width: `${barPct}%` }}
                          className="h-full rounded-full bg-cyan-400"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Policy Trade-Off Proof */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">
              Trade-Off Proof: Recency-Biased vs Zipfian
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              10,000 requests · universe 1,000 · capacity 100 · seed 42
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleRunTradeOffProof()}
            disabled={isAnyLoading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0a0e17] px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:border-slate-600 disabled:opacity-60"
          >
            {proofLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Scale className="h-3.5 w-3.5 text-cyan-400" />
            )}
            {proofLoading ? "Running..." : "Run Trade-Off Proof"}
          </button>
        </div>

        {proofLoading && (
          <div className="mt-4">
            <LoadingPanel title="Running Recency-Biased & Zipfian simulations..." />
          </div>
        )}

        {!proofLoading && tradeOffProof && (
          <div className="mt-5 space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#0a0e17] p-4">
                <p className="text-xs font-medium text-cyan-400">
                  Recency-Biased Winner: LRU
                </p>
                <p className="mt-1 text-base font-semibold tabular-nums text-slate-100">
                  {recencyLruGap !== null
                    ? `+${recencyLruGap.toFixed(2)} pp over LFU (+${Math.round((recencyLruGap / 100) * 10_000).toLocaleString()} hits)`
                    : "--"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Sliding hot windows favor LRU; stale frequencies slow LFU.
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0a0e17] p-4">
                <p className="text-xs font-medium text-purple-400">
                  Zipfian Winner: LFU
                </p>
                <p className="mt-1 text-base font-semibold tabular-nums text-slate-100">
                  {zipfianLfuGap !== null
                    ? `+${zipfianLfuGap.toFixed(2)} pp over LRU (+${Math.round((zipfianLfuGap / 100) * 10_000).toLocaleString()} hits)`
                    : "--"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Skewed popularity favors LFU frequency retention.
                </p>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-lg border border-slate-800/80">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#0a0e17] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Policy</th>
                      <th className="px-4 py-2.5 font-medium">Recency Hit %</th>
                      <th className="px-4 py-2.5 font-medium">Zipfian Hit %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-[#0c101a] tabular-nums">
                    {POLICIES.map((p) => {
                      const rec = tradeOffProof.recency.results.find(
                        (r) => r.algorithm === p.id
                      );
                      const zip = tradeOffProof.zipfian.results.find(
                        (r) => r.algorithm === p.id
                      );
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-2.5 font-medium text-slate-100">
                            {p.id}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-cyan-300">
                            {rec ? formatHitRatio(rec.stats.hitRatio) : "--"}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-purple-300">
                            {zip ? formatHitRatio(zip.stats.hitRatio) : "--"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-[#0a0e17] p-4">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={proofChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="policy"
                        stroke="#64748b"
                        tick={AXIS_TICK_STYLE}
                      />
                      <YAxis
                        domain={[0, 100]}
                        stroke="#64748b"
                        tick={AXIS_TICK_STYLE}
                        unit="%"
                      />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                      <Legend
                        wrapperStyle={{ fontSize: "11.5px", color: "#94a3b8" }}
                      />
                      <Bar
                        dataKey="Recency-Biased (%)"
                        fill="#22d3ee"
                        radius={[3, 3, 0, 0]}
                      />
                      <Bar
                        dataKey="Zipfian (%)"
                        fill="#c084fc"
                        radius={[3, 3, 0, 0]}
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
