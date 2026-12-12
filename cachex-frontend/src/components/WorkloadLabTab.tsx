import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import { simulateWorkload } from "../api";
import type { Implementation, SimulateResult, WorkloadType } from "../types";

const POLICY_COLOR: Record<string, string> = {
  FIFO: "var(--fifo)",
  LRU: "var(--lru)",
  LFU: "var(--lfu)",
};

export function WorkloadLabTab() {
  const [type, setType] = useState<WorkloadType>("zipfian");
  const [numRequests, setNumRequests] = useState<number>(10000);
  const [universeSize, setUniverseSize] = useState<number>(1000);
  const [capacity, setCapacity] = useState<number>(100);
  const [seed, setSeed] = useState<number>(42);
  const [skew, setSkew] = useState<number>(1.0);
  const [repeatProbability, setRepeatProbability] = useState<number>(0.7);
  const [windowSize, setWindowSize] = useState<number>(10);
  const [implementation, setImplementation] = useState<Implementation>("optimized");

  const [description, setDescription] = useState<string>("");
  const [results, setResults] = useState<SimulateResult[]>([]);
  const [tradeoff, setTradeoff] = useState<{
    recency: SimulateResult[];
    zipfian: SimulateResult[];
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [tradeoffLoading, setTradeoffLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function runLab() {
    setLoading(true);
    setError(null);
    try {
      const res = await simulateWorkload({
        workload: {
          type,
          numRequests,
          universeSize,
          seed,
          skew,
          repeatProbability,
          window: windowSize,
        },
        capacity,
        implementation,
        includeSteps: false,
      });
      setDescription(res.workloadDescription);
      setResults(res.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Workload simulation failed");
    } finally {
      setLoading(false);
    }
  }

  async function runTradeoffComparison() {
    setTradeoffLoading(true);
    setError(null);
    try {
      const [recRes, zipRes] = await Promise.all([
        simulateWorkload({
          workload: {
            type: "recency",
            numRequests,
            universeSize,
            seed,
            repeatProbability,
            window: windowSize,
          },
          capacity,
          implementation,
          includeSteps: false,
        }),
        simulateWorkload({
          workload: {
            type: "zipfian",
            numRequests,
            universeSize,
            seed,
            skew,
          },
          capacity,
          implementation,
          includeSteps: false,
        }),
      ]);
      setTradeoff({ recency: recRes.results, zipfian: zipRes.results });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Trade-off check failed");
    } finally {
      setTradeoffLoading(false);
    }
  }

  useEffect(() => {
    void runLab();
    void runTradeoffComparison();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bestPolicy = results.reduce<SimulateResult | null>(
    (best, cur) =>
      !best || cur.stats.hitRatio > best.stats.hitRatio ? cur : best,
    null,
  );

  return (
    <div>
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <FlaskConical size={18} color="#a78bfa" />
            Synthetic Workload Policy Comparison
          </h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              className="btn"
              disabled={tradeoffLoading}
              onClick={() => void runTradeoffComparison()}
            >
              {tradeoffLoading ? "Checking..." : "Compare Recency vs Zipfian"}
            </button>
            <button
              className="btn btn-primary"
              disabled={loading}
              onClick={() => void runLab()}
            >
              {loading ? "Simulating..." : "Generate & Compare"}
            </button>
          </div>
        </div>

        <div className="controls-grid">
          <div className="field">
            <label>Workload Pattern</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as WorkloadType)}
            >
              <option value="zipfian">Zipfian (Hot Best-Sellers)</option>
              <option value="recency">RecencyBiased (Session Bursts)</option>
              <option value="uniform">Uniform (Random Baseline)</option>
              <option value="sequential">Sequential (Catalog Crawl)</option>
            </select>
          </div>

          <div className="field">
            <label>Requests</label>
            <input
              type="number"
              min={10}
              max={200000}
              value={numRequests}
              onChange={(e) => setNumRequests(Number(e.target.value) || 1000)}
            />
          </div>

          <div className="field">
            <label>Catalog Universe Size</label>
            <input
              type="number"
              min={1}
              max={100000}
              value={universeSize}
              onChange={(e) => setUniverseSize(Number(e.target.value) || 100)}
            />
          </div>

          <div className="field">
            <label>Cache Capacity</label>
            <input
              type="number"
              min={0}
              max={50000}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value) || 0)}
            />
          </div>

          <div className="field">
            <label>Seed</label>
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 0)}
            />
          </div>

          <div className="field">
            <label>Implementation</label>
            <select
              value={implementation}
              onChange={(e) => setImplementation(e.target.value as Implementation)}
            >
              <option value="optimized">Optimized</option>
              <option value="reference">Reference</option>
            </select>
          </div>

          {type === "zipfian" && (
            <div className="field">
              <label>Zipf Skew (s)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={3}
                value={skew}
                onChange={(e) => setSkew(Number(e.target.value) || 0)}
              />
            </div>
          )}

          {type === "recency" && (
            <>
              <div className="field">
                <label>Repeat Prob (p)</label>
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  max={1}
                  value={repeatProbability}
                  onChange={(e) => setRepeatProbability(Number(e.target.value) || 0)}
                />
              </div>
              <div className="field">
                <label>Window (w)</label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={windowSize}
                  onChange={(e) => setWindowSize(Number(e.target.value) || 1)}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {results.length > 0 && (
        <div className="chart-grid">
          <div className="chart-box">
            <h3>Hit Ratio by Policy</h3>
            <p className="muted mono" style={{ marginTop: 0 }}>
              {description} · capacity={capacity}
            </p>
            <svg viewBox="0 0 420 210" style={{ width: "100%", height: "auto" }}>
              {[0, 0.25, 0.5, 0.75, 1.0].map((tick) => {
                const y = 170 - tick * 140;
                return (
                  <g key={tick}>
                    <line
                      x1={42}
                      x2={400}
                      y1={y}
                      y2={y}
                      stroke="rgba(148,163,184,0.16)"
                    />
                    <text
                      x={36}
                      y={y + 4}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="11"
                    >
                      {Math.round(tick * 100)}%
                    </text>
                  </g>
                );
              })}
              {results.map((r, i) => {
                const barW = 74;
                const x = 68 + i * 110;
                const h = Math.max(2, r.stats.hitRatio * 140);
                const y = 170 - h;
                return (
                  <g key={r.algorithm}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx={6}
                      fill={POLICY_COLOR[r.algorithm]}
                      opacity={0.9}
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 7}
                      textAnchor="middle"
                      fill="#eef2ff"
                      fontSize="12"
                      fontWeight="700"
                    >
                      {(r.stats.hitRatio * 100).toFixed(2)}%
                    </text>
                    <text
                      x={x + barW / 2}
                      y={192}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="12"
                      fontWeight="600"
                    >
                      {r.algorithm}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="chart-box">
            <h3>Detailed Metrics</h3>
            {bestPolicy && (
              <p className="muted" style={{ marginTop: 0 }}>
                Highest hit ratio:{" "}
                <strong style={{ color: POLICY_COLOR[bestPolicy.algorithm] }}>
                  {bestPolicy.algorithm} ({(bestPolicy.stats.hitRatio * 100).toFixed(2)}%)
                </strong>
              </p>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Policy</th>
                    <th>Hits</th>
                    <th>Misses</th>
                    <th>Evictions</th>
                    <th>Hit Ratio</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.algorithm}>
                      <td>
                        <span className={`policy-badge policy-${r.algorithm}`}>
                          {r.algorithm}
                        </span>
                      </td>
                      <td className="mono">{r.stats.hits.toLocaleString()}</td>
                      <td className="mono">{r.stats.misses.toLocaleString()}</td>
                      <td className="mono">{r.stats.evictions.toLocaleString()}</td>
                      <td className="mono">
                        {(r.stats.hitRatio * 100).toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {tradeoff && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-header">
            <div>
              <h3 className="panel-title">
                Required Trade-Off Proof: Recency-Biased vs Skewed (Zipfian)
              </h3>
              <p className="muted" style={{ margin: "4px 0 0" }}>
                Demonstrates that no single eviction policy wins both workloads ({numRequests.toLocaleString()} requests, cap {capacity}, universe {universeSize}).
              </p>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Workload Pattern</th>
                  <th>FIFO Hit Ratio</th>
                  <th>LRU Hit Ratio</th>
                  <th>LFU Hit Ratio</th>
                  <th>Winner &amp; Quantified Gap</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: "Recency-Biased (Session Bursts)", rows: tradeoff.recency },
                  { label: "Skewed / Zipfian (Hot Best-Sellers)", rows: tradeoff.zipfian },
                ].map((group) => {
                  const byAlgo = Object.fromEntries(
                    group.rows.map((r) => [r.algorithm, r.stats.hitRatio]),
                  );
                  const sorted = [...group.rows].sort(
                    (a, b) => b.stats.hitRatio - a.stats.hitRatio,
                  );
                  const winner = sorted[0];
                  const runnerUp = sorted[1];
                  const lowest = sorted[sorted.length - 1];
                  const leadNext = ((winner.stats.hitRatio - runnerUp.stats.hitRatio) * 100).toFixed(2);
                  const leadWorst = ((winner.stats.hitRatio - lowest.stats.hitRatio) * 100).toFixed(2);
                  return (
                    <tr key={group.label}>
                      <td style={{ fontWeight: 600 }}>{group.label}</td>
                      <td className="mono">{((byAlgo.FIFO ?? 0) * 100).toFixed(2)}%</td>
                      <td className="mono">{((byAlgo.LRU ?? 0) * 100).toFixed(2)}%</td>
                      <td className="mono">{((byAlgo.LFU ?? 0) * 100).toFixed(2)}%</td>
                      <td>
                        <span className={`policy-badge policy-${winner.algorithm}`}>
                          {winner.algorithm} wins
                        </span>{" "}
                        <span className="mono muted" style={{ marginLeft: 6 }}>
                          +{leadNext} pp vs {runnerUp.algorithm} · +{leadWorst} pp vs {lowest.algorithm}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
