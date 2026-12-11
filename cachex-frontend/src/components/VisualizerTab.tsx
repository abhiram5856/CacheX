import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward, Sparkles } from "lucide-react";
import { comparePolicies, simulatePolicy } from "../api";
import type { Algorithm, Implementation, SimulateResult } from "../types";

const PRESETS: { label: string; cap: number; seq: string }[] = [
  { label: "Phase 3 Dry Run", cap: 3, seq: "A, B, C, A, D, B" },
  { label: "FIFO vs LRU Divergence", cap: 3, seq: "A, B, C, A, A, D, B" },
  { label: "LFU Frequency Pinning", cap: 3, seq: "A, A, A, B, C, D, B, E, A" },
  { label: "Thrashing (Cap 2)", cap: 2, seq: "P1, P2, P3, P1, P2, P3, P1, P2, P3" },
];

function parseRequests(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function VisualizerTab() {
  const [mode, setMode] = useState<"compare" | "single">("compare");
  const [algorithm, setAlgorithm] = useState<Algorithm>("LRU");
  const [implementation, setImplementation] = useState<Implementation>("optimized");
  const [capacity, setCapacity] = useState<number>(3);
  const [rawRequests, setRawRequests] = useState<string>("A, B, C, A, A, D, B");

  const [results, setResults] = useState<SimulateResult[]>([]);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speedMs, setSpeedMs] = useState<number>(750);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const requests = useMemo(() => parseRequests(rawRequests), [rawRequests]);
  const totalSteps = results[0]?.steps.length ?? 0;

  async function runSimulation(
    nextMode = mode,
    nextAlgo = algorithm,
    nextImpl = implementation,
    nextCap = capacity,
    nextRaw = rawRequests,
  ) {
    const reqList = parseRequests(nextRaw);
    setPlaying(false);
    setLoading(true);
    setError(null);
    try {
      if (nextMode === "compare") {
        const res = await comparePolicies({
          capacity: nextCap,
          implementation: nextImpl,
          includeSteps: true,
          requests: reqList,
        });
        setResults(res.results);
      } else {
        const res = await simulatePolicy({
          algorithm: nextAlgo,
          capacity: nextCap,
          implementation: nextImpl,
          includeSteps: true,
          requests: reqList,
        });
        setResults([res]);
      }
      setStepIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing || totalSteps === 0) return;
    if (stepIdx >= totalSteps - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(prev + 1, totalSteps - 1));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, totalSteps, speedMs]);

  function runningStatsUpTo(res: SimulateResult, idx: number) {
    const slice = res.steps.slice(0, idx + 1);
    const hits = slice.filter((s) => s.hit).length;
    const misses = slice.length - hits;
    const evictions = slice.filter((s) => s.evictedKey !== null).length;
    const hitRatio = slice.length === 0 ? 0 : hits / slice.length;
    return { hits, misses, evictions, hitRatio };
  }

  return (
    <div>
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Sparkles size={18} color="#38bdf8" />
            Step-by-Step Cache Simulation
          </h2>
          <button
            className="btn btn-primary"
            disabled={loading}
            onClick={() => void runSimulation()}
          >
            {loading ? "Running..." : "Run Simulation"}
          </button>
        </div>

        <div className="controls-grid">
          <div className="field">
            <label>View Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "compare" | "single")}
            >
              <option value="compare">Compare FIFO / LRU / LFU</option>
              <option value="single">Single Policy</option>
            </select>
          </div>

          {mode === "single" && (
            <div className="field">
              <label>Policy</label>
              <select
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as Algorithm)}
              >
                <option value="FIFO">FIFO</option>
                <option value="LRU">LRU</option>
                <option value="LFU">LFU</option>
              </select>
            </div>
          )}

          <div className="field">
            <label>Implementation</label>
            <select
              value={implementation}
              onChange={(e) => setImplementation(e.target.value as Implementation)}
            >
              <option value="optimized">Optimized — O(1) avg</option>
              <option value="reference">Reference — O(n)</option>
            </select>
          </div>

          <div className="field">
            <label>Cache Capacity</label>
            <input
              type="number"
              min={0}
              max={100}
              value={capacity}
              onChange={(e) => setCapacity(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
        </div>

        <div className="field" style={{ marginTop: 12 }}>
          <label>Request Sequence ({requests.length} requests — comma or space separated)</label>
          <input
            type="text"
            className="mono"
            value={rawRequests}
            onChange={(e) => setRawRequests(e.target.value)}
            placeholder="A, B, C, A, D, B"
          />
        </div>

        <div className="chip-row">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="chip"
              onClick={() => {
                setCapacity(p.cap);
                setRawRequests(p.seq);
                void runSimulation(mode, algorithm, implementation, p.cap, p.seq);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {totalSteps > 0 && (
        <>
          <div className="playback-bar">
            <button
              className="btn"
              onClick={() => {
                setPlaying(false);
                setStepIdx(0);
              }}
              title="Reset to step 1"
            >
              <RotateCcw size={15} />
            </button>
            <button
              className="btn"
              disabled={stepIdx <= 0}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.max(0, i - 1));
              }}
              title="Previous step"
            >
              <SkipBack size={15} />
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                if (stepIdx >= totalSteps - 1) setStepIdx(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              className="btn"
              disabled={stepIdx >= totalSteps - 1}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.min(totalSteps - 1, i + 1));
              }}
              title="Next step"
            >
              <SkipForward size={15} />
            </button>

            <input
              className="scrubber"
              type="range"
              min={0}
              max={totalSteps - 1}
              value={stepIdx}
              onChange={(e) => {
                setPlaying(false);
                setStepIdx(Number(e.target.value));
              }}
            />

            <span className="mono muted">
              Step {stepIdx + 1} / {totalSteps} (key:{" "}
              <strong style={{ color: "var(--text)" }}>
                {results[0].steps[stepIdx]?.key}
              </strong>
              )
            </span>

            <select
              value={speedMs}
              onChange={(e) => setSpeedMs(Number(e.target.value))}
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: "6px 8px",
                fontSize: "0.82rem",
              }}
            >
              <option value={1200}>0.5x</option>
              <option value={750}>1x</option>
              <option value={350}>2x</option>
            </select>
          </div>

          <div className="cards-grid">
            {results.map((res) => {
              const step = res.steps[stepIdx];
              const live = runningStatsUpTo(res, stepIdx);
              return (
                <div className="policy-card" key={res.algorithm}>
                  <div className="policy-header">
                    <span className={`policy-badge policy-${res.algorithm}`}>
                      {res.algorithm}
                    </span>
                    <span className="muted">
                      {res.implementation} · cap {res.capacity}
                    </span>
                  </div>

                  <div className="step-outcome">
                    <span className="mono" style={{ fontWeight: 700 }}>
                      get({step.key})
                    </span>
                    {step.hit ? (
                      <span className="badge-hit">HIT</span>
                    ) : (
                      <span className="badge-miss">MISS → put({step.key})</span>
                    )}
                    {step.evictedKey && (
                      <span className="badge-evict">Evicted {step.evictedKey}</span>
                    )}
                  </div>

                  <div className="muted" style={{ marginBottom: 6 }}>
                    Cache State (next eviction victim first):
                  </div>
                  <div className="slots-row">
                    {step.state.length === 0 ? (
                      <span className="muted">[empty]</span>
                    ) : (
                      step.state.map((k, idx) => (
                        <div
                          key={`${k}-${idx}`}
                          className={`slot ${idx === 0 ? "victim" : ""} ${
                            k === step.key ? "active-key" : ""
                          }`}
                        >
                          {k}
                          {idx === 0 && <span className="slot-tag">victim</span>}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="stats-mini">
                    <div className="stat-box">
                      <div className="val" style={{ color: "var(--hit)" }}>
                        {live.hits}
                      </div>
                      <div className="lbl">Hits</div>
                    </div>
                    <div className="stat-box">
                      <div className="val" style={{ color: "var(--miss)" }}>
                        {live.misses}
                      </div>
                      <div className="lbl">Misses</div>
                    </div>
                    <div className="stat-box">
                      <div className="val" style={{ color: "var(--evict)" }}>
                        {live.evictions}
                      </div>
                      <div className="lbl">Evictions</div>
                    </div>
                    <div className="stat-box">
                      <div className="val">{(live.hitRatio * 100).toFixed(1)}%</div>
                      <div className="lbl">Hit Ratio</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-header">
              <h3 className="panel-title">Full Execution Trace (click any row to jump)</h3>
              <span className="muted">
                Final totals shown at step {totalSteps}
              </span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Step</th>
                    <th>Key</th>
                    {results.map((r) => (
                      <th key={r.algorithm}>{r.algorithm} Outcome &amp; State</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {results[0].steps.map((_, idx) => (
                    <tr
                      key={idx}
                      className={`clickable ${idx === stepIdx ? "current-row" : ""}`}
                      onClick={() => {
                        setPlaying(false);
                        setStepIdx(idx);
                      }}
                    >
                      <td className="mono">#{idx + 1}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {results[0].steps[idx].key}
                      </td>
                      {results.map((r) => {
                        const s = r.steps[idx];
                        return (
                          <td key={r.algorithm} className="mono">
                            <span
                              style={{
                                color: s.hit ? "var(--hit)" : "var(--miss)",
                                fontWeight: 700,
                                marginRight: 8,
                              }}
                            >
                              {s.hit ? "HIT " : "MISS"}
                            </span>
                            <span>[{s.state.join(", ")}]</span>
                            {s.evictedKey && (
                              <span style={{ color: "var(--evict)", marginLeft: 8 }}>
                                (-{s.evictedKey})
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
