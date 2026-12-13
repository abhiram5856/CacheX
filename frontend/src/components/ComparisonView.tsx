import { useState } from "react";
import {
  ChartNoAxesCombined,
  GitCompareArrows,
  Loader2,
  RotateCcw,
  Sparkles,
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
import { ApiError, runCompare } from "../services/api";
import type {
  ActivityHistoryItem,
  CompareResponse,
  ImplementationMode,
} from "../types/cachex";
import {
  POLICIES,
  PRESET_SEQUENCES,
  formatHitRatio,
  parseCapacityAndRequests,
} from "../utils/cacheHelpers";
import { EmptyStateCard, ErrorBanner, LoadingPanel } from "./StatusStates";

interface ComparisonViewProps {
  capacityInput: string;
  onCapacityChange: (value: string) => void;
  sequenceInput: string;
  onSequenceChange: (value: string) => void;
  onRecordHistory: (item: Omit<ActivityHistoryItem, "id" | "timestamp">) => void;
}

export function ComparisonView({
  capacityInput,
  onCapacityChange,
  sequenceInput,
  onSequenceChange,
  onRecordHistory,
}: ComparisonViewProps) {
  const [implementation, setImplementation] =
    useState<ImplementationMode>("optimized");
  const [includeSteps, setIncludeSteps] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [compareData, setCompareData] = useState<CompareResponse | null>(null);

  async function executeCompare() {
    const parsed = parseCapacityAndRequests(capacityInput, sequenceInput, {
      requireStepsLimit: includeSteps,
    });
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await runCompare({
        capacity: parsed.capacity,
        requests: parsed.requests,
        algorithms: ["FIFO", "LRU", "LFU"],
        implementation,
        includeSteps,
      });
      setCompareData(response);
      if (response.results.length > 0) {
        const best = response.results.reduce((a, b) =>
          b.stats.hitRatio > a.stats.hitRatio ? b : a
        );
        onRecordHistory({
          kind: "compare",
          label: "Compare FIFO vs LRU vs LFU",
          capacity: response.capacity,
          implementation: response.implementation,
          totalRequests: response.totalRequests,
          bestPolicy: best.algorithm,
          hitRatio: best.stats.hitRatio,
          hits: best.stats.hits,
          misses: best.stats.misses,
          evictions: best.stats.evictions,
        });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Failed to compare policies.");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void executeCompare();
  }

  function handleClear() {
    onCapacityChange("2");
    setImplementation("optimized");
    onSequenceChange("");
    setIncludeSteps(true);
    setError(null);
    setCompareData(null);
  }

  function handleApplyPreset(presetId: string) {
    const preset = PRESET_SEQUENCES.find((p) => p.id === presetId);
    if (!preset) return;
    onCapacityChange(String(preset.capacity));
    onSequenceChange(preset.requests.join(", "));
    setIncludeSteps(true);
    setError(null);
  }

  const results = compareData?.results ?? null;
  const maxHitRatio = results
    ? Math.max(...results.map((r) => r.stats.hitRatio))
    : null;

  const chartData = results
    ? results.map((res) => ({
        policy: res.algorithm,
        hitRate: Number((res.stats.hitRatio * 100).toFixed(2)),
        Hits: res.stats.hits,
        Misses: res.stats.misses,
        Evictions: res.stats.evictions,
      }))
    : [];

  const fifoSteps =
    results?.find((r) => r.algorithm === "FIFO")?.steps ?? [];
  const lruSteps =
    results?.find((r) => r.algorithm === "LRU")?.steps ?? [];
  const lfuSteps =
    results?.find((r) => r.algorithm === "LFU")?.steps ?? [];
  const hasSteps =
    fifoSteps.length > 0 || lruSteps.length > 0 || lfuSteps.length > 0;
  const stepCount = Math.max(
    fifoSteps.length,
    lruSteps.length,
    lfuSteps.length
  );
  const maxStepComparisonRows = 200;

  return (
    <>
      {/* Policy Comparison Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Policy Comparison
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Evaluate FIFO, LRU, and LFU side by side on identical request traces
            using the Java engine.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-4 py-2.5 text-xs font-medium text-cyan-300">
          <GitCompareArrows className="h-4 w-4 shrink-0" />
          Live Backend: POST /api/compare
        </div>
      </section>

      {/* Comparison Input Controls */}
      <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">Comparison Workload</h3>
            <p className="mt-1 text-xs text-slate-500">
              Runs FIFO, LRU, and LFU sequentially on the exact same trace via{" "}
              <code className="text-cyan-300">/api/compare</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              Presets:
            </span>
            {PRESET_SEQUENCES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset.id)}
                title={preset.note}
                className="cursor-pointer rounded-lg border border-slate-800 bg-[#111c2e] px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200"
              >
                {preset.label} ({preset.badge})
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <div className="grid gap-5 lg:grid-cols-4">
            <div>
              <label
                htmlFor="comparison-capacity"
                className="block text-sm font-medium text-slate-300"
              >
                Cache Capacity
              </label>
              <input
                id="comparison-capacity"
                type="number"
                min={0}
                step={1}
                value={capacityInput}
                onChange={(e) => onCapacityChange(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Shared capacity (&ge; 0) across FIFO, LRU, and LFU.
              </p>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-300">
                Implementation
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["optimized", "reference"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setImplementation(mode)}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition ${
                      implementation === mode
                        ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-300"
                        : "border-slate-800 bg-[#0a1220] text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <p className="text-xs font-semibold capitalize">{mode}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {mode === "optimized" ? "O(1)" : "O(n)"}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="comparison-sequence"
                  className="block text-sm font-medium text-slate-300"
                >
                  Request Sequence (comma or space separated keys)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={includeSteps}
                    onChange={(e) => setIncludeSteps(e.target.checked)}
                    className="rounded border-slate-700 accent-cyan-400"
                  />
                  Include step delta trace
                </label>
              </div>
              <textarea
                id="comparison-sequence"
                rows={2}
                value={sequenceInput}
                onChange={(e) => onSequenceChange(e.target.value)}
                placeholder="e.g. A, A, A, B, C, D"
                className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 font-mono text-sm text-slate-100 placeholder-slate-600 outline-none transition focus:border-cyan-400/60"
              />
            </div>
          </div>

          {error && (
            <ErrorBanner
              message={error}
              onRetry={() => void executeCompare()}
            />
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GitCompareArrows className="h-4 w-4" />
              )}
              {loading ? "Comparing..." : "Compare Policies"}
            </button>

            <button
              type="button"
              onClick={handleClear}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-[#111c2e] px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100 disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </form>
      </section>

      {loading && (
        <LoadingPanel
          title="Comparing FIFO, LRU, and LFU..."
          description="Executing all three policies on the Java engine via /api/compare."
        />
      )}

      {/* Side-by-Side Comparison Cards */}
      {!loading && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold">
                Side-by-Side Policy Results
              </h3>
              <p className="text-xs text-slate-500">
                {compareData
                  ? `Backend comparison for capacity ${compareData.capacity} (${compareData.implementation}) across ${compareData.totalRequests.toLocaleString()} requests.`
                  : "Enter a capacity and request sequence above, then click Compare Policies."}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {POLICIES.map((policy) => {
              const result = results?.find(
                (item) => item.algorithm === policy.id
              );
              const isWinner =
                result &&
                maxHitRatio !== null &&
                maxHitRatio > 0 &&
                result.stats.hitRatio === maxHitRatio;

              return (
                <div
                  key={policy.id}
                  className={`rounded-2xl border bg-[#0e1728] p-6 transition ${
                    isWinner
                      ? "border-cyan-400/50 ring-1 ring-cyan-400/20"
                      : "border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`h-8 w-1.5 rounded-full ${policy.accentBar}`}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-base font-bold">{policy.label}</h4>
                          {isWinner && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              <Trophy className="h-3 w-3" />
                              Best
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {policy.description}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-lg bg-[#111c2e] px-2.5 py-1 text-xs font-semibold ${policy.accentText}`}
                    >
                      {result ? formatHitRatio(result.stats.hitRatio) : "--"}
                    </span>
                  </div>

                  <div className="mt-5 space-y-3 border-t border-slate-800 pt-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Total Requests</span>
                      <span className="font-semibold text-blue-400">
                        {result
                          ? result.stats.totalRequests.toLocaleString()
                          : "--"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Cache Hits</span>
                      <span className="font-semibold text-emerald-400">
                        {result ? result.stats.hits.toLocaleString() : "--"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Cache Misses</span>
                      <span className="font-semibold text-rose-400">
                        {result ? result.stats.misses.toLocaleString() : "--"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Hit Ratio</span>
                      <span className="font-semibold text-cyan-400">
                        {result ? formatHitRatio(result.stats.hitRatio) : "--"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Evictions</span>
                      <span className="font-semibold text-orange-400">
                        {result ? result.stats.evictions.toLocaleString() : "--"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Comparison Summary Table + Recharts */}
      {!loading && (
        <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Visual Policy Comparison</h3>
              <p className="mt-1 text-xs text-slate-500">
                Hit ratio, hits, misses, and evictions across FIFO, LRU, and LFU
              </p>
            </div>
            {compareData && (
              <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-300">
                {compareData.totalRequests.toLocaleString()} requests compared
              </span>
            )}
          </div>

          {results ? (
            <div className="mt-6 space-y-6">
              {/* Summary Metrics Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Policy</th>
                      <th className="px-4 py-3 font-medium">Hit Ratio</th>
                      <th className="px-4 py-3 font-medium">Miss Ratio</th>
                      <th className="px-4 py-3 font-medium">Hits</th>
                      <th className="px-4 py-3 font-medium">Misses</th>
                      <th className="px-4 py-3 font-medium">Evictions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                    {results.map((res) => {
                      const meta = POLICIES.find((p) => p.id === res.algorithm);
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
                              {res.algorithm}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-cyan-300">
                            {formatHitRatio(res.stats.hitRatio)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-300">
                            {formatHitRatio(res.stats.missRatio)}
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

              {/* Charts */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                  <h4 className="text-sm font-medium text-slate-300">
                    Hit Ratio (%) by Policy
                  </h4>
                  <div className="mt-4 h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                      >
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
                          name="Hit Ratio (%)"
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
                    Hits, Misses &amp; Evictions Breakdown
                  </h4>
                  <div className="mt-4 h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis
                          dataKey="policy"
                          stroke="#94a3b8"
                          tick={{ fill: "#94a3b8", fontSize: 12 }}
                        />
                        <YAxis
                          allowDecimals={false}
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
                icon={ChartNoAxesCombined}
                title="No comparison chart data yet"
                description="Choose a preset or enter a capacity and request sequence, then click Compare Policies to evaluate FIFO, LRU, and LFU."
                minHeightClass="min-h-56"
              />
            </div>
          )}
        </section>
      )}

      {/* Side-by-Side Step Eviction & State Comparison */}
      {!loading && hasSteps && (
        <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">
                Step-by-Step Eviction &amp; State Delta
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Compare exact hits, misses, evictions, and cache state order
                across all three policies per request
              </p>
            </div>
            <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-300">
              {stepCount > maxStepComparisonRows
                ? `Showing first ${maxStepComparisonRows} of ${stepCount} steps`
                : `${stepCount} steps`}
            </span>
          </div>

          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-[#111c2e] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 py-3 font-medium">Step</th>
                  <th className="px-3 py-3 font-medium">Key</th>
                  <th className="px-3 py-3 font-medium text-blue-300">
                    FIFO (State / Evict)
                  </th>
                  <th className="px-3 py-3 font-medium text-cyan-300">
                    LRU (State / Evict)
                  </th>
                  <th className="px-3 py-3 font-medium text-purple-300">
                    LFU (State / Evict)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                {Array.from(
                  { length: Math.min(stepCount, maxStepComparisonRows) },
                  (_, idx) => {
                    const f = fifoSteps[idx];
                    const l = lruSteps[idx];
                    const u = lfuSteps[idx];
                    const refStep = f ?? l ?? u;
                    return (
                      <tr key={refStep.step} className="hover:bg-[#111c2e]/60">
                        <td className="px-3 py-2.5 text-slate-400">
                          #{refStep.step}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-100">
                          {refStep.key}
                        </td>
                        {[f, l, u].map((st, policyIdx) => (
                          <td key={policyIdx} className="px-3 py-2.5">
                            {st ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                    st.hit
                                      ? "bg-emerald-400/15 text-emerald-300"
                                      : "bg-rose-400/15 text-rose-300"
                                  }`}
                                >
                                  {st.hit ? "Hit" : "Miss"}
                                </span>
                                <span className="font-mono text-slate-300">
                                  [{st.state.join(", ")}]
                                </span>
                                {st.evictedKey && (
                                  <span className="rounded bg-orange-400/15 px-1.5 py-0.5 font-mono text-[11px] text-orange-300">
                                    evict: {st.evictedKey}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-600">&mdash;</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Complexity Comparison Table */}
      <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
        <div>
          <h3 className="font-semibold">Engine Data Structures &amp; Complexity</h3>
          <p className="mt-1 text-xs text-slate-500">
            Role A&apos;s Java implementations (where n is cache capacity)
          </p>
        </div>

        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Policy</th>
                <th className="px-4 py-3 font-medium">Optimized</th>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium">Space</th>
                <th className="px-4 py-3 font-medium">Data Structure &amp; Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
              {POLICIES.map((policy) => (
                <tr
                  key={policy.id}
                  className="transition hover:bg-[#111c2e]/60"
                >
                  <td className="px-4 py-3 font-semibold text-slate-100">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${policy.accentBar}`}
                      />
                      {policy.label}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-cyan-300">
                    {policy.optimizedComplexity}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">
                    {policy.referenceComplexity}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">
                    {policy.spaceComplexity}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    <span className="font-medium text-slate-200">
                      {policy.dataStructure}:
                    </span>{" "}
                    {policy.evictionRule}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
