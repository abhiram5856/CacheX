import { useState } from "react";
import {
  LayoutDashboard,
  Cpu,
  GitCompareArrows,
  ChartNoAxesCombined,
  Settings,
  Search,
  Bell,
  ChevronDown,
  Activity,
  Database,
  Zap,
  ArrowUpRight,
  CircleHelp,
  Clock3,
  Layers3,
  Play,
  RotateCcw,
  AlertCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

type PageName =
  | "Dashboard"
  | "Cache Simulator"
  | "Policy Comparison"
  | "Benchmark Analytics";

type PolicyName = "FIFO" | "LRU" | "LFU";

interface SimulationStep {
  requestNumber: number;
  key: string;
  result: "Hit" | "Miss";
  cacheContents: string[];
  evictedKey: string | null;
}

interface SimulationSummary {
  policy: PolicyName;
  capacity: number;
  totalRequests: number;
  hits: number;
  misses: number;
  hitRate: number;
  evictions: number;
  steps: SimulationStep[];
}

type WorkloadType = "Recency-biased" | "Zipfian";

interface BenchmarkPolicyResult {
  policy: PolicyName;
  hits: number;
  misses: number;
  hitRate: number;
  evictions: number;
  estimatedTimeMs: number;
  estimatedMemoryKb: number;
  estimatedThroughputOps: number;
}

interface BenchmarkSummary {
  capacity: number;
  requestCount: number;
  keyspaceSize: number;
  workload: WorkloadType;
  workloadDescription: string;
  results: BenchmarkPolicyResult[];
}

interface NavItem {
  name: PageName;
  icon: typeof LayoutDashboard;
  breadcrumb: string;
  subtitle: string;
  placeholderTitle: string;
  placeholderDescription: string;
}

const navigation: NavItem[] = [
  {
    name: "Dashboard",
    icon: LayoutDashboard,
    breadcrumb: "Workspace / Overview",
    subtitle: "Monitor cache performance and analyze replacement policies.",
    placeholderTitle: "",
    placeholderDescription: "",
  },
  {
    name: "Cache Simulator",
    icon: Cpu,
    breadcrumb: "Workspace / Cache Simulator",
    subtitle: "Configure cache capacity, workloads, and replacement policies.",
    placeholderTitle: "Cache Simulator Workspace",
    placeholderDescription:
      "Interactive cache simulation controls, workload traces, and step-by-step hit/miss execution will appear here.",
  },
  {
    name: "Policy Comparison",
    icon: GitCompareArrows,
    breadcrumb: "Workspace / Policy Comparison",
    subtitle: "Evaluate FIFO, LRU, and LFU side by side across identical traces.",
    placeholderTitle: "Policy Comparison View",
    placeholderDescription:
      "Side-by-side policy benchmarking tables and eviction delta breakdowns will appear here.",
  },
  {
    name: "Benchmark Analytics",
    icon: ChartNoAxesCombined,
    breadcrumb: "Workspace / Benchmark Analytics",
    subtitle: "Inspect detailed latency, hit ratio, and eviction metrics.",
    placeholderTitle: "Benchmark Analytics Suite",
    placeholderDescription:
      "Historical benchmark charts, throughput distributions, and workload reports will appear here.",
  },
];

const stats = [
  {
    title: "Hit Rate",
    value: "--",
    description: "Run a simulation to calculate",
    icon: Zap,
    color: "text-cyan-400",
    bg: "bg-cyan-400/10",
  },
  {
    title: "Total Requests",
    value: "--",
    description: "Total simulated requests",
    icon: Activity,
    color: "text-blue-400",
    bg: "bg-blue-400/10",
  },
  {
    title: "Cache Hits",
    value: "--",
    description: "Requests served from cache",
    icon: Database,
    color: "text-emerald-400",
    bg: "bg-emerald-400/10",
  },
  {
    title: "Evictions",
    value: "--",
    description: "Items removed from cache",
    icon: Layers3,
    color: "text-orange-400",
    bg: "bg-orange-400/10",
  },
];

const policies: {
  id: PolicyName;
  label: string;
  description: string;
  accentBar: string;
  accentText: string;
  accessComplexity: string;
  spaceComplexity: string;
}[] = [
  {
    id: "FIFO",
    label: "FIFO",
    description: "First In, First Out",
    accentBar: "bg-blue-400",
    accentText: "text-blue-400",
    accessComplexity: "O(1)",
    spaceComplexity: "O(n)",
  },
  {
    id: "LRU",
    label: "LRU",
    description: "Least Recently Used",
    accentBar: "bg-cyan-400",
    accentText: "text-cyan-400",
    accessComplexity: "O(1)",
    spaceComplexity: "O(n)",
  },
  {
    id: "LFU",
    label: "LFU",
    description: "Least Frequently Used",
    accentBar: "bg-purple-400",
    accentText: "text-purple-400",
    accessComplexity: "O(1) amortized",
    spaceComplexity: "O(n)",
  },
];

function parseSimulationInput(
  capacityRaw: string,
  sequenceRaw: string
): { capacity: number; keys: string[] } | { error: string } {
  const parsedCapacity = Number.parseInt(capacityRaw, 10);
  if (Number.isNaN(parsedCapacity) || parsedCapacity < 1) {
    return { error: "Please enter a cache capacity of at least 1." };
  }

  const parsedKeys = sequenceRaw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (parsedKeys.length === 0) {
    return {
      error:
        "Please enter at least one comma-separated cache key (for example: A, B, C, A).",
    };
  }

  return { capacity: parsedCapacity, keys: parsedKeys };
}

// Temporary frontend-only simulation logic for initial UI preview.
// This will be replaced with backend API results in a later stage.
function runTemporarySimulation(
  capacity: number,
  policy: PolicyName,
  keys: string[]
): SimulationSummary {
  const cache: string[] = [];
  const frequencies = new Map<string, number>();
  const steps: SimulationStep[] = [];

  let hits = 0;
  let misses = 0;
  let evictions = 0;

  keys.forEach((key, index) => {
    const isHit = cache.includes(key);
    let evictedKey: string | null = null;

    if (isHit) {
      hits += 1;

      if (policy === "LRU") {
        // Move the accessed key to the end (most recently used position).
        const currentIndex = cache.indexOf(key);
        cache.splice(currentIndex, 1);
        cache.push(key);
      } else if (policy === "LFU") {
        frequencies.set(key, (frequencies.get(key) ?? 0) + 1);
      }
    } else {
      misses += 1;

      if (cache.length >= capacity) {
        evictions += 1;

        if (policy === "FIFO" || policy === "LRU") {
          // Index 0 is the oldest inserted (FIFO) or least recently used (LRU).
          evictedKey = cache.shift() ?? null;
        } else {
          // LFU: evict the key with the lowest frequency (FIFO tie-breaker).
          let victimIndex = 0;
          let lowestFreq = frequencies.get(cache[0]) ?? 0;

          for (let i = 1; i < cache.length; i += 1) {
            const candidateFreq = frequencies.get(cache[i]) ?? 0;
            if (candidateFreq < lowestFreq) {
              lowestFreq = candidateFreq;
              victimIndex = i;
            }
          }

          evictedKey = cache.splice(victimIndex, 1)[0] ?? null;
          if (evictedKey !== null) {
            frequencies.delete(evictedKey);
          }
        }
      }

      cache.push(key);
      if (policy === "LFU") {
        frequencies.set(key, 1);
      }
    }

    steps.push({
      requestNumber: index + 1,
      key,
      result: isHit ? "Hit" : "Miss",
      cacheContents: [...cache],
      evictedKey,
    });
  });

  const totalRequests = keys.length;
  const hitRate = totalRequests > 0 ? (hits / totalRequests) * 100 : 0;

  return {
    policy,
    capacity,
    totalRequests,
    hits,
    misses,
    hitRate,
    evictions,
    steps,
  };
}

const workloadOptions: {
  id: WorkloadType;
  label: string;
  description: string;
}[] = [
  {
    id: "Recency-biased",
    label: "Recency-biased",
    description:
      "Temporal locality workload where recently requested keys are frequently re-accessed.",
  },
  {
    id: "Zipfian",
    label: "Zipfian",
    description:
      "Skewed frequency distribution where a small hot subset of keys receives most traffic.",
  },
];

function createSeededRandom(initialSeed: number): () => number {
  let seed = initialSeed >>> 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateBenchmarkWorkload(
  capacity: number,
  requestCount: number,
  workload: WorkloadType
): { keys: string[]; keyspaceSize: number } {
  const keyspaceSize = Math.max(capacity * 3, 24);
  const nextRand = createSeededRandom(
    capacity * 131 + requestCount * 17 + (workload === "Zipfian" ? 97 : 41)
  );
  const keys: string[] = [];

  if (workload === "Recency-biased") {
    const hotWindowSize = Math.max(2, Math.min(keyspaceSize, Math.ceil(capacity * 0.85)));
    const recentWindow: number[] = [];

    for (let i = 0; i < hotWindowSize; i += 1) {
      recentWindow.push(i);
    }

    for (let i = 0; i < requestCount; i += 1) {
      let keyIndex: number;
      if (nextRand() < 0.78 && recentWindow.length > 0) {
        const pick = Math.floor(nextRand() * recentWindow.length);
        keyIndex = recentWindow[pick];
      } else {
        keyIndex = Math.floor(nextRand() * keyspaceSize);
      }

      if (!recentWindow.includes(keyIndex)) {
        recentWindow.push(keyIndex);
        if (recentWindow.length > hotWindowSize) {
          recentWindow.shift();
        }
      }

      keys.push(`K${keyIndex + 1}`);
    }
  } else {
    // Build cumulative Zipfian probabilities over keyspaceSize items
    const cumulativeWeights: number[] = [];
    let totalWeight = 0;
    for (let i = 0; i < keyspaceSize; i += 1) {
      totalWeight += 1 / Math.pow(i + 1, 1.1);
      cumulativeWeights.push(totalWeight);
    }

    for (let i = 0; i < requestCount; i += 1) {
      const target = nextRand() * totalWeight;
      let low = 0;
      let high = cumulativeWeights.length - 1;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (cumulativeWeights[mid] < target) {
          low = mid + 1;
        } else {
          high = mid;
        }
      }
      keys.push(`K${low + 1}`);
    }
  }

  return { keys, keyspaceSize };
}

function simulatePolicyCounts(
  capacity: number,
  policy: PolicyName,
  keys: string[]
): { hits: number; misses: number; hitRate: number; evictions: number } {
  let hits = 0;
  let misses = 0;
  let evictions = 0;

  if (policy === "FIFO") {
    const cacheSet = new Set<string>();
    const queue: string[] = [];

    for (const key of keys) {
      if (cacheSet.has(key)) {
        hits += 1;
      } else {
        misses += 1;
        if (cacheSet.size >= capacity) {
          evictions += 1;
          const evicted = queue.shift();
          if (evicted !== undefined) {
            cacheSet.delete(evicted);
          }
        }
        cacheSet.add(key);
        queue.push(key);
      }
    }
  } else if (policy === "LRU") {
    const cacheMap = new Map<string, boolean>();

    for (const key of keys) {
      if (cacheMap.has(key)) {
        hits += 1;
        cacheMap.delete(key);
        cacheMap.set(key, true);
      } else {
        misses += 1;
        if (cacheMap.size >= capacity) {
          evictions += 1;
          const oldestKey = cacheMap.keys().next().value;
          if (oldestKey !== undefined) {
            cacheMap.delete(oldestKey);
          }
        }
        cacheMap.set(key, true);
      }
    }
  } else {
    const cacheOrder: string[] = [];
    const frequencies = new Map<string, number>();

    for (const key of keys) {
      if (frequencies.has(key)) {
        hits += 1;
        frequencies.set(key, (frequencies.get(key) ?? 0) + 1);
      } else {
        misses += 1;
        if (cacheOrder.length >= capacity) {
          evictions += 1;
          let victimIndex = 0;
          let lowestFreq = frequencies.get(cacheOrder[0]) ?? 0;

          for (let i = 1; i < cacheOrder.length; i += 1) {
            const candidateFreq = frequencies.get(cacheOrder[i]) ?? 0;
            if (candidateFreq < lowestFreq) {
              lowestFreq = candidateFreq;
              victimIndex = i;
            }
          }

          const [evictedKey] = cacheOrder.splice(victimIndex, 1);
          if (evictedKey !== undefined) {
            frequencies.delete(evictedKey);
          }
        }
        cacheOrder.push(key);
        frequencies.set(key, 1);
      }
    }
  }

  const hitRate = keys.length > 0 ? (hits / keys.length) * 100 : 0;
  return { hits, misses, hitRate, evictions };
}

// Temporary frontend-only benchmark generator and metric estimator for UI preview.
// Replace with real backend benchmark measurements in a later integration phase.
function runTemporaryBenchmark(
  capacity: number,
  requestCount: number,
  workload: WorkloadType
): BenchmarkSummary {
  const { keys, keyspaceSize } = generateBenchmarkWorkload(
    capacity,
    requestCount,
    workload
  );

  const policyCostConfig: Record<
    PolicyName,
    { msPerReq: number; bytesPerEntry: number }
  > = {
    FIFO: { msPerReq: 0.0021, bytesPerEntry: 64 },
    LRU: { msPerReq: 0.0027, bytesPerEntry: 96 },
    LFU: { msPerReq: 0.0035, bytesPerEntry: 128 },
  };

  const results: BenchmarkPolicyResult[] = policies.map((policy) => {
    const counts = simulatePolicyCounts(capacity, policy.id, keys);
    const cost = policyCostConfig[policy.id];
    const estimatedTimeMs = Number(
      Math.max(0.1, requestCount * cost.msPerReq).toFixed(2)
    );
    const estimatedMemoryKb = Number(
      (12 + (capacity * cost.bytesPerEntry) / 1024).toFixed(1)
    );
    const estimatedThroughputOps = Math.round(
      (requestCount / estimatedTimeMs) * 1000
    );

    return {
      policy: policy.id,
      hits: counts.hits,
      misses: counts.misses,
      hitRate: counts.hitRate,
      evictions: counts.evictions,
      estimatedTimeMs,
      estimatedMemoryKb,
      estimatedThroughputOps,
    };
  });

  const workloadMeta =
    workloadOptions.find((item) => item.id === workload) ?? workloadOptions[0];

  return {
    capacity,
    requestCount,
    keyspaceSize,
    workload,
    workloadDescription: workloadMeta.description,
    results,
  };
}

function App() {
  const [activePage, setActivePage] = useState<PageName>("Dashboard");
  const [capacityInput, setCapacityInput] = useState<string>("3");
  const [selectedPolicy, setSelectedPolicy] = useState<PolicyName>("FIFO");
  const [sequenceInput, setSequenceInput] = useState<string>(
    "A, B, C, A, D, B, E"
  );
  const [simulationError, setSimulationError] = useState<string | null>(null);
  const [simulationResult, setSimulationResult] =
    useState<SimulationSummary | null>(null);
  const [comparisonCapacityInput, setComparisonCapacityInput] =
    useState<string>("3");
  const [comparisonSequenceInput, setComparisonSequenceInput] = useState<string>(
    "A, B, C, A, D, B, E, A, C, D"
  );
  const [comparisonError, setComparisonError] = useState<string | null>(null);
  const [comparisonResults, setComparisonResults] = useState<
    SimulationSummary[] | null
  >(null);
  const [benchmarkCapacityInput, setBenchmarkCapacityInput] =
    useState<string>("16");
  const [benchmarkRequestsInput, setBenchmarkRequestsInput] =
    useState<string>("500");
  const [benchmarkWorkload, setBenchmarkWorkload] =
    useState<WorkloadType>("Recency-biased");
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const [benchmarkSummary, setBenchmarkSummary] =
    useState<BenchmarkSummary | null>(null);

  const currentNav =
    navigation.find((item) => item.name === activePage) ?? navigation[0];

  function handleRunSimulation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = parseSimulationInput(capacityInput, sequenceInput);
    if ("error" in parsed) {
      setSimulationError(parsed.error);
      return;
    }

    setSimulationError(null);
    setSimulationResult(
      runTemporarySimulation(parsed.capacity, selectedPolicy, parsed.keys)
    );
  }

  function handleClearSimulation() {
    setCapacityInput("3");
    setSelectedPolicy("FIFO");
    setSequenceInput("");
    setSimulationError(null);
    setSimulationResult(null);
  }

  function handleComparePolicies(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = parseSimulationInput(
      comparisonCapacityInput,
      comparisonSequenceInput
    );
    if ("error" in parsed) {
      setComparisonError(parsed.error);
      return;
    }

    setComparisonError(null);
    setComparisonResults(
      policies.map((policy) =>
        runTemporarySimulation(parsed.capacity, policy.id, parsed.keys)
      )
    );
  }

  function handleClearComparison() {
    setComparisonCapacityInput("3");
    setComparisonSequenceInput("");
    setComparisonError(null);
    setComparisonResults(null);
  }

  function handleRunBenchmark(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsedCapacity = Number.parseInt(benchmarkCapacityInput, 10);
    if (
      Number.isNaN(parsedCapacity) ||
      parsedCapacity < 1 ||
      parsedCapacity > 500
    ) {
      setBenchmarkError(
        "Please enter a cache capacity between 1 and 500 for this frontend preview."
      );
      return;
    }

    const parsedRequests = Number.parseInt(benchmarkRequestsInput, 10);
    if (
      Number.isNaN(parsedRequests) ||
      parsedRequests < 10 ||
      parsedRequests > 10000
    ) {
      setBenchmarkError(
        "Please enter a request count between 10 and 10,000 for this frontend preview."
      );
      return;
    }

    setBenchmarkError(null);
    setBenchmarkSummary(
      runTemporaryBenchmark(parsedCapacity, parsedRequests, benchmarkWorkload)
    );
  }

  const comparisonChartData = comparisonResults
    ? comparisonResults.map((result) => ({
        policy: result.policy,
        hitRate: Number(result.hitRate.toFixed(1)),
        Hits: result.hits,
        Misses: result.misses,
        Evictions: result.evictions,
      }))
    : [];

  const benchmarkChartData = benchmarkSummary
    ? benchmarkSummary.results.map((item) => ({
        policy: item.policy,
        hitRate: Number(item.hitRate.toFixed(1)),
        throughput: item.estimatedThroughputOps,
        executionTimeMs: item.estimatedTimeMs,
      }))
    : [];

  const benchmarkTopHitPolicy = benchmarkSummary
    ? benchmarkSummary.results.reduce((best, item) =>
        item.hitRate > best.hitRate ? item : best
      )
    : null;

  const benchmarkAvgTimeMs = benchmarkSummary
    ? benchmarkSummary.results.reduce(
        (sum, item) => sum + item.estimatedTimeMs,
        0
      ) / benchmarkSummary.results.length
    : null;

  const benchmarkPeakMemoryKb = benchmarkSummary
    ? Math.max(
        ...benchmarkSummary.results.map((item) => item.estimatedMemoryKb)
      )
    : null;

  const benchmarkPeakThroughput = benchmarkSummary
    ? Math.max(
        ...benchmarkSummary.results.map((item) => item.estimatedThroughputOps)
      )
    : null;

  return (
    <div className="min-h-screen bg-[#080d19] text-slate-100">

      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-slate-800 bg-[#0c1322] lg:flex lg:flex-col">

        <div className="flex h-20 items-center gap-3 border-b border-slate-800 px-6">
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

        <div className="px-4 pt-8">
          <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
            Workspace
          </p>

          <nav className="space-y-2">
            {navigation.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.name;

              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setActivePage(item.name)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${
                    isActive
                      ? "border border-cyan-400/20 bg-cyan-400/10 text-cyan-400"
                      : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {item.name}
                  {isActive && (
                    <div className="ml-auto h-2 w-2 rounded-full bg-cyan-400" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto space-y-2 border-t border-slate-800 p-4">
          <div className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400">
            <Settings className="h-5 w-5" />
            Settings
          </div>
          <div className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400">
            <CircleHelp className="h-5 w-5" />
            Help & Support
          </div>
          <div className="mt-3 rounded-xl border border-slate-800 bg-[#111c2e] p-3">
            <p className="text-xs font-semibold text-slate-300">CACHEX PROJECT</p>
            <p className="mt-1 text-xs text-slate-500">
              Cache smarter. Benchmark better.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-h-screen lg:ml-64">

        {/* Top Navigation */}
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-slate-800 bg-[#080d19]/95 px-5 backdrop-blur-md sm:px-8">

          <div>
            <p className="text-sm text-slate-500">{currentNav.breadcrumb}</p>
            <h2 className="text-xl font-semibold">{currentNav.name}</h2>
          </div>

          <div className="flex items-center gap-4">
            <button className="hidden h-10 items-center gap-2 rounded-lg border border-slate-800 bg-[#111c2e] px-3 text-sm text-slate-400 sm:flex">
              <Search className="h-4 w-4" />
              Search
            </button>

            <button className="rounded-lg border border-slate-800 p-2.5 text-slate-400">
              <Bell className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 border-l border-slate-800 pl-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-400/15 text-sm font-bold text-cyan-400">
                CX
              </div>
              <span className="hidden text-sm text-slate-300 sm:block">
                CacheX Team
              </span>
              <ChevronDown className="hidden h-4 w-4 text-slate-500 sm:block" />
            </div>
          </div>
        </header>

        {/* Page Body */}
        <div className="mx-auto max-w-[1600px] space-y-8 p-5 sm:p-8">
          {activePage === "Dashboard" ? (
            <>
              {/* Welcome Section */}
              <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Cache Overview
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Monitor cache performance and analyze replacement policies.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#111c2e] px-4 py-2.5 text-sm text-slate-400">
              <Activity className="h-4 w-4 text-cyan-400" />
              Waiting for simulation
            </div>
          </section>

          {/* Statistics Cards */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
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

                  <p className="mt-2 text-xs text-slate-500">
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
                    Monitor cache hits and misses during simulation
                  </p>
                </div>

                <span className="rounded-lg border border-slate-800 px-3 py-2 text-xs text-slate-400">
                  No simulation selected
                </span>
              </div>

              <div className="mt-6 flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0a1220] px-4 text-center">
                <div className="rounded-2xl bg-cyan-400/10 p-4">
                  <ChartNoAxesCombined className="h-8 w-8 text-cyan-400" />
                </div>
                <h4 className="mt-4 font-medium text-slate-300">
                  No analytics data yet
                </h4>
                <p className="mt-2 max-w-sm text-xs leading-6 text-slate-500">
                  Run a cache simulation to visualize hit rates, misses and
                  cache activity here.
                </p>
              </div>
            </div>

            {/* Quick Overview */}
            <div className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
              <h3 className="font-semibold">Cache Policies</h3>
              <p className="mt-1 text-xs text-slate-500">
                Available replacement algorithms
              </p>

              <div className="mt-6 space-y-4">
                {[
                  { name: "FIFO", detail: "First In First Out", color: "bg-blue-400" },
                  { name: "LRU", detail: "Least Recently Used", color: "bg-cyan-400" },
                  { name: "LFU", detail: "Least Frequently Used", color: "bg-purple-400" },
                ].map((policy) => (
                  <div
                    key={policy.name}
                    className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#111c2e] p-4"
                  >
                    <div className={`h-9 w-1 rounded-full ${policy.color}`} />
                    <div>
                      <p className="text-sm font-semibold">{policy.name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {policy.detail}
                      </p>
                    </div>
                    <ArrowUpRight className="ml-auto h-4 w-4 text-slate-500" />
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Recent Activity */}
          <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Recent Simulations</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Your latest cache simulation results
                </p>
              </div>
              <Clock3 className="h-5 w-5 text-slate-500" />
            </div>

            <div className="mt-6 flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700">
              <Database className="h-7 w-7 text-slate-600" />
              <p className="mt-3 text-sm text-slate-400">
                No simulations available
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Your simulation history will appear here.
              </p>
            </div>
          </section>
            </>
          ) : activePage === "Cache Simulator" ? (
            <>
              {/* Simulator Header */}
              <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                    Cache Simulator
                  </h2>
                  <p className="mt-2 text-sm text-slate-400">
                    {currentNav.subtitle}
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-4 py-2.5 text-xs font-medium text-amber-300">
                  <Cpu className="h-4 w-4 shrink-0" />
                  Temporary Frontend Preview (Local Mock Logic)
                </div>
              </section>

              {/* Simulation Controls */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">Simulation Configuration</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Runs temporary client-side simulation logic for UI preview
                      only — not connected to the backend yet.
                    </p>
                  </div>

                  <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-400">
                    Temporary UI Preview
                  </span>
                </div>

                <form onSubmit={handleRunSimulation} className="mt-6 space-y-6">
                  <div className="grid gap-5 lg:grid-cols-3">
                    {/* Cache Capacity */}
                    <div>
                      <label
                        htmlFor="cache-capacity"
                        className="block text-sm font-medium text-slate-300"
                      >
                        Cache Capacity
                      </label>
                      <input
                        id="cache-capacity"
                        type="number"
                        min={1}
                        step={1}
                        value={capacityInput}
                        onChange={(e) => setCapacityInput(e.target.value)}
                        className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Maximum number of items stored in cache (default: 3).
                      </p>
                    </div>

                    {/* Algorithm Selection */}
                    <div className="lg:col-span-2">
                      <span className="block text-sm font-medium text-slate-300">
                        Replacement Algorithm
                      </span>
                      <div className="mt-2 grid gap-3 sm:grid-cols-3">
                        {policies.map((policy) => {
                          const isSelected = selectedPolicy === policy.id;
                          return (
                            <button
                              key={policy.id}
                              type="button"
                              onClick={() => setSelectedPolicy(policy.id)}
                              className={`cursor-pointer rounded-xl border px-4 py-2.5 text-left transition ${
                                isSelected
                                  ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-300"
                                  : "border-slate-800 bg-[#0a1220] text-slate-300 hover:border-slate-700"
                              }`}
                            >
                              <p className="text-sm font-semibold">
                                {policy.label}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {policy.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Request Sequence Input */}
                  <div>
                    <label
                      htmlFor="request-sequence"
                      className="block text-sm font-medium text-slate-300"
                    >
                      Request Sequence (comma-separated keys)
                    </label>
                    <input
                      id="request-sequence"
                      type="text"
                      value={sequenceInput}
                      onChange={(e) => setSequenceInput(e.target.value)}
                      placeholder="e.g. A, B, C, A, D, B, E"
                      className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 text-sm text-slate-100 placeholder-slate-600 outline-none transition focus:border-cyan-400/60"
                    />
                    <p className="mt-1.5 text-xs text-slate-500">
                      Enter keys separated by commas to simulate cache lookups
                      in order.
                    </p>
                  </div>

                  {simulationError && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {simulationError}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
                    >
                      <Play className="h-4 w-4" />
                      Run Simulation
                    </button>

                    <button
                      type="button"
                      onClick={handleClearSimulation}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-[#111c2e] px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Clear
                    </button>
                  </div>
                </form>
              </section>

              {/* Results Summary */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-semibold">Simulation Results</h3>
                    <p className="text-xs text-slate-500">
                      {simulationResult
                        ? `Showing temporary frontend preview results for ${simulationResult.policy} (capacity ${simulationResult.capacity}).`
                        : "Run a simulation above to view metrics and step-by-step trace."}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  {[
                    {
                      label: "Total Requests",
                      value: simulationResult
                        ? String(simulationResult.totalRequests)
                        : "--",
                      accent: "text-blue-400",
                    },
                    {
                      label: "Hits",
                      value: simulationResult
                        ? String(simulationResult.hits)
                        : "--",
                      accent: "text-emerald-400",
                    },
                    {
                      label: "Misses",
                      value: simulationResult
                        ? String(simulationResult.misses)
                        : "--",
                      accent: "text-rose-400",
                    },
                    {
                      label: "Hit Rate",
                      value: simulationResult
                        ? `${simulationResult.hitRate.toFixed(1)}%`
                        : "--",
                      accent: "text-cyan-400",
                    },
                    {
                      label: "Evictions",
                      value: simulationResult
                        ? String(simulationResult.evictions)
                        : "--",
                      accent: "text-orange-400",
                    },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-2xl border border-slate-800 bg-[#0e1728] p-5"
                    >
                      <p className="text-xs text-slate-400">{metric.label}</p>
                      <p
                        className={`mt-3 text-2xl font-bold tracking-tight ${metric.accent}`}
                      >
                        {metric.value}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Step-by-Step Simulation Table */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">
                      Step-by-Step Simulation Trace
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Cache state after each key access (temporary frontend
                      simulation)
                    </p>
                  </div>
                  {simulationResult && (
                    <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-300">
                      {simulationResult.steps.length} steps recorded
                    </span>
                  )}
                </div>

                {simulationResult ? (
                  <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">Request #</th>
                          <th className="px-4 py-3 font-medium">
                            Requested Key
                          </th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 font-medium">
                            Cache Contents After Access
                          </th>
                          <th className="px-4 py-3 font-medium">Evicted Key</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                        {simulationResult.steps.map((step) => (
                          <tr
                            key={step.requestNumber}
                            className="transition hover:bg-[#111c2e]/60"
                          >
                            <td className="px-4 py-3 text-slate-400">
                              #{step.requestNumber}
                            </td>
                            <td className="px-4 py-3 font-mono font-semibold text-slate-100">
                              {step.key}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                  step.result === "Hit"
                                    ? "bg-emerald-400/15 text-emerald-300"
                                    : "bg-rose-400/15 text-rose-300"
                                }`}
                              >
                                {step.result}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1.5">
                                {step.cacheContents.map((cachedKey, idx) => (
                                  <span
                                    key={`${step.requestNumber}-${cachedKey}-${idx}`}
                                    className="rounded-md border border-slate-700 bg-[#111c2e] px-2 py-0.5 font-mono text-xs text-cyan-300"
                                  >
                                    {cachedKey}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs">
                              {step.evictedKey ? (
                                <span className="rounded-md bg-orange-400/15 px-2 py-0.5 text-orange-300">
                                  {step.evictedKey}
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="mt-6 flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0a1220] px-4 text-center">
                    <div className="rounded-2xl bg-cyan-400/10 p-4">
                      <Cpu className="h-7 w-7 text-cyan-400" />
                    </div>
                    <h4 className="mt-4 font-medium text-slate-300">
                      No simulation trace yet
                    </h4>
                    <p className="mt-2 max-w-md text-xs leading-6 text-slate-500">
                      Configure the cache capacity, select FIFO, LRU, or LFU,
                      enter a comma-separated request sequence, and click Run
                      Simulation.
                    </p>
                  </div>
                )}
              </section>
            </>
          ) : activePage === "Policy Comparison" ? (
            <>
              {/* Policy Comparison Header */}
              <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                    Policy Comparison
                  </h2>
                  <p className="mt-2 text-sm text-slate-400">
                    {currentNav.subtitle}
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-4 py-2.5 text-xs font-medium text-amber-300">
                  <GitCompareArrows className="h-4 w-4 shrink-0" />
                  Temporary Frontend Preview (Local Mock Logic)
                </div>
              </section>

              {/* Comparison Input Controls */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">Comparison Workload</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Runs FIFO, LRU, and LFU using temporary frontend-only
                      simulation logic — not connected to backend APIs.
                    </p>
                  </div>

                  <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-400">
                    Temporary UI Preview
                  </span>
                </div>

                <form onSubmit={handleComparePolicies} className="mt-6 space-y-6">
                  <div className="grid gap-5 lg:grid-cols-3">
                    <div>
                      <label
                        htmlFor="comparison-capacity"
                        className="block text-sm font-medium text-slate-300"
                      >
                        Cache Capacity
                      </label>
                      <input
                        id="comparison-capacity"
                        type="number"
                        min={1}
                        step={1}
                        value={comparisonCapacityInput}
                        onChange={(e) =>
                          setComparisonCapacityInput(e.target.value)
                        }
                        className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Shared capacity applied across FIFO, LRU, and LFU.
                      </p>
                    </div>

                    <div className="lg:col-span-2">
                      <label
                        htmlFor="comparison-sequence"
                        className="block text-sm font-medium text-slate-300"
                      >
                        Request Sequence (comma-separated keys)
                      </label>
                      <input
                        id="comparison-sequence"
                        type="text"
                        value={comparisonSequenceInput}
                        onChange={(e) =>
                          setComparisonSequenceInput(e.target.value)
                        }
                        placeholder="e.g. A, B, C, A, D, B, E, A, C, D"
                        className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 text-sm text-slate-100 placeholder-slate-600 outline-none transition focus:border-cyan-400/60"
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Enter keys separated by commas to evaluate all three
                        replacement policies on the same trace.
                      </p>
                    </div>
                  </div>

                  {comparisonError && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {comparisonError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
                    >
                      <GitCompareArrows className="h-4 w-4" />
                      Compare Policies
                    </button>

                    <button
                      type="button"
                      onClick={handleClearComparison}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-[#111c2e] px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Clear
                    </button>
                  </div>
                </form>
              </section>

              {/* Side-by-Side Comparison Cards */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-semibold">
                      Side-by-Side Policy Results
                    </h3>
                    <p className="text-xs text-slate-500">
                      {comparisonResults
                        ? `Temporary frontend comparison results for capacity ${comparisonResults[0].capacity} across ${comparisonResults[0].totalRequests} requests.`
                        : "Enter a capacity and request sequence above, then click Compare Policies."}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  {policies.map((policy) => {
                    const result = comparisonResults?.find(
                      (item) => item.policy === policy.id
                    );

                    return (
                      <div
                        key={policy.id}
                        className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6 transition hover:border-slate-700"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div
                              className={`h-8 w-1.5 rounded-full ${policy.accentBar}`}
                            />
                            <div>
                              <h4 className="text-base font-bold">
                                {policy.label}
                              </h4>
                              <p className="text-xs text-slate-500">
                                {policy.description}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`rounded-lg bg-[#111c2e] px-2.5 py-1 text-xs font-semibold ${policy.accentText}`}
                          >
                            {result ? `${result.hitRate.toFixed(1)}%` : "--"}
                          </span>
                        </div>

                        <div className="mt-5 space-y-3 border-t border-slate-800 pt-4 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">
                              Total Requests
                            </span>
                            <span className="font-semibold text-blue-400">
                              {result ? result.totalRequests : "--"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Cache Hits</span>
                            <span className="font-semibold text-emerald-400">
                              {result ? result.hits : "--"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Cache Misses</span>
                            <span className="font-semibold text-rose-400">
                              {result ? result.misses : "--"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Hit Rate</span>
                            <span className="font-semibold text-cyan-400">
                              {result ? `${result.hitRate.toFixed(1)}%` : "--"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Evictions</span>
                            <span className="font-semibold text-orange-400">
                              {result ? result.evictions : "--"}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Comparison Charts (Recharts) */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">Visual Policy Comparison</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Hit rate, hits, misses, and evictions across FIFO, LRU,
                      and LFU (temporary frontend simulation)
                    </p>
                  </div>
                  {comparisonResults && (
                    <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-300">
                      {comparisonResults[0].totalRequests} requests simulated
                    </span>
                  )}
                </div>

                {comparisonResults ? (
                  <div className="mt-6 grid gap-6 lg:grid-cols-2">
                    <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                      <h4 className="text-sm font-medium text-slate-300">
                        Hit Rate (%) by Policy
                      </h4>
                      <div className="mt-4 h-72 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={comparisonChartData}
                            margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#1e293b"
                            />
                            <XAxis
                              dataKey="policy"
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
                              name="Hit Rate (%)"
                              fill="#22d3ee"
                              radius={[6, 6, 0, 0]}
                              maxBarSize={56}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                      <h4 className="text-sm font-medium text-slate-300">
                        Hits, Misses & Evictions Breakdown
                      </h4>
                      <div className="mt-4 h-72 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={comparisonChartData}
                            margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#1e293b"
                            />
                            <XAxis
                              dataKey="policy"
                              stroke="#94a3b8"
                              tick={{ fill: "#94a3b8", fontSize: 12 }}
                            />
                            <YAxis
                              allowDecimals={false}
                              stroke="#94a3b8"
                              tick={{ fill: "#94a3b8", fontSize: 12 }}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "#0e1728",
                                borderColor: "#1e293b",
                                borderRadius: "0.75rem",
                                color: "#f1f5f9",
                              }}
                            />
                            <Legend
                              wrapperStyle={{ fontSize: "12px", color: "#cbd5e1" }}
                            />
                            <Bar
                              dataKey="Hits"
                              fill="#34d399"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar
                              dataKey="Misses"
                              fill="#fb7185"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar
                              dataKey="Evictions"
                              fill="#fb923c"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-6 flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0a1220] px-4 text-center">
                    <div className="rounded-2xl bg-cyan-400/10 p-4">
                      <ChartNoAxesCombined className="h-7 w-7 text-cyan-400" />
                    </div>
                    <h4 className="mt-4 font-medium text-slate-300">
                      No comparison chart data yet
                    </h4>
                    <p className="mt-2 max-w-md text-xs leading-6 text-slate-500">
                      Enter a cache capacity and comma-separated request
                      sequence, then click Compare Policies to visualize
                      performance across FIFO, LRU, and LFU.
                    </p>
                  </div>
                )}
              </section>

              {/* Complexity Comparison Table */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div>
                  <h3 className="font-semibold">Complexity Comparison</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Theoretical access time and space complexity for standard
                    cache implementations (where n is cache capacity)
                  </p>
                </div>

                <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-4 py-3 font-medium">Policy</th>
                        <th className="px-4 py-3 font-medium">
                          Access Complexity
                        </th>
                        <th className="px-4 py-3 font-medium">
                          Space Complexity
                        </th>
                        <th className="px-4 py-3 font-medium">
                          Eviction Behavior
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                      {policies.map((policy) => (
                        <tr
                          key={policy.id}
                          className="transition hover:bg-[#111c2e]/60"
                        >
                          <td className="px-4 py-3 font-semibold text-slate-100">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`h-2.5 w-2.5 rounded-full ${policy.accentBar}`}
                              />
                              {policy.label}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-cyan-300">
                            {policy.accessComplexity}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-300">
                            {policy.spaceComplexity}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-400">
                            {policy.description}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : (
            <>
              {/* Benchmark Analytics Header */}
              <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                    Benchmark Analytics
                  </h2>
                  <p className="mt-2 text-sm text-slate-400">
                    {currentNav.subtitle}
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-4 py-2.5 text-xs font-medium text-amber-300">
                  <ChartNoAxesCombined className="h-4 w-4 shrink-0" />
                  Temporary Frontend Preview (Estimated Mock Metrics)
                </div>
              </section>

              {/* Benchmark Configuration Controls */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">Benchmark Configuration</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Generates a temporary client-side synthetic trace and
                      estimated performance metrics — not connected to backend
                      or hardware profiling yet.
                    </p>
                  </div>

                  <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-400">
                    Temporary UI Preview
                  </span>
                </div>

                <form onSubmit={handleRunBenchmark} className="mt-6 space-y-6">
                  <div className="grid gap-5 lg:grid-cols-3">
                    <div>
                      <label
                        htmlFor="benchmark-capacity"
                        className="block text-sm font-medium text-slate-300"
                      >
                        Cache Capacity
                      </label>
                      <input
                        id="benchmark-capacity"
                        type="number"
                        min={1}
                        max={500}
                        step={1}
                        value={benchmarkCapacityInput}
                        onChange={(e) =>
                          setBenchmarkCapacityInput(e.target.value)
                        }
                        className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Cache slots per policy (1–500).
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="benchmark-requests"
                        className="block text-sm font-medium text-slate-300"
                      >
                        Number of Requests
                      </label>
                      <input
                        id="benchmark-requests"
                        type="number"
                        min={10}
                        max={10000}
                        step={10}
                        value={benchmarkRequestsInput}
                        onChange={(e) =>
                          setBenchmarkRequestsInput(e.target.value)
                        }
                        className="mt-2 w-full rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-2.5 text-sm text-slate-100 outline-none transition focus:border-cyan-400/60"
                      />
                      <p className="mt-1.5 text-xs text-slate-500">
                        Synthetic trace length (10–10,000 requests).
                      </p>
                    </div>

                    <div>
                      <span className="block text-sm font-medium text-slate-300">
                        Workload Type
                      </span>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        {workloadOptions.map((option) => {
                          const isSelected = benchmarkWorkload === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => setBenchmarkWorkload(option.id)}
                              className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition ${
                                isSelected
                                  ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-300"
                                  : "border-slate-800 bg-[#0a1220] text-slate-300 hover:border-slate-700"
                              }`}
                            >
                              <p className="text-sm font-semibold">
                                {option.label}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500">
                        {
                          workloadOptions.find(
                            (item) => item.id === benchmarkWorkload
                          )?.description
                        }
                      </p>
                    </div>
                  </div>

                  {benchmarkError && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {benchmarkError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
                    >
                      <Play className="h-4 w-4" />
                      Run Benchmark
                    </button>
                  </div>
                </form>
              </section>

              {/* Benchmark Metric Cards */}
              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {
                    title: "Execution Time",
                    value:
                      benchmarkAvgTimeMs !== null
                        ? `${benchmarkAvgTimeMs.toFixed(2)} ms`
                        : "--",
                    description:
                      "Estimated avg across policies (frontend preview)",
                    icon: Clock3,
                    color: "text-blue-400",
                    bg: "bg-blue-400/10",
                  },
                  {
                    title: "Peak Memory Usage",
                    value:
                      benchmarkPeakMemoryKb !== null
                        ? `${benchmarkPeakMemoryKb.toFixed(1)} KB`
                        : "--",
                    description:
                      "Estimated peak metadata footprint (frontend preview)",
                    icon: Database,
                    color: "text-purple-400",
                    bg: "bg-purple-400/10",
                  },
                  {
                    title: "Throughput",
                    value:
                      benchmarkPeakThroughput !== null
                        ? `${benchmarkPeakThroughput.toLocaleString()} req/s`
                        : "--",
                    description:
                      "Estimated peak request rate (frontend preview)",
                    icon: Activity,
                    color: "text-emerald-400",
                    bg: "bg-emerald-400/10",
                  },
                  {
                    title: "Hit Rate",
                    value: benchmarkTopHitPolicy
                      ? `${benchmarkTopHitPolicy.hitRate.toFixed(1)}%`
                      : "--",
                    description: benchmarkTopHitPolicy
                      ? `Best simulated policy: ${benchmarkTopHitPolicy.policy}`
                      : "Run a benchmark to evaluate hit rates",
                    icon: Zap,
                    color: "text-cyan-400",
                    bg: "bg-cyan-400/10",
                  },
                ].map((card) => {
                  const CardIcon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="rounded-2xl border border-slate-800 bg-[#0e1728] p-5 transition hover:border-slate-700"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-sm text-slate-400">{card.title}</p>
                        <div className={`rounded-xl p-2.5 ${card.bg}`}>
                          <CardIcon className={`h-5 w-5 ${card.color}`} />
                        </div>
                      </div>
                      <h3 className="mt-5 text-3xl font-bold tracking-tight">
                        {card.value}
                      </h3>
                      <p className="mt-2 text-xs text-slate-500">
                        {card.description}
                      </p>
                    </div>
                  );
                })}
              </section>

              {/* Workload Information & Dataset Size */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">
                      Workload & Dataset Information
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Synthetic trace parameters used for this temporary
                      frontend benchmark preview
                    </p>
                  </div>
                  <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-300">
                    {benchmarkSummary
                      ? benchmarkSummary.workload
                      : benchmarkWorkload}
                  </span>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                    <p className="text-xs text-slate-500">Workload Pattern</p>
                    <p className="mt-1.5 text-sm font-semibold text-slate-100">
                      {benchmarkSummary
                        ? benchmarkSummary.workload
                        : benchmarkWorkload}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {benchmarkSummary
                        ? benchmarkSummary.workloadDescription
                        : workloadOptions.find(
                            (item) => item.id === benchmarkWorkload
                          )?.description}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                    <p className="text-xs text-slate-500">Dataset Size</p>
                    <p className="mt-1.5 text-sm font-semibold text-cyan-300">
                      {benchmarkSummary
                        ? `${benchmarkSummary.requestCount.toLocaleString()} requests`
                        : "--"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Total synthetic cache lookups
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                    <p className="text-xs text-slate-500">Unique Keyspace</p>
                    <p className="mt-1.5 text-sm font-semibold text-blue-300">
                      {benchmarkSummary
                        ? `${benchmarkSummary.keyspaceSize} distinct keys`
                        : "--"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Generated key universe size
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                    <p className="text-xs text-slate-500">Cache Capacity</p>
                    <p className="mt-1.5 text-sm font-semibold text-emerald-300">
                      {benchmarkSummary
                        ? `${benchmarkSummary.capacity} slots`
                        : "--"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Applied identically to FIFO, LRU, and LFU
                    </p>
                  </div>
                </div>
              </section>

              {/* Recharts Visualizations */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">
                      Policy Benchmark Visualizations
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Hit rate and estimated throughput comparison across FIFO,
                      LRU, and LFU (temporary frontend preview)
                    </p>
                  </div>
                  {benchmarkSummary && (
                    <span className="rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-300">
                      {benchmarkSummary.workload} •{" "}
                      {benchmarkSummary.requestCount.toLocaleString()} requests
                    </span>
                  )}
                </div>

                {benchmarkSummary ? (
                  <div className="mt-6 grid gap-6 lg:grid-cols-2">
                    <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                      <h4 className="text-sm font-medium text-slate-300">
                        Hit Rate (%) by Policy
                      </h4>
                      <div className="mt-4 h-72 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={benchmarkChartData}
                            margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#1e293b"
                            />
                            <XAxis
                              dataKey="policy"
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
                              name="Hit Rate (%)"
                              fill="#22d3ee"
                              radius={[6, 6, 0, 0]}
                              maxBarSize={56}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#0a1220] p-4">
                      <h4 className="text-sm font-medium text-slate-300">
                        Estimated Throughput (req/s) by Policy
                      </h4>
                      <div className="mt-4 h-72 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={benchmarkChartData}
                            margin={{ top: 10, right: 16, left: 10, bottom: 0 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#1e293b"
                            />
                            <XAxis
                              dataKey="policy"
                              stroke="#94a3b8"
                              tick={{ fill: "#94a3b8", fontSize: 12 }}
                            />
                            <YAxis
                              stroke="#94a3b8"
                              tick={{ fill: "#94a3b8", fontSize: 12 }}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "#0e1728",
                                borderColor: "#1e293b",
                                borderRadius: "0.75rem",
                                color: "#f1f5f9",
                              }}
                              formatter={(value) => [
                                `${Number(value).toLocaleString()} req/s`,
                                "Est. Throughput",
                              ]}
                            />
                            <Bar
                              dataKey="throughput"
                              name="Est. Throughput (req/s)"
                              fill="#34d399"
                              radius={[6, 6, 0, 0]}
                              maxBarSize={56}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-6 flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0a1220] px-4 text-center">
                    <div className="rounded-2xl bg-cyan-400/10 p-4">
                      <ChartNoAxesCombined className="h-7 w-7 text-cyan-400" />
                    </div>
                    <h4 className="mt-4 font-medium text-slate-300">
                      No benchmark charts yet
                    </h4>
                    <p className="mt-2 max-w-md text-xs leading-6 text-slate-500">
                      Select a cache capacity, request count, and workload type,
                      then click Run Benchmark to view temporary frontend
                      analytics charts.
                    </p>
                  </div>
                )}
              </section>

              {/* Benchmark Results Table */}
              <section className="rounded-2xl border border-slate-800 bg-[#0e1728] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">Benchmark Results Table</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Temporary frontend calculations and estimated resource
                      metrics (not actual backend measurements)
                    </p>
                  </div>
                </div>

                {benchmarkSummary ? (
                  <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="bg-[#111c2e] text-xs uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">Policy</th>
                          <th className="px-4 py-3 font-medium">Hit Rate</th>
                          <th className="px-4 py-3 font-medium">Hits</th>
                          <th className="px-4 py-3 font-medium">Misses</th>
                          <th className="px-4 py-3 font-medium">Evictions</th>
                          <th className="px-4 py-3 font-medium">
                            Exec Time (Est.)
                          </th>
                          <th className="px-4 py-3 font-medium">
                            Peak Memory (Est.)
                          </th>
                          <th className="px-4 py-3 font-medium">
                            Throughput (Est.)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 bg-[#0a1220]">
                        {benchmarkSummary.results.map((row) => {
                          const policyMeta = policies.find(
                            (p) => p.id === row.policy
                          );
                          return (
                            <tr
                              key={row.policy}
                              className="transition hover:bg-[#111c2e]/60"
                            >
                              <td className="px-4 py-3 font-semibold text-slate-100">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className={`h-2.5 w-2.5 rounded-full ${
                                      policyMeta?.accentBar ?? "bg-cyan-400"
                                    }`}
                                  />
                                  {row.policy}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono text-xs font-semibold text-cyan-300">
                                {row.hitRate.toFixed(1)}%
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-emerald-400">
                                {row.hits.toLocaleString()}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-rose-400">
                                {row.misses.toLocaleString()}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-orange-400">
                                {row.evictions.toLocaleString()}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-300">
                                {row.estimatedTimeMs.toFixed(2)} ms
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-300">
                                {row.estimatedMemoryKb.toFixed(1)} KB
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-emerald-300">
                                {row.estimatedThroughputOps.toLocaleString()}{" "}
                                req/s
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="mt-6 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0a1220] px-4 text-center">
                    <Database className="h-7 w-7 text-slate-600" />
                    <p className="mt-3 text-sm text-slate-400">
                      No benchmark results yet
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Click Run Benchmark above to populate the policy metrics
                      table.
                    </p>
                  </div>
                )}
              </section>
            </>
          )}

          {/* Footer */}
          <footer className="flex flex-col justify-between gap-2 border-t border-slate-800 pt-5 text-xs text-slate-500 sm:flex-row">
            <p>© 2026 CacheX. Cache smarter. Benchmark better.</p>
            <p>Cache Intelligence Platform</p>
          </footer>

        </div>
      </main>
    </div>
  );
}

export default App;
