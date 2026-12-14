import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";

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
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
        <p>{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-500/25"
        >
          <RefreshCw className="h-3 w-3" />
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
  title = "Running simulation...",
  description,
}: LoadingPanelProps) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center rounded-xl border border-slate-800/80 bg-[#0f1420] px-4 py-6 text-center">
      <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
      <p className="mt-3 text-sm font-medium text-slate-200">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-xs text-slate-400">{description}</p>
      )}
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
  minHeightClass = "min-h-40",
  action,
}: EmptyStateCardProps) {
  return (
    <div
      className={`flex ${minHeightClass} flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0c101a] px-4 py-6 text-center`}
    >
      <Icon className="h-5 w-5 text-slate-500" />
      <p className="mt-3 text-sm font-medium text-slate-300">{title}</p>
      <p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
