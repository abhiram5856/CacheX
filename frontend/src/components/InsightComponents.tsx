interface VerdictStripProps {
  tone?: "neutral" | "accent" | "success" | "warn";
  title: string;
  detail?: string;
  action?: React.ReactNode;
}

const TONE_BORDER: Record<NonNullable<VerdictStripProps["tone"]>, string> = {
  neutral: "border-slate-800 bg-[#0f1420]",
  accent: "border-cyan-500/30 bg-[#0f1624]",
  success: "border-emerald-500/30 bg-[#0e1722]",
  warn: "border-amber-500/30 bg-[#15151e]",
};

const TONE_DOT: Record<NonNullable<VerdictStripProps["tone"]>, string> = {
  neutral: "bg-slate-400",
  accent: "bg-cyan-400",
  success: "bg-emerald-400",
  warn: "bg-amber-400",
};

/**
 * Compact 1-line summary bar without decorative gradients or stacked badges.
 */
export function VerdictStrip({
  tone = "neutral",
  title,
  detail,
  action,
}: VerdictStripProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${TONE_BORDER[tone]}`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT[tone]}`} />
        <span className="font-medium text-slate-100">{title}</span>
        {detail && <span className="text-slate-400">{detail}</span>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

interface RatioSplitBarProps {
  hitRatio: number;
  hits?: number;
  misses?: number;
  heightClass?: string;
  showLabels?: boolean;
}

/**
 * Clean solid proportion bar distinguishing cache hits from misses.
 */
export function RatioSplitBar({
  hitRatio,
  hits,
  misses,
  heightClass = "h-2",
  showLabels = true,
}: RatioSplitBarProps) {
  const pct = Math.max(0, Math.min(100, hitRatio * 100));
  const missPct = Math.max(0, 100 - pct);

  return (
    <div className="space-y-1.5">
      <div
        className={`flex w-full overflow-hidden rounded-full bg-slate-800 ${heightClass}`}
        role="img"
        aria-label={`Hit ratio ${pct.toFixed(1)}%, miss ratio ${missPct.toFixed(1)}%`}
      >
        {pct > 0 && (
          <div
            style={{ width: `${pct}%` }}
            className="h-full bg-emerald-400 transition-all duration-300"
          />
        )}
        {missPct > 0 && (
          <div
            style={{ width: `${missPct}%` }}
            className="h-full bg-rose-500/60 transition-all duration-300"
          />
        )}
      </div>

      {showLabels && (
        <div className="flex items-center justify-between text-[11px] tabular-nums">
          <span className="text-emerald-400">
            Hits {pct.toFixed(1)}%
            {hits !== undefined ? ` (${hits.toLocaleString()})` : ""}
          </span>
          <span className="text-slate-400">
            Misses {missPct.toFixed(1)}%
            {misses !== undefined ? ` (${misses.toLocaleString()})` : ""}
          </span>
        </div>
      )}
    </div>
  );
}
