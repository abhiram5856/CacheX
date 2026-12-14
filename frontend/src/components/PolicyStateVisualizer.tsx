import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import type { PolicyName } from "../types/cachex";
import type { DerivedStepInfo } from "../utils/cacheHelpers";
import { formatHitRatio } from "../utils/cacheHelpers";

interface PolicyStateVisualizerProps {
  policy: PolicyName;
  capacity: number;
  derived: DerivedStepInfo[];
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
  derived,
  activeStepIndex,
  onStepChange,
}: PolicyStateVisualizerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(900);

  const playing =
    isPlaying && derived.length > 0 && activeStepIndex < derived.length - 1;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      const next = Math.min(derived.length - 1, activeStepIndex + 1);
      onStepChange(next);
      if (next >= derived.length - 1) {
        setIsPlaying(false);
      }
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [playing, activeStepIndex, derived.length, speedMs, onStepChange]);

  useEffect(() => {
    if (derived.length === 0) return;
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        onStepChange(Math.min(derived.length - 1, activeStepIndex + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        onStepChange(Math.max(0, activeStepIndex - 1));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [derived.length, activeStepIndex, onStepChange]);

  const evictionIndices = useMemo(
    () =>
      derived
        .map((d, idx) => (d.step.evictedKey !== null ? idx : -1))
        .filter((idx) => idx >= 0),
    [derived]
  );

  if (derived.length === 0) {
    return null;
  }

  const safeIndex = Math.max(0, Math.min(activeStepIndex, derived.length - 1));
  const current = derived[safeIndex];
  const {
    step,
    prevState,
    prevLfuFrequencies,
    lfuBuckets,
    minFreq,
    hitsSoFar,
    missesSoFar,
    evictionsSoFar,
    hitRatioSoFar,
  } = current;

  const maxPillsPreview = 120;
  const visiblePills =
    derived.length <= maxPillsPreview
      ? derived
      : derived.slice(
          Math.max(0, safeIndex - 30),
          Math.min(derived.length, Math.max(0, safeIndex - 30) + maxPillsPreview)
        );

  const nextEvictionIndex = evictionIndices.find((idx) => idx > safeIndex);
  const showFreeSlots = capacity > 0 && capacity <= 12;
  const freeSlotCount = showFreeSlots
    ? Math.max(0, capacity - step.state.length)
    : 0;

  return (
    <section className="space-y-4 rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
      {/* Header + Live Running Counters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-200">
            Playback &amp; {policy} Flow
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {policy === "FIFO" && "Slot 1 oldest (Head); hits stay fixed."}
            {policy === "LRU" && "Slot 1 coldest (LRU); hits promote right."}
            {policy === "LFU" && "Lowest frequency bucket evicts first."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="text-slate-400">
            Running:{" "}
            <strong className="text-cyan-300">
              {formatHitRatio(hitRatioSoFar, 1)}
            </strong>{" "}
            ({hitsSoFar}H / {missesSoFar}M / {evictionsSoFar}E)
          </span>
          <span className="rounded border border-slate-800 bg-[#0a0e17] px-2 py-0.5 text-slate-300">
            {step.step} / {derived.length}
          </span>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-slate-800 bg-[#0a0e17] p-2.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onStepChange(0);
            }}
            disabled={safeIndex === 0}
            title="Reset to step 1"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-800 bg-[#0f1420] text-slate-300 transition hover:border-slate-700 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onStepChange(Math.max(0, safeIndex - 1));
            }}
            disabled={safeIndex === 0}
            title="Previous step"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-800 bg-[#0f1420] text-slate-300 transition hover:border-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!playing && safeIndex >= derived.length - 1) {
                onStepChange(0);
                setIsPlaying(true);
              } else {
                setIsPlaying((prev) => !prev);
              }
            }}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-cyan-500 px-3 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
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
              onStepChange(Math.min(derived.length - 1, safeIndex + 1));
            }}
            disabled={safeIndex >= derived.length - 1}
            title="Next step"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-800 bg-[#0f1420] text-slate-300 transition hover:border-slate-700 disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onStepChange(derived.length - 1);
            }}
            disabled={safeIndex >= derived.length - 1}
            title="Last step"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-800 bg-[#0f1420] text-slate-300 transition hover:border-slate-700 disabled:opacity-40"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <input
          type="range"
          aria-label="Simulation step timeline"
          min={0}
          max={derived.length - 1}
          value={safeIndex}
          onChange={(e) => {
            setIsPlaying(false);
            onStepChange(Number.parseInt(e.target.value, 10));
          }}
          className="h-1.5 min-w-[120px] flex-1 cursor-pointer accent-cyan-400"
        />

        {evictionIndices.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onStepChange(nextEvictionIndex ?? evictionIndices[0]);
            }}
            className="cursor-pointer rounded-md border border-slate-800 bg-[#0f1420] px-2.5 py-1.5 text-xs text-amber-300 transition hover:border-slate-700"
          >
            {nextEvictionIndex !== undefined
              ? `Next eviction (#${derived[nextEvictionIndex].step.step})`
              : `First eviction (#${derived[evictionIndices[0]].step.step})`}
          </button>
        )}

        <div className="flex items-center gap-0.5 rounded-md border border-slate-800 bg-[#0f1420] p-0.5">
          {SPEEDS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setSpeedMs(s.ms)}
              className={`cursor-pointer rounded px-2 py-1 text-xs transition ${
                speedMs === s.ms
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Request Flow Strip */}
      <div>
        <p className="mb-2 text-xs text-slate-500">Request Flow</p>
        <div className="flex flex-wrap gap-1.5">
          {visiblePills.map((item) => {
            const s = item.step;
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
                className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs transition ${
                  isCurrent
                    ? "border-cyan-400 bg-cyan-500/15 font-semibold text-white"
                    : s.evictedKey
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                    : s.hit
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-slate-800 bg-[#0a0e17] text-slate-300 hover:border-slate-700"
                }`}
              >
                <span className="text-[10px] text-slate-500">{s.step}</span>
                <span>{s.key}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cache State Frame Diagram */}
      <div className="space-y-3 rounded-lg border border-slate-800 bg-[#0a0e17] p-4">
        {capacity > 0 && safeIndex > 0 && prevState.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 pb-3 text-xs">
            <span className="text-slate-500">Before:</span>
            {prevState.map((k, idx) => {
              const evicted = step.evictedKey === k;
              const prevFreq = prevLfuFrequencies[k];
              return (
                <span
                  key={`prev-${k}-${idx}`}
                  className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                    evicted
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-300 line-through"
                      : "border-slate-800 bg-[#111726] text-slate-300"
                  }`}
                >
                  {k}
                  {policy === "LFU" && prevFreq !== undefined
                    ? ` (${prevFreq})`
                    : ""}
                </span>
              );
            })}
            <ArrowDown className="mx-1 h-3.5 w-3.5 text-slate-500" />
            <span className="text-slate-400">
              {step.evictedKey
                ? `evicted ${step.evictedKey}`
                : step.hit
                ? "hit"
                : "miss"}
            </span>
          </div>
        )}

        {capacity === 0 ? (
          <p className="py-3 text-center text-xs text-slate-500">
            Capacity is 0 — no cache slots available.
          </p>
        ) : step.state.length === 0 ? (
          <p className="py-3 text-center text-xs text-slate-500">Cache empty.</p>
        ) : policy === "LFU" ? (
          <div className="space-y-2.5">
            {lfuBuckets.map((bucket) => {
              const isMin = bucket.freq === minFreq;
              return (
                <div
                  key={bucket.freq}
                  className={`flex flex-wrap items-center gap-2.5 rounded-lg border p-3 ${
                    isMin
                      ? "border-amber-500/35 bg-[#12141e]"
                      : "border-slate-800 bg-[#0f1420]"
                  }`}
                >
                  <span className="min-w-[84px] font-mono text-xs text-slate-300">
                    Freq {bucket.freq}
                    {isMin && (
                      <span className="ml-1.5 text-[10px] text-amber-300">
                        (min)
                      </span>
                    )}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {bucket.keys.map((k, idx) => {
                      const isVictim = isMin && idx === 0;
                      const isActive = k === step.key;
                      return (
                        <div
                          key={`${bucket.freq}-${k}`}
                          className={`rounded-md border px-3 py-1.5 font-mono text-xs ${
                            isActive
                              ? "border-cyan-400 bg-cyan-500/15 font-semibold text-white"
                              : isVictim
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                              : "border-slate-800 bg-[#141b2b] text-slate-200"
                          }`}
                        >
                          {k}
                          {isVictim && (
                            <span className="ml-2 text-[10px] text-amber-300">
                              victim
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-stretch gap-2.5">
            {step.state.map((k, idx) => {
              const isActive = k === step.key;
              const isHead = idx === 0;
              return (
                <div
                  key={`${k}-${idx}`}
                  className={`min-w-[92px] rounded-lg border px-3 py-2 font-mono ${
                    isActive
                      ? "border-cyan-400 bg-cyan-500/15 text-white"
                      : isHead
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                      : "border-slate-800 bg-[#0f1420] text-slate-200"
                  }`}
                >
                  <p className="text-[10px] text-slate-500">
                    {isHead ? `Slot ${idx + 1} · Victim` : `Slot ${idx + 1}`}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold">{k}</p>
                </div>
              );
            })}

            {Array.from({ length: freeSlotCount }, (_, emptyIdx) => (
              <div
                key={`empty-${emptyIdx}`}
                className="min-w-[84px] rounded-lg border border-dashed border-slate-800 px-3 py-2 font-mono text-slate-600"
              >
                <p className="text-[10px]">
                  Slot {step.state.length + emptyIdx + 1}
                </p>
                <p className="mt-0.5 text-xs">Empty</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
