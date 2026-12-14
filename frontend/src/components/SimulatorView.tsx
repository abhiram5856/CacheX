import { useMemo, useState } from "react";
import {
  Cpu,
  GitCompareArrows,
  Loader2,
  Play,
  RotateCcw,
} from "lucide-react";
import { ApiError, runSimulate } from "../services/api";
import type {
  ActivityHistoryItem,
  ImplementationMode,
  PolicyName,
  SimulateResponse,
} from "../types/cachex";
import {
  POLICIES,
  PRESET_SEQUENCES,
  deriveStepsMetadata,
  formatHitRatio,
  parseCapacityAndRequests,
} from "../utils/cacheHelpers";
import { RatioSplitBar, VerdictStrip } from "./InsightComponents";
import { PolicyStateVisualizer } from "./PolicyStateVisualizer";
import { EmptyStateCard, ErrorBanner, LoadingPanel } from "./StatusStates";

interface SimulatorViewProps {
  capacityInput: string;
  onCapacityChange: (value: string) => void;
  selectedPolicy: PolicyName;
  onPolicyChange: (policy: PolicyName) => void;
  sequenceInput: string;
  onSequenceChange: (value: string) => void;
  onSendToComparison: (sequence: string, capacity: number) => void;
  onRecordHistory: (item: Omit<ActivityHistoryItem, "id" | "timestamp">) => void;
}

type TraceFilter = "all" | "hits" | "misses" | "evictions";

