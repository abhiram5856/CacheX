import {
  ArrowRight,
  ChartNoAxesCombined,
  Cpu,
  GitCompareArrows,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ActivityHistoryItem,
  PageName,
  PolicyName,
} from "../types/cachex";
import {
  AXIS_TICK_STYLE,
  CHART_TOOLTIP_STYLE,
  POLICIES,
  PRESET_SEQUENCES,
  formatHitRatio,
} from "../utils/cacheHelpers";
import { RatioSplitBar, VerdictStrip } from "./InsightComponents";
import { EmptyStateCard } from "./StatusStates";

interface DashboardViewProps {
  history: ActivityHistoryItem[];
  onNavigate: (page: PageName) => void;
  onSelectPolicyForSimulator: (policy: PolicyName) => void;
  onSendToSimulator: (sequence: string, capacity: number) => void;
  onSendToComparison: (sequence: string, capacity: number) => void;
}

export function DashboardView({
  history,
  onNavigate,
  onSelectPolicyForSimulator,
  onSendToSimulator,
  onSendToComparison,
}: DashboardViewProps) {
  const latest = history[0] ?? null;
  const byId = (id: string) =>
    PRESET_SEQUENCES.find((p) => p.id === id) ?? PRESET_SEQUENCES[0];
  const exampleSplit = byId("example-split");
  const exampleHotKey = byId("example-frequency");
  const amazonCatalog = byId("amazon-catalog");

  const statCards = [
    {
      label: "Latest Hit Rate",
      value: latest ? formatHitRatio(latest.hitRatio, 1) : "--",
      sub: latest
        ? `${latest.bestPolicy} (${latest.implementation}, cap ${latest.capacity})`
        : "No runs yet",
      accent: "text-cyan-400",
    },
    {
      label: "Requests",
      value: latest ? latest.totalRequests.toLocaleString() : "--",
      sub: latest ? latest.label : "Waiting for run",
      accent: "text-slate-100",
    },
    {
      label: "Cache Hits",
      value: latest ? latest.hits.toLocaleString() : "--",
      sub: latest
        ? `${latest.misses.toLocaleString()} misses`
        : "Served from cache",
      accent: "text-emerald-400",
    },
    {
      label: "Evictions",
      value: latest ? latest.evictions.toLocaleString() : "--",
      sub: latest ? "Entries replaced" : "When cache full",
      accent: "text-amber-400",
    },
  ];

  const recentChartData = history
    .slice(0, 8)
    .reverse()
    .map((entry, idx) => ({
      run: `#${idx + 1} ${entry.bestPolicy}`,
      hitRate: Number((entry.hitRatio * 100).toFixed(1)),
    }));

  return (
    <>
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-100 sm:text-2xl">
            Cache Policy Analyzer
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            FIFO, LRU, and LFU simulation, workload trade-offs, and O(1) vs O(n) benchmarks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("Policy Comparison")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0f1420] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-700"
          >
            <GitCompareArrows className="h-3.5 w-3.5 text-slate-400" />
            Compare All
          </button>
          <button
            type="button"
            onClick={() => onNavigate("Cache Simulator")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            <Cpu className="h-3.5 w-3.5" />
            Open Simulator
          </button>
        </div>
      </section>

      {latest && (
        <VerdictStrip
          tone="success"
          title={`Latest run: ${latest.bestPolicy} hit ${formatHitRatio(latest.hitRatio, 1)}`}
          detail={`${latest.hits.toLocaleString()} hits, ${latest.misses.toLocaleString()} misses, ${latest.evictions.toLocaleString()} evictions (cap ${latest.capacity}, ${latest.implementation})`}
        />
      )}

      {/* KPI Row */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-4"
          >
            <p className="text-xs text-slate-400">{stat.label}</p>
            <p
              className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${stat.accent}`}
            >
              {stat.value}
            </p>
            <p className="mt-1 truncate text-xs text-slate-500">{stat.sub}</p>
          </div>
        ))}
      </section>

      {/* Quick Start Scenarios */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
        <h3 className="text-sm font-semibold text-slate-200">
          Quick Scenarios
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() =>
              onSendToComparison(
                exampleSplit.requests.join(", "),
                exampleSplit.capacity
              )
            }
            className="group cursor-pointer rounded-lg border border-slate-800 bg-[#0a0e17] p-3.5 text-left transition hover:border-slate-700"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Example 1: Policy Split</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:text-cyan-400" />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              FIFO 12.5%, LRU 25.0%, LFU 37.5% at cap=2
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              onSendToComparison(
                exampleHotKey.requests.join(", "),
                exampleHotKey.capacity
              )
            }
            className="group cursor-pointer rounded-lg border border-slate-800 bg-[#0a0e17] p-3.5 text-left transition hover:border-slate-700"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Example 3: Hot Key Retain</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:text-cyan-400" />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              LFU retains A (freq 3) for 42.9% vs 28.6%
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              onSendToSimulator(
                amazonCatalog.requests.join(", "),
                amazonCatalog.capacity
              )
            }
            className="group cursor-pointer rounded-lg border border-slate-800 bg-[#0a0e17] p-3.5 text-left transition hover:border-slate-700"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Amazon Catalog Trace</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:text-cyan-400" />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              ECHO-DOT, FIRE-TV, KINDLE flow (cap=3)
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("Benchmark Analytics")}
            className="group cursor-pointer rounded-lg border border-slate-800 bg-[#0a0e17] p-3.5 text-left transition hover:border-slate-700"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>O(n) vs O(1) Benchmarks</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:text-cyan-400" />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Saved E1-E5 latency &amp; heap reports
            </p>
          </button>
        </div>
      </section>

      {/* Main Grid */}
      <section className="grid gap-5 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5 xl:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">
              Session Hit Ratio History
            </h3>
            <span className="text-xs tabular-nums text-slate-500">
              {history.length} run{history.length === 1 ? "" : "s"}
            </span>
          </div>

          {recentChartData.length > 0 ? (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={recentChartData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="run" stroke="#64748b" tick={AXIS_TICK_STYLE} />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#64748b"
                    tick={AXIS_TICK_STYLE}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    formatter={(value) => [`${value}%`, "Hit Rate"]}
                  />
                  <Bar
                    dataKey="hitRate"
                    fill="#22d3ee"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-4">
              <EmptyStateCard
                icon={ChartNoAxesCombined}
                title="No session activity yet"
                description="Run any preset or simulation to chart results here."
                minHeightClass="min-h-48"
              />
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <h3 className="text-sm font-semibold text-slate-200">Policies</h3>
          <div className="mt-3 space-y-2.5">
            {POLICIES.map((policy) => (
              <button
                key={policy.id}
                type="button"
                onClick={() => onSelectPolicyForSimulator(policy.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0a0e17] px-3.5 py-3 text-left transition hover:border-slate-700"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-100">
                    {policy.label}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {policy.description}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-400">
                  {policy.optimizedComplexity}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {history.length > 0 && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0f1420] p-5">
          <h3 className="text-sm font-semibold text-slate-200">Recent Runs</h3>
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-800/80">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-[#0a0e17] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Time</th>
                  <th className="px-4 py-2.5 font-medium">Run</th>
                  <th className="px-4 py-2.5 font-medium">Top Policy</th>
                  <th className="px-4 py-2.5 font-medium">Cap</th>
                  <th className="px-4 py-2.5 font-medium">Requests</th>
                  <th className="px-4 py-2.5 font-medium">Hit / Miss</th>
                  <th className="px-4 py-2.5 font-medium">Evictions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 bg-[#0c101a] tabular-nums">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 text-slate-400">
                      {item.timestamp}
                    </td>
                    <td className="px-4 py-2.5 text-slate-200">{item.label}</td>
                    <td className="px-4 py-2.5 font-mono text-cyan-300">
                      {item.bestPolicy} ({item.implementation})
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-300">
                      {item.capacity}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-300">
                      {item.totalRequests.toLocaleString()}
                    </td>
                    <td className="min-w-[160px] px-4 py-2.5">
                      <RatioSplitBar
                        hitRatio={item.hitRatio}
                        hits={item.hits}
                        misses={item.misses}
                        heightClass="h-1.5"
                      />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-amber-300">
                      {item.evictions.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
