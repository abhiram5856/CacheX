import { useEffect, useState } from "react";
import { BarChart3, Cpu, FlaskConical, Layers } from "lucide-react";
import { getHealth } from "./api";
import { BenchmarkTab } from "./components/BenchmarkTab";
import { VisualizerTab } from "./components/VisualizerTab";
import { WorkloadLabTab } from "./components/WorkloadLabTab";
import type { HealthResponse } from "./types";

type Tab = "visualizer" | "workloads" | "benchmarks";

export function App() {
  const [tab, setTab] = useState<Tab>("visualizer");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthErr, setHealthErr] = useState<boolean>(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await getHealth();
        setHealth(res);
        setHealthErr(!res.ok);
      } catch {
        setHealthErr(true);
      }
    })();
  }, []);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Cpu size={22} />
          </div>
          <div>
            <h1>CacheX</h1>
            <p>E-Commerce Product Query Cache · FIFO, LRU &amp; LFU Analyzer &amp; Benchmark Lab</p>
          </div>
        </div>

        <div className="status-pill">
          <span className={`dot ${health?.ok && !healthErr ? "ok" : "err"}`} />
          <span>
            {health?.ok
              ? "Engine Ready (FastAPI + cachex.jar)"
              : "Backend Offline — start uvicorn on :8000"}
          </span>
        </div>
      </header>

      <nav className="tabs">
        <button
          className={`tab-btn ${tab === "visualizer" ? "active" : ""}`}
          onClick={() => setTab("visualizer")}
        >
          <Layers size={16} />
          Step Visualizer
        </button>
        <button
          className={`tab-btn ${tab === "workloads" ? "active" : ""}`}
          onClick={() => setTab("workloads")}
        >
          <FlaskConical size={16} />
          Workload Lab
        </button>
        <button
          className={`tab-btn ${tab === "benchmarks" ? "active" : ""}`}
          onClick={() => setTab("benchmarks")}
        >
          <BarChart3 size={16} />
          Benchmark Explorer
        </button>
      </nav>

      <main>
        {tab === "visualizer" && <VisualizerTab />}
        {tab === "workloads" && <WorkloadLabTab />}
        {tab === "benchmarks" && <BenchmarkTab />}
      </main>
    </div>
  );
}

export default App;
