import { AlertTriangle, CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import type { ProcessingStatus } from '../types';

interface StatusBadgeProps {
  status: ProcessingStatus;
}

const statusConfig: Record<
  ProcessingStatus,
  { label: string; className: string; Icon: typeof CheckCircle2; spin?: boolean }
> = {
  SUCCESS: {
    label: 'Success',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    Icon: CheckCircle2,
  },
  NEEDS_REVIEW: {
    label: 'Needs Review',
    className: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    Icon: AlertTriangle,
  },
  FAILED: {
    label: 'Failed',
    className: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    Icon: XCircle,
  },
  PROCESSING: {
    label: 'Processing',
    className: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    Icon: Loader2,
    spin: true,
  },
  PENDING: {
    label: 'Pending',
    className: 'bg-slate-100 text-slate-700 ring-slate-500/20',
    Icon: Clock,
  },
};

export const StatusBadge = ({ status }: StatusBadgeProps) => {
  const config = statusConfig[status] ?? statusConfig.PENDING;
  const { Icon } = config;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${config.className}`}
    >
      <Icon className={`h-3.5 w-3.5 ${config.spin ? 'animate-spin' : ''}`} aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
};
