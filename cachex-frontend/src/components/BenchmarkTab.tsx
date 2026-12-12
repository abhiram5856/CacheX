import { useEffect, useMemo, useState } from "react";
import { BarChart3, Play } from "lucide-react";
import { getSavedBenchmarks, runLiveBenchmark } from "../api";
import type { Algorithm, BenchmarkRow, DatasetName, WorkloadType } from "../types";

const SAVED_SUITES: { id: string; label: string; defaultDataset: DatasetName }[] = [
  { id: "e1-cap100", label: "E1: Main Sweep (cap 100, SMALL–STRESS)", defaultDataset: "STRESS" },
  { id: "e2-cap10", label: "E2: Small Capacity (cap 10, MEDIUM–LARGE)", defaultDataset: "LARGE" },
  { id: "e2-cap500", label: "E2: Large Capacity (cap 500, MEDIUM–LARGE)", defaultDataset: "LARGE" },
  { id: "e3-memory", label: "E3: Memory Profile (cap 5000, MEDIUM)", defaultDataset: "MEDIUM" },
  { id: "e4-run2", label: "E4: Repeatability Run 2 (cap 100, SMALL–MEDIUM)", defaultDataset: "MEDIUM" },
  { id: "e5-seed7", label: "E5: Seed Sensitivity (seed 7, MEDIUM)", defaultDataset: "MEDIUM" },
];

function shortWorkload(w: string): string {
  return w.split("(")[0];
}

