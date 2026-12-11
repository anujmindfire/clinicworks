import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Gauge,
  RefreshCw,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { hba1cClassificationDisclaimer } from '@clinicworks/shared';
import { useDashboardSummary } from '../hooks/useDashboardSummary';
import { retryDocumentProcessing } from '../services/documentApi';
import { extractApiErrorMessage } from '../services/apiClient';
import {
  formatBloodPressure,
  formatConfidencePercent,
  formatDateTime,
} from '../services/formatters';
import { MetricCard } from '../components/metricCard';
import { StatusBadge } from '../components/statusBadge';
import { ClassificationBadge } from '../components/classificationBadge';
import { ConfidenceBar } from '../components/confidenceBar';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '../components/statePanels';

export const DashboardPage = () => {
  const { data, loading, error, refresh } = useDashboardSummary();
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryNotice, setRetryNotice] = useState<string | null>(null);

  const handleQuickRetry = async (documentId: string) => {
    setRetryingId(documentId);
    setRetryNotice(null);
    try {
      await retryDocumentProcessing(documentId);
      await refresh();
    } catch (err) {
      setRetryNotice(extractApiErrorMessage(err, 'Retry failed.'));
    } finally {
      setRetryingId(null);
    }
  };

  const percent = (part: number, total: number) => (total === 0 ? 0 : (part / total) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Clinical Dashboard</h2>
          <p className="mt-1 text-sm text-slate-500">
            Monitor Blood Pressure and HbA1c extraction throughput, confidence scores, and retries.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
          <Link
            to="/upload"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            Upload Clinical PDF
          </Link>
        </div>
      </div>

      {retryNotice && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {retryNotice}
        </div>
      )}

      {loading && <LoadingPanel message="Loading dashboard metrics..." />}
      {!loading && error && <ErrorPanel message={error} onRetry={() => void refresh()} />}

      {!loading && !error && data && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              label="Total Documents"
              value={data.totalDocuments}
              sublabel={`${data.totalProcessingAttempts} total attempt(s)`}
              icon={<FileText className="h-5 w-5" />}
              accentClass="bg-slate-100 text-slate-700"
            />
            <MetricCard
              label="Success"
              value={data.statusCounts.success}
              sublabel="Ready & validated"
              icon={<CheckCircle2 className="h-5 w-5" />}
              accentClass="bg-emerald-50 text-emerald-700"
            />
            <MetricCard
              label="Needs Review"
              value={data.statusCounts.needsReview}
              sublabel="Requires verification"
              icon={<AlertTriangle className="h-5 w-5" />}
              accentClass="bg-amber-50 text-amber-700"
            />
            <MetricCard
              label="Failed"
              value={data.statusCounts.failed}
              sublabel="Eligible for retry"
              icon={<XCircle className="h-5 w-5" />}
              accentClass="bg-rose-50 text-rose-700"
            />
            <MetricCard
              label="Avg Confidence"
              value={formatConfidencePercent(data.averageConfidence)}
              sublabel={data.processorInfo.isMock ? 'Heuristic / mock' : 'Model scored'}
              icon={<Gauge className="h-5 w-5" />}
              accentClass="bg-teal-50 text-teal-700"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h3 className="text-base font-semibold text-slate-900">
                Processing Outcome Breakdown
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Current document pipeline distribution across all uploaded PDFs.
              </p>

              {data.totalDocuments === 0 ? (
                <p className="mt-6 text-sm text-slate-400">No documents processed yet.</p>
              ) : (
                <div className="mt-5 space-y-4">
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="bg-emerald-500"
                      style={{
                        width: `${percent(data.statusCounts.success, data.totalDocuments)}%`,
                      }}
                    />
                    <div
                      className="bg-amber-400"
                      style={{
                        width: `${percent(data.statusCounts.needsReview, data.totalDocuments)}%`,
                      }}
                    />
                    <div
                      className="bg-rose-500"
                      style={{
                        width: `${percent(data.statusCounts.failed, data.totalDocuments)}%`,
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl bg-emerald-50/70 p-3">
                      <span className="text-emerald-700">Success</span>
                      <p className="mt-1 text-lg font-bold text-emerald-900">
                        {Math.round(percent(data.statusCounts.success, data.totalDocuments))}%
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-50/70 p-3">
                      <span className="text-amber-800">Needs Review</span>
                      <p className="mt-1 text-lg font-bold text-amber-900">
                        {Math.round(percent(data.statusCounts.needsReview, data.totalDocuments))}%
                      </p>
                    </div>
                    <div className="rounded-xl bg-rose-50/70 p-3">
                      <span className="text-rose-700">Failed</span>
                      <p className="mt-1 text-lg font-bold text-rose-900">
                        {Math.round(percent(data.statusCounts.failed, data.totalDocuments))}%
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h3 className="text-base font-semibold text-slate-900">
                HbA1c Classification Summary
              </h3>
              <p className="mt-1 text-xs text-slate-500">{hba1cClassificationDisclaimer}</p>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-3.5">
                  <span className="text-xs font-medium text-rose-700">Diabetes (&gt;5.9)</span>
                  <p className="mt-1.5 text-2xl font-bold text-rose-900">
                    {data.hba1cClassificationCounts.diabetes}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5">
                  <span className="text-xs font-medium text-amber-800">Prediabetes (&gt;5.7)</span>
                  <p className="mt-1.5 text-2xl font-bold text-amber-900">
                    {data.hba1cClassificationCounts.prediabetes}
                  </p>
                </div>
                <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3.5">
                  <span className="text-xs font-medium text-teal-700">Normal (&le;5.7)</span>
                  <p className="mt-1.5 text-2xl font-bold text-teal-900">
                    {data.hba1cClassificationCounts.normal}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <span className="text-xs font-medium text-slate-600">Unclassified</span>
                  <p className="mt-1.5 text-2xl font-bold text-slate-900">
                    {data.hba1cClassificationCounts.unclassified}
                  </p>
                </div>
              </div>
            </section>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Recent Documents</h3>
                <p className="text-xs text-slate-500">Latest 5 uploaded clinical PDFs</p>
              </div>
              <Link
                to="/documents"
                className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:text-teal-800"
              >
                View all
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {data.recentDocuments.length === 0 ? (
              <div className="p-6">
                <EmptyPanel
                  title="No clinical documents uploaded yet"
                  description="Upload a synthetic clinical PDF to extract Blood Pressure and HbA1c values and see processing results here."
                  action={
                    <Link
                      to="/upload"
                      className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                    >
                      <UploadCloud className="h-4 w-4" />
                      Upload First PDF
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-semibold">Document</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Blood Pressure</th>
                      <th className="px-4 py-3 font-semibold">HbA1c</th>
                      <th className="px-4 py-3 font-semibold">Confidence</th>
                      <th className="px-4 py-3 font-semibold">Processed</th>
                      <th className="px-6 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentDocuments.map((doc) => {
                      const canRetry =
                        doc.processingStatus !== 'PENDING' &&
                        doc.processingStatus !== 'PROCESSING';
                      return (
                        <tr key={doc.id} className="hover:bg-slate-50/70">
                          <td className="px-6 py-4">
                            <Link
                              to={`/documents/${doc.id}`}
                              className="font-medium text-slate-900 hover:text-teal-700"
                            >
                              {doc.originalFilename}
                            </Link>
                            <p className="text-xs text-slate-400">
                              {doc.attemptCount} attempt(s) &middot; {doc.processedBy || 'User'}
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                              {doc.documentType ?? '—'}
                            </span>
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
                              <div className="flex items-center gap-2">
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
                          <td className="px-4 py-4 text-xs text-slate-500">
                            {formatDateTime(doc.dateProcessed ?? doc.createdAt)}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              {canRetry && (
                                <button
                                  type="button"
                                  disabled={retryingId === doc.id}
                                  onClick={() => void handleQuickRetry(doc.id)}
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
                                Details
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
