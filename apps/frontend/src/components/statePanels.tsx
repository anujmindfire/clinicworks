import type { ReactNode } from 'react';
import { AlertCircle, FileSearch, Loader2, RefreshCw } from 'lucide-react';

export const LoadingPanel = ({ message = 'Loading clinical data...' }: { message?: string }) => (
  <div
    role="status"
    className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs"
  >
    <Loader2 className="h-8 w-8 animate-spin text-teal-600" aria-hidden="true" />
    <p className="mt-3 text-sm font-medium text-slate-600">{message}</p>
  </div>
);

interface ErrorPanelProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export const ErrorPanel = ({
  title = 'Unable to load data',
  message,
  onRetry,
}: ErrorPanelProps) => (
  <div
    role="alert"
    className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 px-6 py-12 text-center"
  >
    <AlertCircle className="h-9 w-9 text-rose-600" aria-hidden="true" />
    <h3 className="mt-3 text-base font-semibold text-rose-900">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-rose-700">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-700"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Try Again
      </button>
    )}
  </div>
);

interface EmptyPanelProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export const EmptyPanel = ({ title, description, action }: EmptyPanelProps) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
      <FileSearch className="h-6 w-6" aria-hidden="true" />
    </div>
    <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