export function BenchmarkTab() {
  const [suite, setSuite] = useState<string>("e1-cap100");
  const [rows, setRows] = useState<BenchmarkRow[]>([]);
  const [env, setEnv] = useState<Record<string, string>>({});
  const [dataset, setDataset] = useState<DatasetName>("STRESS");
  const [workloadFilter, setWorkloadFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [liveRunning, setLiveRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function loadSuite(suiteId: string, preferredDataset?: DatasetName) {
    setLoading(true);
    setError(null);
    try {
      const data = await getSavedBenchmarks(suiteId);
      setRows(data.results);
      setEnv(data.environment ?? {});
      const datasets = Array.from(new Set(data.results.map((r) => r.dataset)));
      if (preferredDataset && datasets.includes(preferredDataset)) {
        setDataset(preferredDataset);
      } else if (datasets.length > 0) {
        setDataset(datasets[datasets.length - 1]);
      }
      setWorkloadFilter("ALL");
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to load suite '${suiteId}'`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSuite("e1-cap100", "STRESS");
  }, []);

  async function handleLiveSmallRun() {
    setLiveRunning(true);
    setError(null);
    try {
      const res = await runLiveBenchmark({
        datasets: ["SMALL"],
        workloads: ["uniform", "zipfian", "recency", "sequential"] as WorkloadType[],
        capacity: 100,
        universeSize: 1000,
        seed: 42,
        warmupRuns: 2,
        measuredRuns: 5,
        memoryRuns: 2,
      });
      setRows(res.results);
      setDataset("SMALL");
      setWorkloadFilter("ALL");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Live benchmark failed");
    } finally {
      setLiveRunning(false);
    }
  }

  const availableDatasets = useMemo(
    () => Array.from(new Set(rows.map((r) => r.dataset))),
    [rows],
  );

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.dataset === dataset &&
          (workloadFilter === "ALL" || shortWorkload(r.workload) === workloadFilter),
      ),
    [rows, dataset, workloadFilter],
  );

  const pairedByPolicy = useMemo(() => {
    const map = new Map<
      string,
      { workload: string; policy: Algorithm; ref?: BenchmarkRow; opt?: BenchmarkRow }
    >();
    for (const r of filtered) {
      const wk = shortWorkload(r.workload);
      const key = `${wk}::${r.policy}`;
      const entry = map.get(key) ?? { workload: wk, policy: r.policy };
      if (r.implementation === "reference") entry.ref = r;
      else entry.opt = r;
      map.set(key, entry);
    }
    return Array.from(map.values());
  }, [filtered]);

  const maxMedianMs = Math.max(
    1,
    ...pairedByPolicy.flatMap((p) => [
      (p.ref?.medianNs ?? 0) / 1e6,
      (p.opt?.medianNs ?? 0) / 1e6,
    ]),
  );

  return (
    <div>
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <BarChart3 size={18} color="#34d399" />
              Benchmark Explorer
            </h2>
            {env.javaVersion && (
              <p className="muted" style={{ margin: "4px 0 0" }}>
                {env.jvm} (Java {env.javaVersion}) · {env.os} · {env.cpuCores} cores · {env.gc}
              </p>
            )}
          </div>
          <button
            className="btn"
            disabled={liveRunning}
            onClick={() => void handleLiveSmallRun()}
          >
            <Play size={14} />
            {liveRunning ? "Running SMALL..." : "Run Live SMALL Benchmark"}
          </button>
        </div>

        <div className="controls-grid">
          <div className="field">
            <label>Experiment Suite</label>
            <select
              value={suite}
              onChange={(e) => {
                const nextId = e.target.value;
                setSuite(nextId);
                const meta = SAVED_SUITES.find((s) => s.id === nextId);
                void loadSuite(nextId, meta?.defaultDataset);
              }}
            >
              {SAVED_SUITES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Dataset</label>
            <select
              value={dataset}
              onChange={(e) => setDataset(e.target.value as DatasetName)}
            >
              {(availableDatasets.length > 0
                ? availableDatasets
                : (["SMALL", "MEDIUM", "LARGE", "STRESS"] as DatasetName[])
              ).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Workload Filter</label>
            <select
              value={workloadFilter}
              onChange={(e) => setWorkloadFilter(e.target.value)}
            >
              <option value="ALL">All Workloads</option>
              <option value="Uniform">Uniform</option>
              <option value="Zipfian">Zipfian</option>
              <option value="RecencyBiased">RecencyBiased</option>
              <option value="Sequential">Sequential</option>
            </select>
          </div>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}
      {loading && <div className="panel muted">Loading saved benchmark suite...</div>}

      {!loading && pairedByPolicy.length > 0 && (
        <>
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                Reference vs Optimized Median Time (ms) — {dataset} (cap {filtered[0]?.capacity})
              </h3>
              <span className="muted">Lower is faster · Speedup = Ref / Opt</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {pairedByPolicy.map((p) => {
                const refMs = (p.ref?.medianNs ?? 0) / 1e6;
                const optMs = (p.opt?.medianNs ?? 0) / 1e6;
                const speedup = optMs > 0 ? refMs / optMs : 0;
                return (
                  <div
                    key={`${p.workload}-${p.policy}`}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "180px 1fr 80px",
                      gap: 12,
                      alignItems: "center",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className={`policy-badge policy-${p.policy}`}>
                        {p.policy}
                      </span>
                      <span className="muted">{p.workload}</span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div
                          style={{
                            height: 10,
                            width: `${Math.max(2, (refMs / maxMedianMs) * 100)}%`,
                            background: "rgba(245, 158, 11, 0.75)",
                            borderRadius: 999,
                          }}
                        />
                        <span className="mono muted" style={{ fontSize: "0.76rem" }}>
                          Ref {refMs.toFixed(2)} ms
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div
                          style={{
                            height: 10,
                            width: `${Math.max(2, (optMs / maxMedianMs) * 100)}%`,
                            background: "var(--accent)",
                            borderRadius: 999,
                          }}
                        />
                        <span className="mono" style={{ fontSize: "0.76rem" }}>
                          Opt {optMs.toFixed(2)} ms
                        </span>
                      </div>
                    </div>

                    <div
                      className="mono"
                      style={{
                        textAlign: "right",
                        fontWeight: 700,
                        color: "var(--lfu)",
                      }}
                    >
                      {speedup.toFixed(1)}x
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Raw Measurements ({filtered.length} rows)</h3>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Workload</th>
                    <th>Policy</th>
                    <th>Impl</th>
                    <th>Median (ms)</th>
                    <th>Avg ns/op</th>
                    <th>Throughput (ops/s)</th>
                    <th>CV%</th>
                    <th>Hit Ratio</th>
                    <th>Retained Heap</th>
                    <th>Alloc/Run</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, i) => (
                    <tr key={`${r.workload}-${r.policy}-${r.implementation}-${i}`}>
                      <td>{shortWorkload(r.workload)}</td>
                      <td>
                        <span className={`policy-badge policy-${r.policy}`}>
                          {r.policy}
                        </span>
                      </td>
                      <td>{r.implementation}</td>
                      <td className="mono">{(r.medianNs / 1e6).toFixed(3)}</td>
                      <td className="mono">{r.avgLatencyNs.toFixed(1)}</td>
                      <td className="mono">
                        {Math.round(r.throughputOpsPerSec).toLocaleString()}
                      </td>
                      <td className="mono">{r.cvPercent.toFixed(1)}%</td>
                      <td className="mono">{(r.hitRatio * 100).toFixed(2)}%</td>
                      <td className="mono">
                        {(r.retainedHeapBytes / 1024).toFixed(1)} KB
                      </td>
                      <td className="mono">
                        {(r.allocatedBytesPerRun / 1024).toFixed(1)} KB
                      </td>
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
