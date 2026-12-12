import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Database,
  Layers,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
} from "lucide-react";
import { comparePolicies, simulatePolicy } from "../api";
import type { Algorithm, Implementation, SimulateResult } from "../types";
import { buildStepInsights, type StepInsight } from "../utils/traceAnalytics";

interface PresetExample {
  label: string;
  cap: number;
  seq: string;
  takeaway: string;
}

const PRESETS: PresetExample[] = [
  {
    label: "Faculty Ex 1: FIFO vs LRU (cap 2)",
    cap: 2,
    seq: "A, B, A, C",
    takeaway:
      "Same [miss, miss, hit, miss] pattern, different eviction on step 4: FIFO discards oldest-inserted A despite its hit; LRU protects A and evicts B.",
  },
  {
    label: "Faculty Ex 2: LRU vs LFU (cap 2)",
    cap: 2,
    seq: "A, A, A, B, C, D",
    takeaway:
      "LRU evicts A on step 5 once B becomes newer (evicts A, B); LFU keeps high-frequency A (×3) throughout and evicts B, then C.",
  },
  {
    label: "Faculty Exercise: X,Y,X,Z,X,W (cap 2)",
    cap: 2,
    seq: "X, Y, X, Z, X, W",
    takeaway:
      "Both LRU and LFU hit on steps 3 & 5 and evict Y, then Z. Key X survives throughout—by recency refresh in LRU and frequency count (×3) in LFU.",
  },
  {
    label: "E-Commerce Flash Sale (SKU Cache)",
    cap: 3,
    seq: "SKU-PHONE, SKU-PHONE, SKU-PHONE, SKU-CASE, SKU-CABLE, SKU-CHARGER, SKU-CABLE, SKU-EARBUDS, SKU-CHARGER",
    takeaway:
      "Flipkart/Amazon catalog query cache: LFU pins stale flash-sale SKU-PHONE (×3) while LRU adapts to the active accessory session (SKU-CABLE, SKU-CHARGER).",
  },
  {
    label: "Catalog Crawl Thrashing (Cap 3)",
    cap: 3,
    seq: "SKU-101, SKU-102, SKU-103, SKU-104, SKU-101, SKU-102, SKU-103, SKU-104",
    takeaway:
      "Sequential scan larger than cache capacity (4 SKUs > 3 slots) evicts every item before reuse—producing 0% hits across FIFO, LRU, and LFU.",
  },
];

