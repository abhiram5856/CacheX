import { useCallback, useEffect, useState } from "react";
import {
  ChartNoAxesCombined,
  CircleHelp,
  Cpu,
  FlaskConical,
  GitCompareArrows,
  LayoutDashboard,
  Menu,
  Server,
  Settings,
  X,
} from "lucide-react";
import { BenchmarkView } from "./components/BenchmarkView";
import { ComparisonView } from "./components/ComparisonView";
import { DashboardView } from "./components/DashboardView";
import { SimulatorView } from "./components/SimulatorView";
import { BackendStatusBadge } from "./components/StatusStates";
import { WorkloadLabView } from "./components/WorkloadLabView";
import { API_BASE, ApiError, fetchHealth } from "./services/api";
import type {
  ActivityHistoryItem,
  HealthResponse,
  PageName,
  PolicyName,
} from "./types/cachex";

interface NavItem {
  name: PageName;
  icon: typeof LayoutDashboard;
  breadcrumb: string;
}

const NAVIGATION: NavItem[] = [
  {
    name: "Dashboard",
    icon: LayoutDashboard,
    breadcrumb: "Workspace / Overview",
  },
  {
    name: "Cache Simulator",
    icon: Cpu,
    breadcrumb: "Workspace / Cache Simulator",
  },
  {
    name: "Policy Comparison",
    icon: GitCompareArrows,
    breadcrumb: "Workspace / Policy Comparison",
  },
  {
    name: "Workload Lab",
    icon: FlaskConical,
    breadcrumb: "Workspace / Workload Lab",
  },
  {
    name: "Benchmark Analytics",
    icon: ChartNoAxesCombined,
    breadcrumb: "Workspace / Benchmark Analytics",
  },
];