export function SimulatorView({
  capacityInput,
  onCapacityChange,
  selectedPolicy,
  onPolicyChange,
  sequenceInput,
  onSequenceChange,
  onSendToComparison,
  onRecordHistory,
}: SimulatorViewProps) {
  const [implementation, setImplementation] =
    useState<ImplementationMode>("optimized");
  const [includeSteps, setIncludeSteps] = useState<boolean>(true);
  const [traceFilter, setTraceFilter] = useState<TraceFilter>("all");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SimulateResponse | null>(null);
  const [runId, setRunId] = useState<number>(0);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  async function executeSimulation(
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
      const response = await runSimulate({
        algorithm: selectedPolicy,
        capacity,
        requests,
        implementation,
        includeSteps: overrideRequests ? true : includeSteps,
      });
      setResult(response);
      setTraceFilter("all");
      setRunId((prev) => prev + 1);
      setActiveStepIndex(0);
      onRecordHistory({
        kind: "simulate",
        label: `Simulate ${response.algorithm}`,
        capacity: response.capacity,
        implementation: response.implementation,
        totalRequests: response.stats.totalRequests,
        bestPolicy: response.algorithm,
        hitRatio: response.stats.hitRatio,
        hits: response.stats.hits,
        misses: response.stats.misses,
        evictions: response.stats.evictions,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Failed to run cache simulation.");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void executeSimulation();
  }

  function handleClear() {
    onCapacityChange("2");
    onPolicyChange("LRU");
    setImplementation("optimized");
    onSequenceChange("");
    setIncludeSteps(true);
    setTraceFilter("all");
    setError(null);
    setResult(null);
    setRunId((prev) => prev + 1);
    setActiveStepIndex(0);
  }

  function handleApplyPreset(presetId: string) {
    const preset = PRESET_SEQUENCES.find((p) => p.id === presetId);
    if (!preset) return;
    onCapacityChange(String(preset.capacity));
    onSequenceChange(preset.requests.join(", "));
    setIncludeSteps(true);
    setError(null);
    void executeSimulation(preset.capacity, preset.requests);
  }

  const derivedSteps = useMemo(
    () =>
      result && result.steps.length > 0
        ? deriveStepsMetadata(result.steps, result.algorithm)
        : [],
    [result]
  );

  const safeStepIdx =
    derivedSteps.length > 0
      ? Math.max(0, Math.min(activeStepIndex, derivedSteps.length - 1))
      : 0;
  const activeStepDetail = derivedSteps[safeStepIdx] ?? null;

  const maxTableRows = 500;
  const filteredSteps = useMemo(() => {
    if (!result) return [];
    return result.steps.filter((s) => {
      if (traceFilter === "hits") return s.hit;
      if (traceFilter === "misses") return !s.hit;
      if (traceFilter === "evictions") return s.evictedKey !== null;
      return true;
    });
  }, [result, traceFilter]);

  const visibleSteps = filteredSteps.slice(0, maxTableRows);

  const activeReason = useMemo(() => {
    if (!activeStepDetail || !result) return null;
    const { step, promotedFromIndex, lfuFrequencies } = activeStepDetail;
    const policy = result.algorithm;
    if (result.capacity === 0) {
      return "Capacity 0 stores nothing; every request misses.";
    }
    if (step.hit) {
      if (policy === "FIFO") {
        return "FIFO leaves arrival order unchanged on a cache hit.";
      }
      if (policy === "LRU") {
        return promotedFromIndex !== null
          ? `Promoted "${step.key}" from slot ${promotedFromIndex + 1} to MRU tail.`
          : `"${step.key}" was already at the MRU tail.`;
      }
      return `Incremented "${step.key}" access frequency to ${lfuFrequencies[step.key] ?? "?"}.`;
    }
    if (step.evictedKey) {
      return policy === "LFU"
        ? `Cache full — evicted "${step.evictedKey}" (oldest in minFreq bucket), inserted "${step.key}" at freq 1.`
        : `Cache full — evicted "${step.evictedKey}" (slot 1), appended "${step.key}".`;
    }
    return `Inserted "${step.key}" into free slot (${step.state.length}/${result.capacity} used).`;
  }, [activeStepDetail, result]);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-12">
      {/* CENTER WORKBENCH: Configuration + Playback + Flow & Visualization */}
      <div className="space-y-5 xl:col-span-7">
        <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-200">
              Simulation Setup
            </h2>

            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_SEQUENCES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleApplyPreset(preset.id)}
                  title={preset.note}
                  className="cursor-pointer rounded-md border border-slate-800 bg-[#0a0e17] px-2 py-1 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
                >
                  {preset.label} ({preset.badge})
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="cache-capacity"
                  className="block text-xs font-medium text-slate-400"
                >
                  Capacity (&ge; 0)
                </label>
                <input
                  id="cache-capacity"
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
                  Mode
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  {(["optimized", "reference"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setImplementation(mode)}
                      className={`cursor-pointer rounded-lg border px-2 py-2 text-xs font-medium transition ${
                        implementation === mode
                          ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300"
                          : "border-slate-800 bg-[#0a0e17] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {mode === "optimized" ? "Opt O(1)" : "Ref O(n)"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <span className="block text-xs font-medium text-slate-400">
                  Policy
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {POLICIES.map((policy) => {
                    const isSelected = selectedPolicy === policy.id;
                    return (
                      <button
                        key={policy.id}
                        type="button"
                        onClick={() => onPolicyChange(policy.id)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-2 text-left transition ${
                          isSelected
                            ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300"
                            : "border-slate-800 bg-[#0a0e17] text-slate-300 hover:border-slate-700"
                        }`}
                      >
                        <p className="text-xs font-semibold">{policy.label}</p>
                        <p className="truncate text-[10px] text-slate-500">
                          {policy.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="request-sequence"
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
                  Record steps (max 50k)
                </label>
              </div>
              <textarea
                id="request-sequence"
                rows={2}
                value={sequenceInput}
                onChange={(e) => onSequenceChange(e.target.value)}
                placeholder="A, B, A, C, A, D, E, A"
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 font-mono text-sm text-slate-100 placeholder-slate-600 outline-none focus:border-cyan-500/60"
              />
            </div>

            {error && (
              <ErrorBanner
                message={error}
                onRetry={() => void executeSimulation()}
              />
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {loading ? "Running..." : "Run Simulation"}
              </button>

              <button
                type="button"
                onClick={handleClear}
                disabled={loading}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>

              <button
                type="button"
                onClick={() => {
                  const parsed = parseCapacityAndRequests(
                    capacityInput,
                    sequenceInput
                  );
                  const cap = "error" in parsed ? 2 : parsed.capacity;
                  onSendToComparison(sequenceInput, cap);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0a0e17] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                <GitCompareArrows className="h-3.5 w-3.5 text-cyan-400" />
                Compare All 3
              </button>
            </div>
          </form>
        </section>

        {loading && (
          <LoadingPanel title={`Running ${selectedPolicy} (${implementation})...`} />
        )}

        {!loading && derivedSteps.length > 0 && result && (
          <PolicyStateVisualizer
            key={runId}
            policy={result.algorithm}
            capacity={result.capacity}
            derived={derivedSteps}
            activeStepIndex={activeStepIndex}
            onStepChange={setActiveStepIndex}
          />
        )}

        {!loading && (!result || result.steps.length === 0) && (
          <EmptyStateCard
            icon={Cpu}
            title={
              result
                ? "Step trace disabled for this run"
                : "Playback & Flow Canvas"
            }
            description={
              result
                ? "Summary metrics are populated on the right. Enable Record steps above to animate flow."
                : "Click any preset or Run Simulation above to animate request flow and cache state."
            }
            minHeightClass="min-h-64"
          />
        )}
      </div>

      {/* RIGHT PANEL: Detailed Results, Selected Step Inspector & Scrollable Step Trace */}
      <aside className="space-y-4 xl:sticky xl:top-20 xl:col-span-5">
        <section className="space-y-4 rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-200">
              Detailed Results
            </h3>
            {result && (
              <span className="font-mono text-xs text-slate-400">
                {result.algorithm} · {result.implementation} · cap {result.capacity}
              </span>
            )}
          </div>

          {result ? (
            <>
              <VerdictStrip
                tone={
                  result.capacity === 0
                    ? "warn"
                    : result.stats.hitRatio >= 0.4
                    ? "success"
                    : "accent"
                }
                title={`Hit Ratio: ${formatHitRatio(result.stats.hitRatio)}`}
                detail={`${result.stats.hits.toLocaleString()} cached vs ${result.stats.misses.toLocaleString()} DB fetches`}
              />

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  {
                    label: "Requests",
                    value: result.stats.totalRequests.toLocaleString(),
                    accent: "text-slate-100",
                  },
                  {
                    label: "Hits",
                    value: result.stats.hits.toLocaleString(),
                    accent: "text-emerald-400",
                  },
                  {
                    label: "Misses",
                    value: result.stats.misses.toLocaleString(),
                    accent: "text-rose-400",
                  },
                  {
                    label: "Evictions",
                    value: result.stats.evictions.toLocaleString(),
                    accent: "text-amber-400",
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-lg border border-slate-800 bg-[#0a0e17] p-3"
                  >
                    <p className="text-[11px] text-slate-500">{m.label}</p>
                    <p
                      className={`mt-1 text-lg font-semibold tabular-nums ${m.accent}`}
                    >
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0a0e17] px-3.5 py-2.5">
                <RatioSplitBar
                  hitRatio={result.stats.hitRatio}
                  hits={result.stats.hits}
                  misses={result.stats.misses}
                  heightClass="h-1.5"
                />
              </div>

              {/* Live Active Step Breakdown */}
              {activeStepDetail && (
                <div className="rounded-lg border border-slate-800 bg-[#0a0e17] p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      Step #{activeStepDetail.step.step} Breakdown
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        activeStepDetail.step.hit
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {activeStepDetail.step.hit ? "Cache Hit" : "Cache Miss"}
                    </span>
                  </div>

                  {activeReason && (
                    <p className="mt-1.5 text-xs text-slate-400">
                      {activeReason}
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2.5 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-500">Key: </span>
                      <span className="font-mono text-slate-100">
                        {activeStepDetail.step.key}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Occupancy: </span>
                      <span className="font-mono text-slate-200">
                        {activeStepDetail.step.state.length} / {result.capacity}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Evicted: </span>
                      <span className="font-mono text-amber-300">
                        {activeStepDetail.step.evictedKey ?? "None"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Next Victim: </span>
                      <span className="font-mono text-slate-200">
                        {activeStepDetail.step.state[0] ?? "None"}
                      </span>
                    </div>
                  </div>

                  {result.algorithm === "LFU" &&
                    activeStepDetail.step.state.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-2 text-[11px]">
                        <span className="text-slate-500">Freq counts:</span>
                        {activeStepDetail.step.state.map((k) => (
                          <span
                            key={`freq-${k}`}
                            className="rounded border border-slate-800 bg-[#0f1420] px-1.5 py-0.5 font-mono text-slate-300"
                          >
                            {k}: {activeStepDetail.lfuFrequencies[k] ?? 1}
                          </span>
                        ))}
                      </div>
                    )}
                </div>
              )}
            </>
          ) : (
            <EmptyStateCard
              icon={Cpu}
              title="No metrics yet"
              description="Run a simulation or pick a preset on the left to inspect detailed totals and step logs."
              minHeightClass="min-h-40"
            />
          )}
        </section>

        {/* Detailed Step Trace List */}
        {result && result.steps.length > 0 && (
          <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-200">
                Step Log
              </h3>

              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0a0e17] p-0.5">
                {(
                  [
                    { id: "all", label: `All (${result.steps.length})` },
                    { id: "hits", label: `Hits (${result.stats.hits})` },
                    { id: "misses", label: `Miss (${result.stats.misses})` },
                    {
                      id: "evictions",
                      label: `Evict (${result.stats.evictions})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTraceFilter(tab.id)}
                    className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium tabular-nums transition ${
                      traceFilter === tab.id
                        ? "bg-slate-800 text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleSteps.length > 0 ? (
              <div className="mt-3 max-h-[380px] overflow-auto rounded-lg border border-slate-800/80">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#0a0e17] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-3 py-2 font-medium">Key</th>
                      <th className="px-3 py-2 font-medium">Result</th>
                      <th className="px-3 py-2 font-medium">State</th>
                      <th className="px-3 py-2 font-medium">Evict</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-[#0c101a] tabular-nums">
                    {visibleSteps.map((step) => {
                      const isSelected = step.step - 1 === safeStepIdx;
                      return (
                        <tr
                          key={step.step}
                          onClick={() => setActiveStepIndex(step.step - 1)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? "bg-cyan-500/12"
                              : "hover:bg-slate-800/30"
                          }`}
                        >
                          <td className="px-3 py-2 text-slate-400">
                            {step.step}
                          </td>
                          <td className="px-3 py-2 font-mono font-medium text-slate-100">
                            {step.key}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                step.hit
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-rose-500/15 text-rose-300"
                              }`}
                            >
                              {step.hit ? "Hit" : "Miss"}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-300">
                            [{step.state.join(", ")}]
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-amber-300">
                            {step.evictedKey ?? "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-3">
                <EmptyStateCard
                  icon={Cpu}
                  title="No matching steps"
                  description="Switch filter back to All."
                  minHeightClass="min-h-24"
                />
              </div>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}
