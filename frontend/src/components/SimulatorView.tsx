import { useState } from "react";
import { Cpu, Loader2, Play, RotateCcw, Sparkles } from "lucide-react";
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
  formatHitRatio,
  parseCapacityAndRequests,
} from "../utils/cacheHelpers";
import { PolicyStateVisualizer } from "./PolicyStateVisualizer";
import { EmptyStateCard, ErrorBanner, LoadingPanel } from "./StatusStates";

interface SimulatorViewProps {
  capacityInput: string;
  onCapacityChange: (value: string) => void;
  selectedPolicy: PolicyName;
  onPolicyChange: (policy: PolicyName) => void;
  sequenceInput: string;
  onSequenceChange: (value: string) => void;
  onRecordHistory: (item: Omit<ActivityHistoryItem, "id" | "timestamp">) => void;
}

export function SimulatorView({
  capacityInput,
  onCapacityChange,
  selectedPolicy,
  onPolicyChange,
  sequenceInput,
  onSequenceChange,
  onRecordHistory,
}: SimulatorViewProps) {
  const [implementation, setImplementation] =
    useState<ImplementationMode>("optimized");
  const [includeSteps, setIncludeSteps] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SimulateResponse | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  async function executeSimulation() {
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
      const response = await runSimulate({
        algorithm: selectedPolicy,
        capacity: parsed.capacity,
        requests: parsed.requests,
        implementation,
        includeSteps,
      });
      setResult(response);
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
    setError(null);
    setResult(null);
    setActiveStepIndex(0);
  }

  function handleApplyPreset(presetId: string) {
    const preset = PRESET_SEQUENCES.find((p) => p.id === presetId);
    if (!preset) return;
    onCapacityChange(String(preset.capacity));
    onSequenceChange(preset.requests.join(", "));
    setIncludeSteps(true);
    setError(null);
  }

  const maxTableRows = 500;
  const visibleSteps = result
    ? result.steps.slice(0, maxTableRows)
    : [];

  return (
    <>
      {/* Simulator Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Cache Simulator
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Configure cache capacity, engine implementation, and SKU request
            traces against the live FastAPI + Java engine.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-4 py-2.5 text-xs font-medium text-cyan-300">
          <Cpu className="h-4 w-4 shrink-0" />
          Live Backend: POST /api/simulate
        </div>
      </section>

      {/* Simulation Controls */}
      <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold">Simulation Configuration</h3>
            <p className="mt-1 text-xs text-slate-500">
              Executes Role A&apos;s Java cache policies via{" "}
              <code className="text-cyan-300">/api/simulate</code>.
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
            {/* Cache Capacity */}
            <div>
              <label
                htmlFor="cache-capacity"
                className="block text-sm font-medium text-slate-300"
              >
                Cache Capacity
              </label>
              <input
                id="cache-capacity"
                type="number"
                min={0}
                step={1}
                value={capacityInput}
                onChange={(e) => onCapacityChange(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Max entries stored (&ge; 0; 0 simulates no caching).
              </p>
            </div>

            {/* Engine Implementation Toggle */}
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
                      {mode === "optimized" ? "O(1) HashMap" : "O(n) LinkedList"}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Algorithm Selection */}
            <div className="lg:col-span-2">
              <span className="block text-sm font-medium text-slate-300">
                Replacement Algorithm
              </span>
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                {POLICIES.map((policy) => {
                  const isSelected = selectedPolicy === policy.id;
                  return (
                    <button
                      key={policy.id}
                      type="button"
                      onClick={() => onPolicyChange(policy.id)}
                      className={`cursor-pointer rounded-xl border px-4 py-2.5 text-left transition ${
                        isSelected
                          ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-300"
                          : "border-slate-800 bg-[#0a1220] text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <p className="text-sm font-semibold">{policy.label}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {policy.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Request Sequence Input */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="request-sequence"
                className="block text-sm font-medium text-slate-300"
              >
                Request Sequence (comma, space, or newline separated keys)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                <input
                  type="checkbox"
                  checked={includeSteps}
                  onChange={(e) => setIncludeSteps(e.target.checked)}
                  className="rounded border-slate-700 accent-cyan-400"
                />
                Include step-by-step trace (max 50,000 requests)
              </label>
            </div>
            <textarea
              id="request-sequence"
              rows={2}
              value={sequenceInput}
              onChange={(e) => onSequenceChange(e.target.value)}
              placeholder="e.g. A, B, A, C or SKU-PHONE, SKU-CASE, SKU-PHONE"
              className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 font-mono text-sm text-slate-100 placeholder-slate-600 outline-none transition focus:border-cyan-400/60"
            />
          </div>

          {error && (
            <ErrorBanner
              message={error}
              onRetry={() => void executeSimulation()}
            />
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {loading ? "Simulating..." : "Run Simulation"}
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
          title={`Running ${selectedPolicy} (${implementation}) simulation...`}
          description="Invoking FastAPI /api/simulate and Role A's cachex.jar."
        />
      )}

      {/* Results Summary */}
      {!loading && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold">Simulation Results</h3>
              <p className="text-xs text-slate-500">
                {result
                  ? `Engine output for ${result.algorithm} (${result.implementation}, capacity ${result.capacity}).`
                  : "Run a simulation above to view metrics and step-by-step cache states."}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                label: "Total Requests",
                value: result ? result.stats.totalRequests.toLocaleString() : "--",
                accent: "text-blue-400",
              },
              {
                label: "Hits",
                value: result ? result.stats.hits.toLocaleString() : "--",
                accent: "text-emerald-400",
              },
              {
                label: "Misses",
                value: result ? result.stats.misses.toLocaleString() : "--",
                accent: "text-rose-400",
              },
              {
                label: "Hit Ratio",
                value: result ? formatHitRatio(result.stats.hitRatio) : "--",
                accent: "text-cyan-400",
              },
              {
                label: "Evictions",
                value: result ? result.stats.evictions.toLocaleString() : "--",
                accent: "text-orange-400",
              },
            ].map((metric) => (
              <div
                key={metric.label}
                className="rounded-2xl border border-slate-800 bg-[#0e1728] p-5"
              >
                <p className="text-xs text-slate-400">{metric.label}</p>
                <p
                  className={`mt-3 text-2xl font-bold tracking-tight ${metric.accent}`}
                >
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Visualizer */}
      {!loading && result && result.steps.length > 0 && (
        <PolicyStateVisualizer
          key={`${result.algorithm}-${result.capacity}-${result.stats.totalRequests}-${result.stats.hits}`}
          policy={result.algorithm}
          capacity={result.capacity}
          steps={result.steps}
          activeStepIndex={activeStepIndex}
          onStepChange={setActiveStepIndex}
        />
      )}

      {/* Step-by-Step Simulation Table */}
      {!loading && (
        <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Step-by-Step Simulation Trace</h3>
              <p className="mt-1 text-xs text-slate-500">
                Cache state ordered next eviction victim first (index 0) after
                each request
              </p>
            </div>
            {result && (
              <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-300">
                {result.steps.length > maxTableRows
                  ? `Showing first ${maxTableRows} of ${result.steps.length.toLocaleString()} steps`
                  : `${result.steps.length.toLocaleString()} step${
                      result.steps.length === 1 ? "" : "s"
                    } recorded`}
              </span>
            )}
          </div>

          {result ? (
            result.steps.length > 0 ? (
              <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Step #</th>
                      <th className="px-4 py-3 font-medium">Requested Key</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">
                        Cache State (Victim &rarr; Newest)
                      </th>
                      <th className="px-4 py-3 font-medium">Evicted Key</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                    {visibleSteps.map((step) => {
                      const isSelected = step.step - 1 === activeStepIndex;
                      return (
                        <tr
                          key={step.step}
                          onClick={() => setActiveStepIndex(step.step - 1)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? "bg-cyan-400/10"
                              : "hover:bg-[#111c2e]/60"
                          }`}
                        >
                          <td className="px-4 py-3 text-slate-400">
                            #{step.step}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-slate-100">
                            {step.key}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                step.hit
                                  ? "bg-emerald-400/15 text-emerald-300"
                                  : "bg-rose-400/15 text-rose-300"
                              }`}
                            >
                              {step.hit ? "Hit" : "Miss"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {step.state.length === 0 ? (
                                <span className="text-xs text-slate-600">
                                  (empty)
                                </span>
                              ) : (
                                step.state.map((cachedKey, idx) => (
                                  <span
                                    key={`${step.step}-${cachedKey}-${idx}`}
                                    className={`rounded-md border px-2 py-0.5 font-mono text-xs ${
                                      idx === 0
                                        ? "border-orange-400/30 bg-orange-400/10 text-orange-200"
                                        : "border-slate-700 bg-[#111c2e] text-cyan-300"
                                    }`}
                                  >
                                    {cachedKey}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">
                            {step.evictedKey ? (
                              <span className="rounded-md bg-orange-400/15 px-2 py-0.5 text-orange-300">
                                {step.evictedKey}
                              </span>
                            ) : (
                              <span className="text-slate-600">&mdash;</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-6">
                <EmptyStateCard
                  icon={Cpu}
                  title="Step trace omitted"
                  description="Summary metrics were computed with includeSteps=false. Enable 'Include step-by-step trace' above to inspect individual steps."
                  minHeightClass="min-h-40"
                />
              </div>
            )
          ) : (
            <div className="mt-6">
              <EmptyStateCard
                icon={Cpu}
                title="No simulation trace yet"
                description="Choose a preset or enter a capacity and request sequence, then click Run Simulation to fetch real step traces from the backend."
              />
            </div>
          )}
        </section>
      )}
    </>
  );
}