function App() {
  const [activePage, setActivePage] = useState<PageName>("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [infoPanel, setInfoPanel] = useState<"settings" | "help" | null>(null);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState<boolean>(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [history, setHistory] = useState<ActivityHistoryItem[]>([]);
  const [simPolicy, setSimPolicy] = useState<PolicyName>("LRU");
  const [simCapacity, setSimCapacity] = useState<string>("2");
  const [simSequence, setSimSequence] = useState<string>("A, B, A, C");
  const [cmpCapacity, setCmpCapacity] = useState<string>("2");
  const [cmpSequence, setCmpSequence] = useState<string>("A, A, A, B, C, D");

  const checkHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const res = await fetchHealth();
      setHealth(res);
    } catch (err) {
      setHealth(null);
      setHealthError(
        err instanceof ApiError
          ? err.message
          : "Unable to reach CacheX backend."
      );
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((res) => {
        setHealth(res);
        setHealthError(null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setHealth(null);
        setHealthError(
          err instanceof ApiError
            ? err.message
            : "Unable to reach CacheX backend."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setHealthLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const recordHistory = useCallback(
    (item: Omit<ActivityHistoryItem, "id" | "timestamp">) => {
      const entry: ActivityHistoryItem = {
        ...item,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toLocaleTimeString(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 20));
    },
    []
  );

  function handleNavigate(page: PageName) {
    setActivePage(page);
    setMobileMenuOpen(false);
  }

  function handleSelectPolicyForSimulator(policy: PolicyName) {
    setSimPolicy(policy);
    setActivePage("Cache Simulator");
    setMobileMenuOpen(false);
  }

  function handleSendToSimulator(sequence: string, capacity: number) {
    setSimSequence(sequence);
    setSimCapacity(String(capacity));
    setActivePage("Cache Simulator");
    setMobileMenuOpen(false);
  }

  function handleSendToComparison(sequence: string, capacity: number) {
    setCmpSequence(sequence);
    setCmpCapacity(String(capacity));
    setActivePage("Policy Comparison");
    setMobileMenuOpen(false);
  }

  const currentNav =
    NAVIGATION.find((item) => item.name === activePage) ?? NAVIGATION[0];

  const renderSidebarContent = () => (
    <>
      <div className="flex h-20 items-center justify-between border-b border-slate-800 px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/10">
            <Cpu className="h-6 w-6 text-cyan-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-wide">
              Cache<span className="text-cyan-400">X</span>
            </h1>
            <p className="text-xs text-slate-500">Cache Intelligence Platform</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 pt-8">
        <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
          Workspace
        </p>

        <nav className="space-y-2">
          {NAVIGATION.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.name;

            return (
              <button
                key={item.name}
                type="button"
                onClick={() => handleNavigate(item.name)}
                aria-current={isActive ? "page" : undefined}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${
                  isActive
                    ? "border border-cyan-400/20 bg-cyan-400/10 text-cyan-400"
                    : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.name}</span>
                {isActive && (
                  <div className="ml-auto h-2 w-2 rounded-full bg-cyan-400" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto space-y-2 border-t border-slate-800 p-4">
        <button
          type="button"
          onClick={() => {
            setInfoPanel("settings");
            setMobileMenuOpen(false);
          }}
          className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-slate-400 transition hover:bg-slate-800/50 hover:text-slate-200"
        >
          <Settings className="h-5 w-5" />
          Engine &amp; API Info
        </button>
        <button
          type="button"
          onClick={() => {
            setInfoPanel("help");
            setMobileMenuOpen(false);
          }}
          className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-slate-400 transition hover:bg-slate-800/50 hover:text-slate-200"
        >
          <CircleHelp className="h-5 w-5" />
          Architecture Guide
        </button>
        <div className="mt-3 rounded-xl border border-slate-800 bg-[#111c2e] p-3">
          <p className="text-xs font-semibold text-slate-300">CACHEX PROJECT</p>
          <p className="mt-1 text-xs text-slate-500">
            Cache smarter. Benchmark better.
          </p>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#080d19] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-slate-800 bg-[#0c1322] lg:flex lg:flex-col">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-800 bg-[#0c1322]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="min-h-screen lg:ml-64">
        {/* Top Navigation */}
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between gap-3 border-b border-slate-800 bg-[#080d19]/95 px-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-800 bg-[#111c2e] p-2 text-slate-300 transition hover:border-slate-700 hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div>
              <p className="text-xs text-slate-500 sm:text-sm">
                {currentNav.breadcrumb}
              </p>
              <h2 className="text-lg font-semibold sm:text-xl">
                {currentNav.name}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <BackendStatusBadge
              health={health}
              checking={healthLoading}
              error={healthError}
              onRefresh={() => void checkHealth()}
            />

            <button
              type="button"
              onClick={() => setInfoPanel("settings")}
              title="Backend & API Settings"
              className="hidden rounded-lg border border-slate-800 p-2 text-slate-400 transition hover:border-slate-700 hover:text-slate-200 sm:inline-flex"
            >
              <Server className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-400/15 text-sm font-bold text-cyan-400">
                CX
              </div>
              <span className="hidden text-sm text-slate-300 md:block">
                E-Commerce SKU Cache
              </span>
            </div>
          </div>
        </header>

        {/* Backend Unavailable Alert Banner */}
        {healthError && (
          <div className="mx-auto max-w-[1600px] px-5 pt-6 sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
              <p>
                <strong>Backend offline:</strong> {healthError} Start FastAPI
                with{" "}
                <code className="rounded bg-slate-900/70 px-1.5 py-0.5 text-amber-100">
                  uvicorn app.main:app --port 8000
                </code>{" "}
                inside <code className="text-amber-100">cachex-backend/</code>.
              </p>
              <button
                type="button"
                onClick={() => void checkHealth()}
                className="cursor-pointer rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 font-medium text-amber-100 transition hover:bg-amber-400/25"
              >
                Retry Health Check
              </button>
            </div>
          </div>
        )}

        {/* Page Body */}
        <div className="mx-auto max-w-[1600px] space-y-8 p-5 sm:p-8">
          {activePage === "Dashboard" && (
            <DashboardView
              health={health}
              healthError={healthError}
              history={history}
              onNavigate={handleNavigate}
              onSelectPolicyForSimulator={handleSelectPolicyForSimulator}
            />
          )}

          {activePage === "Cache Simulator" && (
            <SimulatorView
              capacityInput={simCapacity}
              onCapacityChange={setSimCapacity}
              selectedPolicy={simPolicy}
              onPolicyChange={setSimPolicy}
              sequenceInput={simSequence}
              onSequenceChange={setSimSequence}
              onRecordHistory={recordHistory}
            />
          )}

          {activePage === "Policy Comparison" && (
            <ComparisonView
              capacityInput={cmpCapacity}
              onCapacityChange={setCmpCapacity}
              sequenceInput={cmpSequence}
              onSequenceChange={setCmpSequence}
              onRecordHistory={recordHistory}
            />
          )}

          {activePage === "Workload Lab" && (
            <WorkloadLabView
              onSendToSimulator={handleSendToSimulator}
              onSendToComparison={handleSendToComparison}
              onRecordHistory={recordHistory}
            />
          )}

          {activePage === "Benchmark Analytics" && <BenchmarkView />}

          {/* Footer */}
          <footer className="flex flex-col justify-between gap-2 border-t border-slate-800 pt-5 text-xs text-slate-500 sm:flex-row">
            <p>&copy; 2026 CacheX. Cache smarter. Benchmark better.</p>
            <p>Java Engine (Role A) &bull; FastAPI (Role B) &bull; React UI (Role C)</p>
          </footer>
        </div>
      </main>

      {/* Info / Settings Modal */}
      {infoPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0e1728] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <h3 className="text-base font-semibold text-slate-100">
                {infoPanel === "settings"
                  ? "Backend & Engine Diagnostics"
                  : "CacheX Architecture & Usage Guide"}
              </h3>
              <button
                type="button"
                onClick={() => setInfoPanel(null)}
                aria-label="Close modal"
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {infoPanel === "settings" ? (
              <div className="mt-4 space-y-3 text-xs text-slate-300">
                <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-3.5">
                  <p className="text-slate-500">Configured API Base (VITE_API_BASE)</p>
                  <p className="mt-1 font-mono text-cyan-300">
                    {API_BASE || "(empty — using Vite dev proxy /api -> :8000)"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-3.5">
                  <p className="text-slate-500">Engine Health (/health)</p>
                  {health ? (
                    <ul className="mt-1.5 space-y-1 font-mono">
                      <li>ok: {String(health.ok)}</li>
                      <li>jarPresent: {String(health.jarPresent)}</li>
                      <li>javaFound: {String(health.javaFound)}</li>
                      <li>javaVersion: {String(health.javaVersion)}</li>
                    </ul>
                  ) : (
                    <p className="mt-1 text-rose-300">
                      {healthError ?? "Not connected"}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-xs leading-5 text-slate-300">
                <p>
                  <strong>Domain Framing:</strong> CacheX models a query-result
                  cache for a high-traffic e-commerce product catalog (SKU
                  lookups).
                </p>
                <ul className="list-disc space-y-1.5 pl-4 text-slate-400">
                  <li>
                    <strong>Cache Simulator:</strong> Single-policy step-by-step
                    playback for FIFO, LRU, and LFU (<code>/api/simulate</code>).
                  </li>
                  <li>
                    <strong>Policy Comparison:</strong> Side-by-side FIFO vs LRU
                    vs LFU trace evaluation (<code>/api/compare</code>).
                  </li>
                  <li>
                    <strong>Workload Lab:</strong> Uniform, Zipfian,
                    Recency-Biased, and Sequential generators plus the
                    Recency-Biased vs Zipfian trade-off proof (
                    <code>/api/workload</code>, <code>/api/simulate-workload</code>
                    ).
                  </li>
                  <li>
                    <strong>Benchmark Analytics:</strong> Saved E1&ndash;E5
                    suites (<code>/api/benchmarks/saved</code>) and live
                    SMALL/MEDIUM runs (<code>/api/benchmark</code>).
                  </li>
                </ul>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setInfoPanel(null)}
                className="cursor-pointer rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
