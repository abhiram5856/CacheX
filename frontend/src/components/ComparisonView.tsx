import { useMemo, useState } from "react";
import {
  ChartNoAxesCombined,
  GitCompareArrows,
  Loader2,
  RotateCcw,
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
  AXIS_TICK_STYLE,
  CHART_TOOLTIP_STYLE,
  POLICIES,
  PRESET_SEQUENCES,
  formatHitRatio,
  parseCapacityAndRequests,
} from "../utils/cacheHelpers";
import { RatioSplitBar, VerdictStrip } from "./InsightComponents";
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
  const [onlyDivergences, setOnlyDivergences] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [compareData, setCompareData] = useState<CompareResponse | null>(null);

  async function executeCompare(
    overrideCapacity?: number,
    overrideRequests?: string[]
  ) {
    let capacity: number;
    let requests: string[];

    if (overrideCapacity !== undefined && overrideRequests !== undefined) {
      capacity = overrideCapacity;
      requests = overrideRequests;
    } else {
      const parsed = parseCapacityAndRequests(capacityInput, sequenceInput, {
        requireStepsLimit: includeSteps,
      });
      if ("error" in parsed) {
        setError(parsed.error);
        return;
      }
      capacity = parsed.capacity;
      requests = parsed.requests;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await runCompare({
        capacity,
        requests,
        algorithms: ["FIFO", "LRU", "LFU"],
        implementation,
        includeSteps: overrideRequests ? true : includeSteps,
      });
      setCompareData(response);
      setOnlyDivergences(false);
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
    setOnlyDivergences(false);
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
    void executeCompare(preset.capacity, preset.requests);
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

  const fifoSteps = useMemo(
    () => results?.find((r) => r.algorithm === "FIFO")?.steps ?? [],
    [results]
  );
  const lruSteps = useMemo(
    () => results?.find((r) => r.algorithm === "LRU")?.steps ?? [],
    [results]
  );
  const lfuSteps = useMemo(
    () => results?.find((r) => r.algorithm === "LFU")?.steps ?? [],
    [results]
  );
  const hasSteps =
    fifoSteps.length > 0 || lruSteps.length > 0 || lfuSteps.length > 0;
  const stepCount = Math.max(
    fifoSteps.length,
    lruSteps.length,
    lfuSteps.length
  );

  const deltaRows = useMemo(() => {
    const rows: {
      step: number;
      key: string;
      steps: [
        (typeof fifoSteps)[number] | undefined,
        (typeof lruSteps)[number] | undefined,
        (typeof lfuSteps)[number] | undefined,
      ];
      diverged: boolean;
      anyDiff: boolean;
    }[] = [];

    for (let idx = 0; idx < stepCount; idx++) {
      const f = fifoSteps[idx];
      const l = lruSteps[idx];
      const u = lfuSteps[idx];
      const refStep = f ?? l ?? u;
      if (!refStep) continue;

      const hitsSet = new Set([f?.hit, l?.hit, u?.hit]);
      const evictsSet = new Set([
        f?.evictedKey ?? "",
        l?.evictedKey ?? "",
        u?.evictedKey ?? "",
      ]);
      const statesSet = new Set([
        (f?.state ?? []).join("|"),
        (l?.state ?? []).join("|"),
        (u?.state ?? []).join("|"),
      ]);

      const diverged = hitsSet.size > 1 || evictsSet.size > 1;
      rows.push({
        step: refStep.step,
        key: refStep.key,
        steps: [f, l, u],
        diverged,
        anyDiff: diverged || statesSet.size > 1,
      });
    }
    return rows;
  }, [fifoSteps, lruSteps, lfuSteps, stepCount]);

  const divergenceCount = useMemo(
    () => deltaRows.filter((r) => r.anyDiff).length,
    [deltaRows]
  );

  const visibleDeltaRows = useMemo(() => {
    const filtered = onlyDivergences
      ? deltaRows.filter((r) => r.anyDiff)
      : deltaRows;
    return filtered.slice(0, 200);
  }, [deltaRows, onlyDivergences]);

  const verdict = useMemo(() => {
    if (!compareData || !results || results.length === 0 || maxHitRatio === null) {
      return null;
    }
    const sorted = [...results].sort(
      (a, b) => b.stats.hitRatio - a.stats.hitRatio
    );
    const winners = sorted.filter((r) => r.stats.hitRatio === maxHitRatio);
    const lowest = sorted[sorted.length - 1];

    if (maxHitRatio === 0) {
      return {
        tone: "warn" as const,
        title: "0.00% hit ratio across all policies",
        detail:
          compareData.capacity === 0
            ? "Capacity is 0 — no entries cached."
            : "No repeated requests fit inside capacity.",
      };
    }

    if (winners.length === 1) {
      const top = winners[0];
      const runnerUp = sorted[1];
      const leadPp = (top.stats.hitRatio - runnerUp.stats.hitRatio) * 100;
      const hitsSaved = top.stats.hits - lowest.stats.hits;
      return {
        tone: "success" as const,
        title: `${top.algorithm} leads at ${formatHitRatio(top.stats.hitRatio)}`,
        detail: `+${leadPp.toFixed(1)} pp over ${runnerUp.algorithm}, ${hitsSaved} more hits than ${lowest.algorithm}`,
      };
    }

    const tiedNames = winners.map((w) => w.algorithm).join(" & ");
    return {
      tone: "accent" as const,
      title: `${tiedNames} tied at ${formatHitRatio(maxHitRatio)}`,
      detail:
        divergenceCount > 0
          ? `States/evictions differed at ${divergenceCount} step${divergenceCount === 1 ? "" : "s"} — trace ended before next reuse`
          : undefined,
    };
  }, [compareData, results, maxHitRatio, divergenceCount]);

  return (
    <>
      <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-200">
            Compare Setup
          </h2>

          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_SEQUENCES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={loading}
                onClick={() => handleApplyPreset(preset.id)}
                title={preset.note}
                className="cursor-pointer rounded-md border border-slate-800 bg-[#0a0e17] px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
              >
                {preset.label} ({preset.badge})
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 lg:grid-cols-4">
            <div>
              <label
                htmlFor="comparison-capacity"
                className="block text-xs font-medium text-slate-400"
              >
                Capacity (&ge; 0)
              </label>
              <input
                id="comparison-capacity"
                type="number"
                min={0}
                step={1}
                value={capacityInput}
                onChange={(e) => onCapacityChange(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-500/60"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-400">
                Engine Mode
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(["optimized", "reference"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setImplementation(mode)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium capitalize transition ${
                      implementation === mode
                        ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300"
                        : "border-slate-800 bg-[#0a0e17] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {mode} {mode === "optimized" ? "O(1)" : "O(n)"}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="comparison-sequence"
                  className="block text-xs font-medium text-slate-400"
                >
                  Request Keys
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={includeSteps}
                    onChange={(e) => setIncludeSteps(e.target.checked)}
                    className="rounded border-slate-700 accent-cyan-400"
                  />
                  Include step delta
                </label>
              </div>
              <textarea
                id="comparison-sequence"
                rows={2}
                value={sequenceInput}
                onChange={(e) => onSequenceChange(e.target.value)}
                placeholder="A, B, A, C, A, D, E, A"
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 font-mono text-sm text-slate-100 placeholder-slate-600 outline-none focus:border-cyan-500/60"
              />
            </div>
          </div>

          {error && (
            <ErrorBanner
              message={error}
              onRetry={() => void executeCompare()}
            />
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <GitCompareArrows className="h-3.5 w-3.5" />
              )}
              {loading ? "Comparing..." : "Compare Policies"}
            </button>

            <button
              type="button"
              onClick={handleClear}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0a0e17] px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </form>
      </section>

      {loading && <LoadingPanel title="Comparing FIFO, LRU, and LFU..." />}

      {!loading && verdict && (
        <VerdictStrip
          tone={verdict.tone}
          title={verdict.title}
          detail={verdict.detail}
        />
      )}

      {!loading && (
        <section className="grid gap-4 md:grid-cols-3">
          {POLICIES.map((policy) => {
            const result = results?.find((item) => item.algorithm === policy.id);
            const isWinner =
              result &&
              maxHitRatio !== null &&
              maxHitRatio > 0 &&
              result.stats.hitRatio === maxHitRatio;

            return (
              <div
                key={policy.id}
                className={`rounded-xl border bg-[#0f1420] p-5 transition ${
                  isWinner ? "border-cyan-500/45" : "border-slate-800/80"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-100">
                        {policy.label}
                      </h3>
                      {isWinner && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                          Top
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{policy.description}</p>
                  </div>
                  <span
                    className={`font-mono text-base font-semibold tabular-nums ${policy.accentText}`}
                  >
                    {result ? formatHitRatio(result.stats.hitRatio) : "--"}
                  </span>
                </div>

                {result && (
                  <div className="mt-4">
                    <RatioSplitBar
                      hitRatio={result.stats.hitRatio}
                      hits={result.stats.hits}
                      misses={result.stats.misses}
                      heightClass="h-1.5"
                    />
                  </div>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-3 text-xs tabular-nums">
                  <div>
                    <p className="text-slate-500">Hits</p>
                    <p className="mt-0.5 font-mono font-medium text-emerald-400">
                      {result ? result.stats.hits.toLocaleString() : "--"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Misses</p>
                    <p className="mt-0.5 font-mono font-medium text-rose-400">
                      {result ? result.stats.misses.toLocaleString() : "--"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Evictions</p>
                    <p className="mt-0.5 font-mono font-medium text-amber-400">
                      {result ? result.stats.evictions.toLocaleString() : "--"}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {!loading && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <h3 className="text-sm font-semibold text-slate-200">
            Policy Charts
          </h3>

          {results ? (
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-800/80 bg-[#0a0e17] p-4">
                <p className="text-xs text-slate-400">Hit Ratio (%)</p>
                <div className="mt-3 h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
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
                <div className="mt-3 h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="policy"
                        stroke="#64748b"
                        tick={AXIS_TICK_STYLE}
                      />
                      <YAxis
                        allowDecimals={false}
                        stroke="#64748b"
                        tick={AXIS_TICK_STYLE}
                      />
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
          ) : (
            <div className="mt-4">
              <EmptyStateCard
                icon={ChartNoAxesCombined}
                title="No comparison data"
                description="Choose a preset or click Compare Policies above."
                minHeightClass="min-h-40"
              />
            </div>
          )}
        </section>
      )}

      {!loading && hasSteps && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">
                Step Delta
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Side-by-side cache states (index 0 evicted next).
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-800 bg-[#0a0e17] p-0.5">
              <button
                type="button"
                onClick={() => setOnlyDivergences(false)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                  !onlyDivergences
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                All ({stepCount})
              </button>
              <button
                type="button"
                onClick={() => setOnlyDivergences(true)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                  onlyDivergences
                    ? "bg-slate-800 text-amber-200"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Diverged ({divergenceCount})
              </button>
            </div>
          </div>

          {visibleDeltaRows.length > 0 ? (
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-800/80">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#0a0e17] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Step</th>
                    <th className="px-3 py-2.5 font-medium">Key</th>
                    <th className="px-3 py-2.5 font-medium">FIFO</th>
                    <th className="px-3 py-2.5 font-medium">LRU</th>
                    <th className="px-3 py-2.5 font-medium">LFU</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-[#0c101a] tabular-nums">
                  {visibleDeltaRows.map((row) => (
                    <tr
                      key={row.step}
                      className={
                        row.diverged
                          ? "bg-amber-500/[0.05] hover:bg-amber-500/10"
                          : "hover:bg-slate-800/30"
                      }
                    >
                      <td className="px-3 py-2.5 text-slate-400">
                        #{row.step}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-medium text-slate-100">
                        {row.key}
                      </td>
                      {row.steps.map((st, policyIdx) => (
                        <td key={policyIdx} className="px-3 py-2.5">
                          {st ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  st.hit
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : "bg-rose-500/15 text-rose-300"
                                }`}
                              >
                                {st.hit ? "H" : "M"}
                              </span>
                              <span className="font-mono text-slate-300">
                                [{st.state.join(", ")}]
                              </span>
                              {st.evictedKey && (
                                <span className="font-mono text-[11px] text-amber-300">
                                  -{st.evictedKey}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-600">-</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4">
              <EmptyStateCard
                icon={GitCompareArrows}
                title="No divergent steps"
                description="All three policies produced identical states and outcomes at each step."
                minHeightClass="min-h-28"
              />
            </div>
          )}
        </section>
      )}

      {/* Complexity Reference */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
        <h3 className="text-sm font-semibold text-slate-200">
          Complexity Summary
        </h3>
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-800/80">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-[#0a0e17] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Policy</th>
                <th className="px-4 py-2.5 font-medium">Optimized</th>
                <th className="px-4 py-2.5 font-medium">Reference</th>
                <th className="px-4 py-2.5 font-medium">Space</th>
                <th className="px-4 py-2.5 font-medium">Data Structure</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 bg-[#0c101a]">
              {POLICIES.map((policy) => (
                <tr key={policy.id} className="hover:bg-slate-800/30">
                  <td className="px-4 py-2.5 font-medium text-slate-100">
                    {policy.label}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-cyan-300">
                    {policy.optimizedComplexity}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">
                    {policy.referenceComplexity}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">
                    {policy.spaceComplexity}
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {policy.dataStructure}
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
