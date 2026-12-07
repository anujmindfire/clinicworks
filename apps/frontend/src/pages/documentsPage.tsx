import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RefreshCw, Search, UploadCloud } from 'lucide-react';
import { useDocuments } from '../hooks/useDocuments';
import { retryDocumentProcessing } from '../services/documentApi';
import { extractApiErrorMessage } from '../services/apiClient';
import { formatBloodPressure, formatDateTime, formatFileSize } from '../services/formatters';
import type { StatusFilterValue } from '../types';
import { StatusBadge } from '../components/statusBadge';
import { ClassificationBadge } from '../components/classificationBadge';
import { ConfidenceBar } from '../components/confidenceBar';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '../components/statePanels';

const statusTabs: Array<{ value: StatusFilterValue; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'SUCCESS', label: 'Success' },
  { value: 'NEEDS_REVIEW', label: 'Needs Review' },
  { value: 'FAILED', label: 'Failed' },
];

export const DocumentsPage = () => {
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  const { data, loading, error, refresh } = useDocuments(statusFilter, appliedSearch, page, 15);

  const handleStatusChange = (next: StatusFilterValue) => {
    setStatusFilter(next);
    setPage(1);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(1);
  };

  const handleRetry = async (documentId: string) => {
    setRetryingId(documentId);
    setRetryError(null);
    try {
      await retryDocumentProcessing(documentId);
      await refresh();
    } catch (err) {
      setRetryError(extractApiErrorMessage(err, 'Failed to retry document processing.'));
    } finally {
      setRetryingId(null);
    }
  };

  const hasActiveFilters = statusFilter !== 'ALL' || appliedSearch !== '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Clinical Documents</h2>
          <p className="mt-1 text-sm text-slate-500">
            Browse uploaded PDFs, review extracted clinical metrics, and retry failed documents.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
        >
          <UploadCloud className="h-4 w-4" aria-hidden="true" />
          Upload PDF
        </Link>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by status">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.value}
              onClick={() => handleStatusChange(tab.value)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab.value
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search filename..."
              aria-label="Search documents by filename"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Search
          </button>
        </form>
      </div>

      {retryError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {retryError}
        </div>
      )}

      {loading && <LoadingPanel message="Loading documents..." />}
      {!loading && error && <ErrorPanel message={error} onRetry={() => void refresh()} />}

      {!loading && !error && data && data.items.length === 0 && (
        <EmptyPanel
          title="No matching documents found"
          description={
            hasActiveFilters
              ? 'Try clearing your status filter or filename search query.'
              : 'Get started by uploading your first synthetic clinical PDF document.'
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setSearchInput('');
                  setAppliedSearch('');
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            ) : (
              <Link
                to="/upload"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                <UploadCloud className="h-4 w-4" />
                Upload Clinical PDF
              </Link>
            )
          }
        />
      )}

      {!loading && !error && data && data.items.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-3.5 font-semibold">Document</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-4 py-3.5 font-semibold">Blood Pressure</th>
                  <th className="px-4 py-3.5 font-semibold">HbA1c</th>
                  <th className="px-4 py-3.5 font-semibold">Confidence</th>
                  <th className="px-4 py-3.5 font-semibold">Attempts</th>
                  <th className="px-4 py-3.5 font-semibold">Uploaded</th>
                  <th className="px-6 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <Link
                        to={`/documents/${doc.id}`}
                        className="font-semibold text-slate-900 hover:text-teal-700"
                      >
                        {doc.originalFilename}
                      </Link>
                      <p className="text-xs text-slate-400">{formatFileSize(doc.fileSize)}</p>
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={doc.processingStatus} />
                    </td>
                    <td className="px-4 py-4 tabular-nums text-slate-700">
                      {formatBloodPressure(doc.extractedResult)}
                    </td>
                    <td className="px-4 py-4">
                      {doc.extractedResult?.hba1cValue !== null &&
                      doc.extractedResult?.hba1cValue !== undefined ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium tabular-nums text-slate-800">
                            {doc.extractedResult.hba1cValue}%
                          </span>
                          <ClassificationBadge
                            classification={doc.extractedResult.hba1cClassification}
                          />
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <ConfidenceBar score={doc.confidenceScore} compact />
                    </td>
                    <td className="px-4 py-4 text-xs font-medium tabular-nums text-slate-600">
                      {doc.attemptCount}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-500">
                      {formatDateTime(doc.createdAt)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {doc.processingStatus === 'FAILED' && (
                          <button
                            type="button"
                            disabled={retryingId === doc.id}
                            onClick={() => void handleRetry(doc.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${retryingId === doc.id ? 'animate-spin' : ''}`}
                            />
                            Retry
                          </button>
                        )}
                        <Link
                          to={`/documents/${doc.id}`}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          View
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-6 py-3.5 text-xs text-slate-500 sm:flex-row">
            <span>
              Page <strong className="text-slate-800">{data.pagination.page}</strong> of{' '}
              <strong className="text-slate-800">{data.pagination.totalPages}</strong> (
              {data.pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <button
                type="button"
                disabled={data.pagination.page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
