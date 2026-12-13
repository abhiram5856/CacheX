import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { PolicyName, StepRecord } from "../types/cachex";
import { deriveStepsMetadata } from "../utils/cacheHelpers";

interface PolicyStateVisualizerProps {
  policy: PolicyName;
  capacity: number;
  steps: StepRecord[];
  activeStepIndex: number;
  onStepChange: (index: number) => void;
}

const SPEEDS = [
  { label: "0.5x", ms: 1600 },
  { label: "1x", ms: 900 },
  { label: "2x", ms: 420 },
];

export function PolicyStateVisualizer({
  policy,
  capacity,
  steps,
  activeStepIndex,
  onStepChange,
}: PolicyStateVisualizerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(900);

  const derived = useMemo(
    () => deriveStepsMetadata(steps, policy),
    [steps, policy]
  );

  const playing = isPlaying && steps.length > 0 && activeStepIndex < steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      const next = Math.min(steps.length - 1, activeStepIndex + 1);
      onStepChange(next);
      if (next >= steps.length - 1) {
        setIsPlaying(false);
      }
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [playing, activeStepIndex, steps.length, speedMs, onStepChange]);

  if (steps.length === 0) {
    return null;
  }

  const safeIndex = Math.max(0, Math.min(activeStepIndex, derived.length - 1));
  const current = derived[safeIndex];
  const { step, promotedFromIndex, lfuFrequencies, lfuBuckets, minFreq } =
    current;

  const nextVictim = step.state.length > 0 ? step.state[0] : null;
  const maxPillsPreview = 120;
  const visiblePills =
    steps.length <= maxPillsPreview
      ? steps
      : steps.slice(
          Math.max(0, safeIndex - 30),
          Math.min(steps.length, Math.max(0, safeIndex - 30) + maxPillsPreview)
        );

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            Interactive {policy} Data Structure Visualizer
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            {policy === "FIFO" &&
              "Queue ordered HEAD (next eviction victim) → TAIL (newest inserted). Hits leave order unchanged."}
            {policy === "LRU" &&
              "Doubly Linked List ordered LRU (next victim) ⇄ MRU (most recently used). Hits promote key to MRU tail."}
            {policy === "LFU" &&
              "Frequency buckets ordered lowest → highest frequency. Ties inside minFreq bucket evict oldest first."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs font-medium text-slate-300">
            Step {step.step} / {steps.length}
          </span>
          <span
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              step.hit
                ? "bg-emerald-400/15 text-emerald-300"
                : "bg-rose-400/15 text-rose-300"
            }`}
          >
            Key &quot;{step.key}&quot; &rarr; {step.hit ? "HIT" : "MISS"}
          </span>
        </div>
      </div>

      {/* Playback Controls & Scrubber */}
      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-[#0a1220] p-3.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onStepChange(0);
            }}
            disabled={safeIndex === 0}
            title="Reset to step 1"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-800 bg-[#111c2e] text-slate-300 transition hover:border-slate-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onStepChange(Math.max(0, safeIndex - 1));
            }}
            disabled={safeIndex === 0}
            title="Previous step"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-800 bg-[#111c2e] text-slate-300 transition hover:border-slate-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!playing && safeIndex >= steps.length - 1) {
                onStepChange(0);
                setIsPlaying(true);
              } else {
                setIsPlaying((prev) => !prev);
              }
            }}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            {playing ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Play
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onStepChange(Math.min(steps.length - 1, safeIndex + 1));
            }}
            disabled={safeIndex >= steps.length - 1}
            title="Next step"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-800 bg-[#111c2e] text-slate-300 transition hover:border-slate-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Scrubber */}
        <div className="flex min-w-[160px] flex-1 items-center gap-3 px-1">
          <input
            type="range"
            aria-label="Simulation step timeline"
            min={0}
            max={steps.length - 1}
            value={safeIndex}
            onChange={(e) => {
              setIsPlaying(false);
              onStepChange(Number.parseInt(e.target.value, 10));
            }}
            className="h-1.5 w-full cursor-pointer accent-cyan-400"
          />
        </div>

        {/* Speed Selector */}
        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#111c2e] p-1">
          {SPEEDS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setSpeedMs(s.ms)}
              className={`cursor-pointer rounded-md px-2 py-1 text-xs font-medium transition ${
                speedMs === s.ms
                  ? "bg-cyan-400/20 text-cyan-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Request Stream Pills */}
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span>Request Stream (click any step to inspect)</span>
          {steps.length > maxPillsPreview && (
            <span>
              Showing window around step {step.step} of {steps.length}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {visiblePills.map((s) => {
            const idx = s.step - 1;
            const isCurrent = idx === safeIndex;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  onStepChange(idx);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                  isCurrent
                    ? "border-cyan-400 bg-cyan-400/15 font-semibold text-cyan-200 ring-1 ring-cyan-400/40"
                    : s.hit
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400/50"
                    : "border-slate-800 bg-[#0a1220] text-slate-300 hover:border-slate-700"
                }`}
              >
                <span className="text-[10px] text-slate-500">#{s.step}</span>
                <span>{s.key}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Eviction & Event Callout */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-3 text-xs">
          <span className="text-slate-500">Operation at Step #{step.step}: </span>
          {step.hit ? (
            <span className="text-emerald-300">
              Cache HIT on <strong className="font-mono">{step.key}</strong>.{" "}
              {policy === "FIFO" && "Queue order stays unchanged."}
              {policy === "LRU" &&
                (promotedFromIndex !== null
                  ? `Promoted from position ${promotedFromIndex + 1} to MRU tail.`
                  : "Already at MRU tail.")}
              {policy === "LFU" &&
                `Frequency incremented to ×${lfuFrequencies[step.key] ?? "?"}.`}
            </span>
          ) : capacity === 0 ? (
            <span className="text-amber-300">
              Cache MISS on <strong className="font-mono">{step.key}</strong> (capacity is 0, nothing cached).
            </span>
          ) : (
            <span className="text-rose-300">
              Cache MISS on <strong className="font-mono">{step.key}</strong> — loaded into cache.
            </span>
          )}
        </div>

        <div
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs ${
            step.evictedKey
              ? "border-orange-400/30 bg-orange-400/10 text-orange-200"
              : "border-slate-800 bg-[#0a1220] text-slate-400"
          }`}
        >
          <Trash2
            className={`h-4 w-4 shrink-0 ${
              step.evictedKey ? "text-orange-400" : "text-slate-600"
            }`}
          />
          {step.evictedKey ? (
            <span>
              Evicted <strong className="font-mono text-orange-300">{step.evictedKey}</strong>{" "}
              to make room for <strong className="font-mono">{step.key}</strong>.
            </span>
          ) : (
            <span>
              No eviction at this step.{" "}
              {nextVictim && (
                <>
                  Next victim if full:{" "}
                  <strong className="font-mono text-slate-200">{nextVictim}</strong>
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Policy-Specific Structure Visualization */}
      <div className="mt-5 rounded-xl border border-slate-800 bg-[#0a1220] p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold uppercase tracking-wider text-slate-400">
            {policy === "FIFO" && "FIFO Queue State"}
            {policy === "LRU" && "LRU Doubly Linked List State"}
            {policy === "LFU" && "LFU Frequency Buckets"}
          </span>
          <span className="text-slate-500">
            Occupancy: {step.state.length} / {capacity} slots
          </span>
        </div>

        {capacity === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            Capacity is 0 — cache retains zero entries.
          </p>
        ) : step.state.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            Cache is currently empty.
          </p>
        ) : policy === "LFU" ? (
          <div className="space-y-3">
            {lfuBuckets.map((bucket) => {
              const isMin = bucket.freq === minFreq;
              return (
                <div
                  key={bucket.freq}
                  className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${
                    isMin
                      ? "border-orange-400/30 bg-orange-400/5"
                      : "border-slate-800 bg-[#0e1728]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-purple-400/15 px-2.5 py-1 font-mono text-xs font-semibold text-purple-300">
                      <Flame className="h-3.5 w-3.5" />
                      Freq = {bucket.freq}
                    </span>
                    {isMin && (
                      <span className="rounded-md bg-orange-400/15 px-2 py-0.5 text-[11px] font-semibold text-orange-300">
                        minFreq
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {bucket.keys.map((k, idx) => {
                      const isVictim = isMin && idx === 0 && step.state.length >= capacity;
                      const isActiveKey = k === step.key;
                      return (
                        <div key={`${bucket.freq}-${k}`} className="flex items-center gap-2">
                          {idx > 0 && <ArrowRight className="h-3.5 w-3.5 text-slate-600" />}
                          <div
                            className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                              isActiveKey
                                ? "border-cyan-400 bg-cyan-400/15 font-semibold text-cyan-200"
                                : isVictim
                                ? "border-orange-400/50 bg-orange-400/10 text-orange-200"
                                : "border-slate-700 bg-[#111c2e] text-slate-200"
                            }`}
                          >
                            <span>{k}</span>
                            <span className="ml-1.5 text-[10px] text-purple-300">
                              ×{bucket.freq}
                            </span>
                            {isMin && idx === 0 && (
                              <span className="ml-1.5 text-[10px] text-orange-300">
                                (next victim)
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-orange-400/30 bg-orange-400/10 px-2 py-1 text-[11px] font-semibold text-orange-300">
              {policy === "FIFO" ? "HEAD (Evict Next)" : "LRU (Evict Next)"}
            </span>
            {step.state.map((k, idx) => {
              const isActiveKey = k === step.key;
              const isHead = idx === 0;
              return (
                <div key={`${k}-${idx}`} className="flex items-center gap-2">
                  {idx > 0 &&
                    (policy === "LRU" ? (
                      <ArrowLeftRight className="h-3.5 w-3.5 text-slate-600" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 text-slate-600" />
                    ))}
                  <div
                    className={`rounded-xl border px-3.5 py-2 font-mono text-xs transition ${
                      isActiveKey
                        ? "border-cyan-400 bg-cyan-400/15 font-semibold text-cyan-200"
                        : isHead
                        ? "border-orange-400/40 bg-orange-400/10 text-orange-200"
                        : "border-slate-700 bg-[#111c2e] text-slate-200"
                    }`}
                  >
                    <span>{k}</span>
                    {isHead && (
                      <span className="ml-1.5 text-[10px] text-orange-300">
                        [0]
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            <span className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[11px] font-semibold text-cyan-300">
              {policy === "FIFO" ? "TAIL (Newest)" : "MRU (Most Recent)"}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
