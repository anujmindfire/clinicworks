import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RefreshCw, Search, UploadCloud } from 'lucide-react';
import { useDocuments } from '../hooks/useDocuments';
import { retryDocumentProcessing } from '../services/documentApi';
import { extractApiErrorMessage } from '../services/apiClient';
import {
  formatBloodPressure,
  formatDateTime,
  formatFileSize,
  formatHbA1cWithClassification,
  formatPrimaryMeasureDate,
  formatShortDocumentId,
} from '../services/formatters';
import type { DocumentType, StatusFilterValue } from '../types';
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

const documentTypeBadgeClass = (docType: DocumentType | null): string => {
  if (docType === 'BP') return 'bg-sky-50 text-sky-700 ring-sky-600/20';
  if (docType === 'A1C') return 'bg-teal-50 text-teal-700 ring-teal-600/20';
  if (docType === 'BOTH') return 'bg-indigo-50 text-indigo-700 ring-indigo-600/20';
  return 'bg-slate-100 text-slate-600 ring-slate-500/20';
};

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
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Processed Documents</h2>
          <p className="mt-1 text-sm text-slate-500">
            Browse uploaded PDFs, review extracted Blood Pressure and HbA1c measures, and reprocess
            documents with Retry.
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
                  <th className="px-5 py-3.5 font-semibold">Document ID</th>
                  <th className="px-3 py-3.5 font-semibold">Type</th>
                  <th className="px-4 py-3.5 font-semibold">Measure</th>
                  <th className="px-3 py-3.5 font-semibold">Measure Date</th>
                  <th className="px-3 py-3.5 font-semibold">Date Processed</th>
                  <th className="px-3 py-3.5 font-semibold">Processed By</th>
                  <th className="px-3 py-3.5 font-semibold">Status</th>
                  <th className="px-3 py-3.5 font-semibold">Confidence</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((doc) => {
                  const canRetry =
                    doc.processingStatus !== 'PENDING' && doc.processingStatus !== 'PROCESSING';
                  const hasBp =
                    doc.extractedResult?.systolic !== null &&
                    doc.extractedResult?.systolic !== undefined;
                  const hasA1c =
                    doc.extractedResult?.hba1cValue !== null &&
                    doc.extractedResult?.hba1cValue !== undefined;

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <Link
                          to={`/documents/${doc.id}`}
                          title={doc.id}
                          className="font-mono text-xs font-semibold text-teal-700 hover:underline"
                        >
                          {formatShortDocumentId(doc.id)}
                        </Link>
                        <p className="max-w-[200px] truncate text-xs font-medium text-slate-800">
                          {doc.originalFilename}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatFileSize(doc.fileSize)} &middot; {doc.attemptCount} attempt
                          {doc.attemptCount === 1 ? '' : 's'}
                        </p>
                      </td>
                      <td className="px-3 py-4">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${documentTypeBadgeClass(doc.documentType)}`}
                        >
                          {doc.documentType ?? '—'}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="space-y-1">
                          {hasBp && (
                            <p className="text-xs font-medium tabular-nums text-slate-800">
                              BP: {formatBloodPressure(doc.extractedResult)}
                            </p>
                          )}
                          {hasA1c && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-medium tabular-nums text-slate-800">
                                {formatHbA1cWithClassification(doc.extractedResult)}
                              </span>
                              <ClassificationBadge
                                classification={doc.extractedResult?.hba1cClassification ?? null}
                              />
                            </div>
                          )}
                          {!hasBp && !hasA1c && (
                            <span className="text-xs text-slate-400">
                              {formatBloodPressure(doc.extractedResult)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-4 text-xs text-slate-600">
                        {formatPrimaryMeasureDate(doc.documentType, doc.extractedResult)}
                      </td>
                      <td className="px-3 py-4 text-xs text-slate-500">
                        {formatDateTime(doc.dateProcessed ?? doc.updatedAt)}
                      </td>
                      <td className="px-3 py-4 text-xs font-medium text-slate-700">
                        {doc.processedBy || 'User'}
                      </td>
                      <td className="px-3 py-4">
                        <StatusBadge status={doc.processingStatus} />
                      </td>
                      <td className="px-3 py-4">
                        <ConfidenceBar score={doc.confidenceScore} compact />
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canRetry && (
                            <button
                              type="button"
                              disabled={retryingId === doc.id}
                              onClick={() => void handleRetry(doc.id)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                                doc.processingStatus === 'FAILED'
                                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                                  : 'border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                              }`}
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
                  );
                })}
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
