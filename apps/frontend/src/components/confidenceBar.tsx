import { formatConfidencePercent } from '../services/formatters';

interface ConfidenceBarProps {
  score: number | null;
  compact?: boolean;
}

export const ConfidenceBar = ({ score, compact = false }: ConfidenceBarProps) => {
  if (score === null) {
    return <span className="text-xs text-slate-400">N/A</span>;
  }

  const pct = Math.max(0, Math.min(100, Math.round(score * 100)));
  let barColor = 'bg-rose-500';
  if (score >= 0.8) barColor = 'bg-emerald-500';
  else if (score >= 0.5) barColor = 'bg-amber-500';

  return (
    <div className={`flex items-center gap-2 ${compact ? 'min-w-[84px]' : 'w-full'}`}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Confidence score ${pct}%`}
        />
      </div>
      <span className="w-9 text-right text-xs font-semibold tabular-nums text-slate-700">
        {formatConfidencePercent(score)}
      </span>
    </div>
  );
};