const POLICY_SUBTITLE: Record<Algorithm, string> = {
  FIFO: "HashMap + ArrayDeque (Insertion Queue)",
  LRU: "HashMap + Doubly Linked List",
  LFU: "HashMap + LinkedHashSet Buckets + minFreq",
};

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
  const [capacity, setCapacity] = useState<number>(2);
  const [rawRequests, setRawRequests] = useState<string>("A, B, A, C");
  const [activeTakeaway, setActiveTakeaway] = useState<string>(PRESETS[0].takeaway);

  const [results, setResults] = useState<SimulateResult[]>([]);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speedMs, setSpeedMs] = useState<number>(800);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const requests = useMemo(() => parseRequests(rawRequests), [rawRequests]);
  const insightsByPolicy = useMemo(
    () => results.map((res) => ({ result: res, insights: buildStepInsights(res) })),
    [results],
  );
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

  return (
    <div>
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <Sparkles size={18} color="#38bdf8" />
              Policy State &amp; Data-Structure Visualizer
            </h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              Inspect exact internal structures: FIFO queue order, LRU doubly-linked list promotions, and LFU frequency buckets.
            </p>
          </div>
          <button
            className="btn btn-primary"
            disabled={loading || requests.length === 0}
            onClick={() => void runSimulation()}
          >
            {loading ? "Running..." : "Run Simulation"}
          </button>
        </div>

        <div className="controls-grid">
          <div className="field">
            <label>Comparison Mode</label>
            <div className="segmented">
              <button
                type="button"
                className={mode === "compare" ? "seg-active" : ""}
                onClick={() => {
                  setMode("compare");
                  void runSimulation("compare", algorithm, implementation, capacity, rawRequests);
                }}
              >
                Compare All 3
              </button>
              <button
                type="button"
                className={mode === "single" ? "seg-active" : ""}
                onClick={() => {
                  setMode("single");
                  void runSimulation("single", algorithm, implementation, capacity, rawRequests);
                }}
              >
                Single Policy
              </button>
            </div>
          </div>

          {mode === "single" && (
            <div className="field">
              <label>Policy</label>
              <select
                value={algorithm}
                onChange={(e) => {
                  const next = e.target.value as Algorithm;
                  setAlgorithm(next);
                  void runSimulation(mode, next, implementation, capacity, rawRequests);
                }}
              >
                <option value="FIFO">FIFO</option>
                <option value="LRU">LRU</option>
                <option value="LFU">LFU</option>
              </select>
            </div>
          )}

          <div className="field">
            <label>Engine Implementation</label>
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
          <label>Request Stream ({requests.length} requests — comma or space separated)</label>
          <input
            type="text"
            className="mono"
            value={rawRequests}
            onChange={(e) => {
              setRawRequests(e.target.value);
              setActiveTakeaway("");
            }}
            placeholder="A, B, A, C"
          />
        </div>

        <div className="chip-row">
          <span className="muted" style={{ alignSelf: "center", fontSize: "0.78rem" }}>
            Examples:
          </span>
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="chip"
              onClick={() => {
                setCapacity(p.cap);
                setRawRequests(p.seq);
                setActiveTakeaway(p.takeaway);
                void runSimulation(mode, algorithm, implementation, p.cap, p.seq);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {activeTakeaway && (
          <div className="reason-box" style={{ marginTop: 12, borderLeftColor: "var(--accent)" }}>
            <strong style={{ color: "var(--accent)" }}>Scenario Note:</strong> {activeTakeaway}
          </div>
        )}
      </div>

      {error && <div className="error-banner">{error}</div>}

      {totalSteps > 0 && (
        <>
          <div className="panel" style={{ padding: "14px 16px" }}>
            <div className="playback-bar" style={{ marginBottom: 12 }}>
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
                Step <strong style={{ color: "var(--text)" }}>{stepIdx + 1}</strong> / {totalSteps}
              </span>

              <select
                value={speedMs}
                onChange={(e) => setSpeedMs(Number(e.target.value))}
                className="speed-select"
              >
                <option value={1300}>0.5x</option>
                <option value={800}>1x</option>
                <option value={350}>2x</option>
              </select>
            </div>

            <div className="tape-wrap">
              {results[0].steps.map((s, idx) => {
                const stateClass =
                  idx === stepIdx ? "tape-active" : idx < stepIdx ? "tape-done" : "tape-pending";
                return (
                  <button
                    key={`${s.step}-${s.key}`}
                    type="button"
                    className={`tape-pill ${stateClass}`}
                    onClick={() => {
                      setPlaying(false);
                      setStepIdx(idx);
                    }}
                  >
                    <span className="tape-num">#{s.step}</span>
                    <span className="tape-key mono">{s.key}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cards-grid">
            {insightsByPolicy.map(({ result, insights }) => {
              const insight = insights[stepIdx];
              return (
                <PolicyVisualizerCard
                  key={result.algorithm}
                  result={result}
                  insight={insight}
                />
              );
            })}
          </div>

          <div className="panel" style={{ marginTop: 18 }}>
            <div className="panel-header">
              <h3 className="panel-title">
                <Layers size={16} color="#38bdf8" />
                Step-by-Step Execution Ledger
              </h3>
              <span className="muted">Click any row to inspect that exact state</span>
            </div>
            <div className="table-wrap trace-scroll">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>Step</th>
                    <th style={{ width: 72 }}>Key</th>
                    {insightsByPolicy.map(({ result }) => (
                      <th key={result.algorithm}>{result.algorithm} Decision &amp; Cache Order</th>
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
                      <td className="mono muted">#{idx + 1}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {results[0].steps[idx].key}
                      </td>
                      {insightsByPolicy.map(({ result, insights }) => {
                        const ins = insights[idx];
                        const s = ins.step;
                        return (
                          <td key={result.algorithm}>
                            <div className="trace-cell">
                              <span className={s.hit ? "badge-hit" : "badge-miss"}>
                                {s.hit ? "HIT" : "MISS"}
                              </span>
                              <div className="trace-chips">
                                {s.state.length === 0 ? (
                                  <span className="muted mono">empty</span>
                                ) : (
                                  s.state.map((k, kIdx) => (
                                    <span
                                      key={`${k}-${kIdx}`}
                                      className={`mini-chip mono ${kIdx === 0 ? "mini-victim" : ""}`}
                                    >
                                      {k}
                                      {result.algorithm === "LFU" && ins.keyMeta[k] && (
                                        <span className="mini-freq">×{ins.keyMeta[k].freq}</span>
                                      )}
                                    </span>
                                  ))
                                )}
                              </div>
                              {s.evictedKey && (
                                <span className="badge-evict">-{s.evictedKey}</span>
                              )}
                            </div>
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

function PolicyVisualizerCard({
  result,
  insight,
}: {
  result: SimulateResult;
  insight: StepInsight;
}) {
  const { step, actionLabel, reason, keyMeta, minFreq, lfuBuckets, hits, misses, evictions, hitRatio } =
    insight;
  const fillPct = result.capacity > 0 ? (step.state.length / result.capacity) * 100 : 0;

  return (
    <div className={`policy-card policy-card-${result.algorithm}`}>
      <div className="policy-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className={`policy-badge policy-${result.algorithm}`}>
              {result.algorithm}
            </span>
            <span className="action-tag">{actionLabel}</span>
          </div>
          <div className="muted" style={{ fontSize: "0.75rem", marginTop: 4 }}>
            {POLICY_SUBTITLE[result.algorithm]}
          </div>
        </div>

        <div className="cap-meter">
          <div className="cap-meter-label mono">
            <Database size={12} />
            {step.state.length}/{result.capacity}
          </div>
          <div className="cap-bar-bg">
            <div className="cap-bar-fill" style={{ width: `${fillPct}%` }} />
          </div>
        </div>
      </div>

      <div className="step-outcome">
        <span className="op-pill mono">get("{step.key}")</span>
        {step.hit ? (
          <span className="badge-hit">HIT</span>
        ) : (
          <span className="badge-miss">MISS → put("{step.key}")</span>
        )}
        {step.evictedKey && (
          <span className="badge-evict">
            <LogOut size={12} /> Evicted "{step.evictedKey}"
          </span>
        )}
      </div>

      <div className="ds-stage">
        {step.state.length === 0 ? (
          <div className="ds-empty muted">Cache empty ({result.capacity === 0 ? "capacity 0" : "no entries"})</div>
        ) : result.algorithm === "LFU" ? (
          <div className="lfu-buckets">
            {lfuBuckets.map((bucket, bIdx) => {
              const isMin = bucket.freq === minFreq;
              return (
                <div
                  key={bucket.freq}
                  className={`lfu-bucket ${isMin ? "lfu-bucket-min" : ""}`}
                >
                  <div className="lfu-bucket-head">
                    <span className="mono" style={{ fontWeight: 700, fontSize: "0.76rem" }}>
                      Freq = {bucket.freq}
                    </span>
                    {isMin && <span className="minfreq-tag">minFreq</span>}
                  </div>
                  <div className="lfu-bucket-items">
                    {bucket.keys.map((k, kIdx) => {
                      const isVictim = bIdx === 0 && kIdx === 0;
                      const isActive = k === step.key;
                      const meta = keyMeta[k];
                      return (
                        <div
                          key={`${k}-${kIdx}`}
                          className={`ds-node ${isVictim ? "ds-victim" : ""} ${
                            isActive ? "ds-active" : ""
                          }`}
                        >
                          <div className="ds-node-top">
                            <span className="ds-key mono">{k}</span>
                            <span className="freq-pill mono">×{meta?.freq ?? bucket.freq}</span>
                          </div>
                          <div className="ds-node-meta">
                            {isVictim ? (
                              <span className="victim-lbl">NEXT VICTIM</span>
                            ) : (
                              <span>@{meta?.lastUsedAt ?? step.step}</span>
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
          <div>
            <div className="ds-endpoints">
              <span className="endpoint-lbl">
                {result.algorithm === "FIFO" ? "HEAD · Oldest (Evict Next)" : "HEAD · LRU (Evict Next)"}
              </span>
              <span className="endpoint-lbl">
                {result.algorithm === "FIFO" ? "TAIL · Newest" : "TAIL · MRU (Most Recent)"}
              </span>
            </div>
            <div className="ds-chain">
              {step.state.map((k, idx) => {
                const isVictim = idx === 0;
                const isActive = k === step.key;
                const meta = keyMeta[k];
                return (
                  <div key={`${k}-${idx}`} className="ds-chain-item">
                    <div
                      className={`ds-node ${isVictim ? "ds-victim" : ""} ${
                        isActive ? "ds-active" : ""
                      }`}
                    >
                      <div className="ds-node-top">
                        <span className="ds-key mono">{k}</span>
                        <span className="slot-idx mono">#{idx + 1}</span>
                      </div>
                      <div className="ds-node-meta">
                        {isVictim ? (
                          <span className="victim-lbl">VICTIM</span>
                        ) : result.algorithm === "FIFO" ? (
                          <span>in @{meta?.insertedAt ?? step.step}</span>
                        ) : (
                          <span>used @{meta?.lastUsedAt ?? step.step}</span>
                        )}
                      </div>
                    </div>
                    {idx < step.state.length - 1 && (
                      <span className="ds-link" aria-hidden="true">
                        {result.algorithm === "LRU" ? (
                          <ArrowLeftRight size={14} />
                        ) : (
                          <ArrowRight size={14} />
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="reason-box">{reason}</div>

      <div className="hitbar-wrap">
        <div className="hitbar-head">
          <span className="muted" style={{ fontSize: "0.76rem" }}>
            Cumulative Hit Ratio
          </span>
          <span className="mono" style={{ fontWeight: 700, fontSize: "0.85rem" }}>
            {(hitRatio * 100).toFixed(1)}%
          </span>
        </div>
        <div className="hitbar-bg">
          <div
            className="hitbar-fill"
            style={{
              width: `${hitRatio * 100}%`,
              background:
                result.algorithm === "FIFO"
                  ? "var(--fifo)"
                  : result.algorithm === "LRU"
                    ? "var(--lru)"
                    : "var(--lfu)",
            }}
          />
        </div>
      </div>

      <div className="stats-mini">
        <div className="stat-box">
          <div className="val" style={{ color: "var(--hit)" }}>
            {hits}
          </div>
          <div className="lbl">Hits</div>
        </div>
        <div className="stat-box">
          <div className="val" style={{ color: "var(--miss)" }}>
            {misses}
          </div>
          <div className="lbl">Misses</div>
        </div>
        <div className="stat-box">
          <div className="val" style={{ color: "var(--evict)" }}>
            {evictions}
          </div>
          <div className="lbl">Evictions</div>
        </div>
        <div className="stat-box">
          <div className="val">{hits + misses}</div>
          <div className="lbl">Requests</div>
        </div>
      </div>
    </div>
  );
}
