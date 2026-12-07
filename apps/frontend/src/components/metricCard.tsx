import type { ReactNode } from 'react';

interface MetricCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: ReactNode;
  accentClass?: string;
}

export const MetricCard = ({
  label,
  value,
  sublabel,
  icon,
  accentClass = 'bg-teal-50 text-teal-700',
}: MetricCardProps) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300">
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
          {value}
        </p>
        {sublabel && <p className="mt-1 text-xs text-slate-500">{sublabel}</p>}
      </div>
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accentClass}`}
      >
        {icon}
      </div>
    </div>
  </div>
);
