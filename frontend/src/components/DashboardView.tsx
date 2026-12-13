import {
  Activity,
  ArrowUpRight,
  ChartNoAxesCombined,
  Clock3,
  Cpu,
  Database,
  FlaskConical,
  GitCompareArrows,
  Layers3,
  Zap,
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
  HealthResponse,
  PageName,
  PolicyName,
} from "../types/cachex";
import { POLICIES, formatHitRatio } from "../utils/cacheHelpers";
import { EmptyStateCard } from "./StatusStates";

interface DashboardViewProps {
  health: HealthResponse | null;
  healthError: string | null;
  history: ActivityHistoryItem[];
  onNavigate: (page: PageName) => void;
  onSelectPolicyForSimulator: (policy: PolicyName) => void;
}

export function DashboardView({
  health,
  healthError,
  history,
  onNavigate,
  onSelectPolicyForSimulator,
}: DashboardViewProps) {
  const latest = history[0] ?? null;

  const statCards = [
    {
      title: "Hit Rate",
      value: latest ? formatHitRatio(latest.hitRatio, 1) : "--",
      description: latest
        ? `${latest.bestPolicy} (${latest.implementation}, cap=${latest.capacity})`
        : "Run a simulation to calculate",
      icon: Zap,
      color: "text-cyan-400",
      bg: "bg-cyan-400/10",
    },
    {
      title: "Total Requests",
      value: latest ? latest.totalRequests.toLocaleString() : "--",
      description: latest ? latest.label : "Total simulated requests",
      icon: Activity,
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      title: "Cache Hits",
      value: latest ? latest.hits.toLocaleString() : "--",
      description: latest
        ? `${latest.misses.toLocaleString()} misses recorded`
        : "Requests served from cache",
      icon: Database,
      color: "text-emerald-400",
      bg: "bg-emerald-400/10",
    },
    {
      title: "Evictions",
      value: latest ? latest.evictions.toLocaleString() : "--",
      description: latest
        ? "Items evicted from cache"
        : "Items removed from cache",
      icon: Layers3,
      color: "text-orange-400",
      bg: "bg-orange-400/10",
    },
  ];

  const recentChartData = history
    .slice(0, 8)
    .reverse()
    .map((entry, idx) => ({
      run: `#${idx + 1} ${entry.bestPolicy}`,
      hitRate: Number((entry.hitRatio * 100).toFixed(1)),
      hits: entry.hits,
      misses: entry.misses,
    }));

  return (
    <>
      {/* Welcome Section */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Cache Overview
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            E-commerce product catalog query-result cache analyzer powered by
            Role A Java Engine &amp; Role B FastAPI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#111c2e] px-4 py-2.5 text-xs text-slate-300">
            <Activity
              className={`h-4 w-4 ${
                health?.ok
                  ? "text-emerald-400"
                  : healthError
                  ? "text-rose-400"
                  : "text-cyan-400"
              }`}
            />
            {health?.ok
              ? `FastAPI + Java ${health.javaVersion ?? "17+"} connected`
              : healthError
              ? "Backend unavailable — start FastAPI on :8000"
              : latest
              ? `Last run: ${latest.bestPolicy}`
              : "Checking engine status"}
          </div>
          <button
            type="button"
            onClick={() => onNavigate("Cache Simulator")}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            <Cpu className="h-4 w-4" />
            Launch Simulator
          </button>
        </div>
      </section>

      {/* Statistics Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.title}
              className="rounded-2xl border border-slate-800 bg-[#0e1728] p-5 transition hover:border-slate-700"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{stat.title}</p>
                <div className={`rounded-xl p-2.5 ${stat.bg}`}>
                  <Icon className={`h-5 w-5 ${stat.color}`} />
                </div>
              </div>

              <h3 className="mt-5 text-3xl font-bold tracking-tight">
                {stat.value}
              </h3>

              <p className="mt-2 truncate text-xs text-slate-500">
                {stat.description}
              </p>
            </div>
          );
        })}
      </section>

      {/* Main Analytics Section */}
      <section className="grid gap-5 xl:grid-cols-3">
        {/* Cache Activity */}
        <div className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Cache Activity</h3>
              <p className="mt-1 text-xs text-slate-500">
                Hit ratio (%) across your recent backend-verified runs
              </p>
            </div>

            <span className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-400">
              {history.length > 0
                ? `${history.length} run${history.length === 1 ? "" : "s"} recorded`
                : "No simulation selected"}
            </span>
          </div>

          {recentChartData.length > 0 ? (
            <div className="mt-6 h-64 w-full rounded-xl border border-slate-800 bg-[#0a1220] p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={recentChartData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="run"
                    stroke="#94a3b8"
                    tick={{ fill: "#94a3b8", fontSize: 12 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#94a3b8"
                    tick={{ fill: "#94a3b8", fontSize: 12 }}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e1728",
                      borderColor: "#1e293b",
                      borderRadius: "0.75rem",
                      color: "#f1f5f9",
                    }}
                    formatter={(value) => [`${value}%`, "Hit Rate"]}
                  />
                  <Bar
                    dataKey="hitRate"
                    fill="#22d3ee"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-6">
              <EmptyStateCard
                icon={ChartNoAxesCombined}
                title="No analytics data yet"
                description="Run a simulation, policy comparison, or workload experiment to visualize real hit rates and activity here."
                minHeightClass="min-h-64"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate("Cache Simulator")}
                      className="cursor-pointer rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
                    >
                      Open Cache Simulator
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate("Workload Lab")}
                      className="cursor-pointer rounded-lg border border-slate-700 bg-[#111c2e] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-600"
                    >
                      Open Workload Lab
                    </button>
                  </div>
                }
              />
            </div>
          )}
        </div>

        {/* Quick Overview */}
        <div className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
          <h3 className="font-semibold">Cache Policies</h3>
          <p className="mt-1 text-xs text-slate-500">
            Click a policy to inspect in the simulator
          </p>

          <div className="mt-6 space-y-3">
            {POLICIES.map((policy) => (
              <button
                key={policy.id}
                type="button"
                onClick={() => onSelectPolicyForSimulator(policy.id)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-800 bg-[#111c2e] p-4 text-left transition hover:border-cyan-400/40"
              >
                <div className={`h-9 w-1 rounded-full ${policy.accentBar}`} />
                <div>
                  <p className="text-sm font-semibold text-slate-100">
                    {policy.label}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {policy.description} • {policy.optimizedComplexity}
                  </p>
                </div>
                <ArrowUpRight className="ml-auto h-4 w-4 text-slate-500" />
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate("Policy Comparison")}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-[#0a1220] px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <GitCompareArrows className="h-3.5 w-3.5 text-cyan-400" />
              Compare All
            </button>
            <button
              type="button"
              onClick={() => onNavigate("Benchmark Analytics")}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-[#0a1220] px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <FlaskConical className="h-3.5 w-3.5 text-purple-400" />
              Benchmarks
            </button>
          </div>
        </div>
      </section>

      {/* Recent Activity */}
      <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold">Recent Simulations</h3>
            <p className="mt-1 text-xs text-slate-500">
              Latest real engine executions from this session
            </p>
          </div>
          <Clock3 className="h-5 w-5 text-slate-500" />
        </div>

        {history.length > 0 ? (
          <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Run</th>
                  <th className="px-4 py-3 font-medium">Top Policy</th>
                  <th className="px-4 py-3 font-medium">Capacity</th>
                  <th className="px-4 py-3 font-medium">Requests</th>
                  <th className="px-4 py-3 font-medium">Hit Ratio</th>
                  <th className="px-4 py-3 font-medium">Evictions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-[#111c2e]/60">
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {item.timestamp}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-200">
                      {item.label}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-cyan-300">
                      {item.bestPolicy} ({item.implementation})
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {item.capacity}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {item.totalRequests.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-emerald-300">
                      {formatHitRatio(item.hitRatio)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-orange-300">
                      {item.evictions.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-6 flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 py-6">
            <Database className="h-7 w-7 text-slate-600" />
            <p className="mt-3 text-sm text-slate-400">
              No simulations available
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Your simulation history will appear here after running against the
              backend.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
