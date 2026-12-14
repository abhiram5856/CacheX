import { useCallback, useEffect, useState } from "react";
import {
  ChartNoAxesCombined,
  Cpu,
  FlaskConical,
  GitCompareArrows,
  LayoutDashboard,
  Menu,
  X,
} from "lucide-react";
import { BenchmarkView } from "./components/BenchmarkView";
import { ComparisonView } from "./components/ComparisonView";
import { DashboardView } from "./components/DashboardView";
import { SimulatorView } from "./components/SimulatorView";
import { WorkloadLabView } from "./components/WorkloadLabView";
import { ApiError, fetchHealth } from "./services/api";
import type {
  ActivityHistoryItem,
  PageName,
  PolicyName,
} from "./types/cachex";

interface NavItem {
  name: PageName;
  icon: typeof LayoutDashboard;
}

const NAVIGATION: NavItem[] = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Cache Simulator", icon: Cpu },
  { name: "Policy Comparison", icon: GitCompareArrows },
  { name: "Workload Lab", icon: FlaskConical },
  { name: "Benchmark Analytics", icon: ChartNoAxesCombined },
];

function App() {
  const [activePage, setActivePage] = useState<PageName>("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [history, setHistory] = useState<ActivityHistoryItem[]>([]);
  const [simPolicy, setSimPolicy] = useState<PolicyName>("LRU");
  const [simCapacity, setSimCapacity] = useState<string>("2");
  const [simSequence, setSimSequence] = useState<string>(
    "A, B, A, C, A, D, E, A"
  );
  const [cmpCapacity, setCmpCapacity] = useState<string>("2");
  const [cmpSequence, setCmpSequence] = useState<string>(
    "A, B, A, C, A, D, E, A"
  );

  const checkHealth = useCallback(async () => {
    setHealthError(null);
    try {
      const res = await fetchHealth();
      if (!res.ok) {
        setHealthError(
          !res.jarPresent
            ? "cachex.jar not found on backend."
            : !res.javaFound
            ? "Java runtime not found on backend."
            : "Java 17+ required on backend."
        );
      }
    } catch (err) {
      setHealthError(
        err instanceof ApiError
          ? err.message
          : "Unable to reach CacheX backend."
      );
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((res) => {
        if (!res.ok) {
          setHealthError(
            !res.jarPresent
              ? "cachex.jar not found on backend."
              : !res.javaFound
              ? "Java runtime not found on backend."
              : "Java 17+ required on backend."
          );
        } else {
          setHealthError(null);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setHealthError(
          err instanceof ApiError
            ? err.message
            : "Unable to reach CacheX backend."
        );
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

  const renderSidebarContent = () => (
    <>
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
            <Cpu className="h-4 w-4" />
          </div>
          <span className="text-base font-semibold tracking-tight text-slate-100">
            Cache<span className="text-cyan-400">X</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAVIGATION.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.name;

          return (
            <button
              key={item.name}
              type="button"
              onClick={() => handleNavigate(item.name)}
              aria-current={isActive ? "page" : undefined}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                isActive
                  ? "bg-slate-800/80 text-white"
                  : "text-slate-400 hover:bg-slate-800/40 hover:text-slate-200"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? "text-cyan-400" : "text-slate-500"
                }`}
              />
              <span className="truncate">{item.name}</span>
              {item.name === "Dashboard" && history.length > 0 && (
                <span className="ml-auto rounded bg-slate-700/80 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-300">
                  {history.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-56 border-r border-slate-800/80 bg-[#0c101a] lg:flex lg:flex-col">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex w-64 max-w-[85vw] flex-col border-r border-slate-800 bg-[#0c101a]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="min-h-screen lg:ml-56">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-slate-800/80 bg-[#090d16]/90 px-4 backdrop-blur sm:px-8">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg border border-slate-800 bg-[#0f1420] p-1.5 text-slate-300 transition hover:border-slate-700 lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <h1 className="text-sm font-semibold text-slate-100 sm:text-base">
            {activePage}
          </h1>
        </header>

        {healthError && (
          <div className="mx-auto max-w-[1600px] px-4 pt-5 sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              <p>Backend issue: {healthError}</p>
              <button
                type="button"
                onClick={() => void checkHealth()}
                className="cursor-pointer rounded-md border border-amber-400/30 bg-amber-400/15 px-2.5 py-1 font-medium text-amber-100 transition hover:bg-amber-400/25"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-8">
          {activePage === "Dashboard" && (
            <DashboardView
              history={history}
              onNavigate={handleNavigate}
              onSelectPolicyForSimulator={handleSelectPolicyForSimulator}
              onSendToSimulator={handleSendToSimulator}
              onSendToComparison={handleSendToComparison}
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
              onSendToComparison={handleSendToComparison}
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
        </div>
      </main>
    </div>
  );
}

export default App;
