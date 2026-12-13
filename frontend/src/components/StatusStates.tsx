import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ServerOff,
  WifiOff,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { HealthResponse } from "../types/cachex";

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorBanner({
  message,
  onRetry,
  retryLabel = "Retry",
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
        <p className="leading-5">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/25"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {retryLabel}
        </button>
      )}
    </div>
  );
}

interface LoadingPanelProps {
  title?: string;
  description?: string;
}

export function LoadingPanel({
  title = "Executing via CacheX Java Engine...",
  description = "Running algorithm simulation through the FastAPI backend.",
}: LoadingPanelProps) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#0a1220] px-4 py-8 text-center">
      <div className="rounded-2xl bg-cyan-400/10 p-4">
        <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
      </div>
      <h4 className="mt-4 text-sm font-semibold text-slate-200">{title}</h4>
      <p className="mt-1.5 max-w-md text-xs leading-5 text-slate-400">
        {description}
      </p>
    </div>
  );
}

interface EmptyStateCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  minHeightClass?: string;
  action?: React.ReactNode;
}

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  minHeightClass = "min-h-48",
  action,
}: EmptyStateCardProps) {
  return (
    <div
      className={`flex ${minHeightClass} flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0a1220] px-4 py-8 text-center`}
    >
      <div className="rounded-2xl bg-cyan-400/10 p-4">
        <Icon className="h-7 w-7 text-cyan-400" />
      </div>
      <h4 className="mt-4 font-medium text-slate-300">{title}</h4>
      <p className="mt-2 max-w-md text-xs leading-6 text-slate-500">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface BackendStatusBadgeProps {
  health: HealthResponse | null;
  checking: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function BackendStatusBadge({
  health,
  checking,
  error,
  onRefresh,
}: BackendStatusBadgeProps) {
  if (checking && !health && !error) {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-1.5 text-xs text-slate-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
        <span className="hidden sm:inline">Checking engine...</span>
      </div>
    );
  }

  if (error || !health) {
    return (
      <button
        type="button"
        onClick={onRefresh}
        title={error ?? "Backend unreachable. Click to retry."}
        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
      >
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">Backend Offline</span>
        <span className="sm:hidden">Offline</span>
        <RefreshCw className={`h-3 w-3 ${checking ? "animate-spin" : ""}`} />
      </button>
    );
  }

  if (!health.ok) {
    const reason = !health.jarPresent
      ? "cachex.jar missing"
      : !health.javaFound
      ? "Java missing"
      : "Java < 17";
    return (
      <button
        type="button"
        onClick={onRefresh}
        title={`Backend degraded: ${reason}. Click to re-check.`}
        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-400/20"
      >
        <ServerOff className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">Engine Issue ({reason})</span>
        <span className="sm:hidden">Degraded</span>
        <RefreshCw className={`h-3 w-3 ${checking ? "animate-spin" : ""}`} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onRefresh}
      title={`FastAPI + Java ${health.javaVersion ?? "17+"} engine ready. Click to refresh.`}
      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
    >
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      <span className="hidden sm:inline">
        Engine Ready {health.javaVersion ? `(Java ${health.javaVersion})` : ""}
      </span>
      <span className="sm:hidden">Online</span>
    </button>
  );
}
