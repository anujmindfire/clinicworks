import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Calendar,
  Cpu,
  Droplets,
  FileText,
  History,
  RefreshCw,
  User,
} from 'lucide-react';
import { hba1cClassificationDisclaimer } from '@clinicworks/shared';
import { useDocumentDetail } from '../hooks/useDocumentDetail';
import {
  formatDateOnly,
  formatDateTime,
  formatDurationMs,
  formatFileSize,
  isBloodPressureExcludedForAge,
} from '../services/formatters';
import { StatusBadge } from '../components/statusBadge';
import { ClassificationBadge } from '../components/classificationBadge';
import { ConfidenceBar } from '../components/confidenceBar';
import { ErrorPanel, LoadingPanel } from '../components/statePanels';

export const DocumentDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const { document, loading, retrying, error, retryError, refresh, retry } = useDocumentDetail(id);

  if (loading) {
    return <LoadingPanel message="Loading clinical document details..." />;
  }

  if (error || !document) {
    return (
      <div className="space-y-4">
        <Link
          to="/documents"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Documents
        </Link>
        <ErrorPanel
          title="Document unavailable"
          message={error ?? 'The requested document could not be found.'}
          onRetry={() => void refresh()}
        />
      </div>
    );
  }

  const er = document.extractedResult;
  const isMinorExcluded = isBloodPressureExcludedForAge(er);
  const canRetry =
    document.processingStatus !== 'PENDING' && document.processingStatus !== 'PROCESSING';

  return (
    <div className="space-y-6">
      <Link
        to="/documents"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-teal-700"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Documents
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="truncate text-xl font-bold text-slate-900">
                  {document.originalFilename}
                </h2>
                {document.documentType && (
                  <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                    {document.documentType}
                  </span>
                )}
                <StatusBadge status={document.processingStatus} />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                <span>ID: {document.id}</span>
                <span>Document Type: {document.documentType ?? 'Pending'}</span>
                <span>Processed By: {document.processedBy || 'User'}</span>
                <span>Size: {formatFileSize(document.fileSize)}</span>
                <span>Date Processed: {formatDateTime(document.dateProcessed)}</span>
                <span>Uploaded: {formatDateTime(document.createdAt)}</span>
              </div>
            </div>
          </div>

          {canRetry && (
            <button
              type="button"
              disabled={retrying}
              onClick={() => void retry()}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-xs transition disabled:opacity-60 ${
                document.processingStatus === 'FAILED'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
              {retrying ? 'Retrying...' : 'Retry Processing'}
            </button>
          )}
        </div>

        {document.errorMessage && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <div>
              <p className="font-semibold">Latest Processing Error</p>
              <p className="mt-0.5">{document.errorMessage}</p>
            </div>
          </div>
        )}

        {retryError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {retryError}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Blood Pressure</h3>
              <p className="text-xs text-slate-500">
                Adult patients (&ge;18) &middot; Most recent or lowest systolic+diastolic sum
              </p>
            </div>
          </div>

          <div className="mt-5">
            {isMinorExcluded ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Blood Pressure result intentionally omitted because patient age is{' '}
                <strong>{er?.patientAge}</strong> (under 18 clinical rule).
              </div>
            ) : er?.systolic !== null && er?.systolic !== undefined ? (
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-50 p-4">
                  <span className="text-xs font-medium text-slate-500">Systolic / Diastolic</span>
                  <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {er.systolic}/{er.diastolic}{' '}
                    <span className="text-sm font-normal text-slate-500">mmHg</span>
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    Measurement Date
                  </span>
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    {formatDateOnly(er.bpMeasurementDate)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                No qualifying Blood Pressure reading extracted for this document.
              </p>
            )}

            <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Patient Age (non-PII):{' '}
                <strong className="text-slate-700">
                  {er?.patientAge !== null && er?.patientAge !== undefined
                    ? `${er.patientAge} years`
                    : 'Not specified in document'}
                </strong>
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Droplets className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">HbA1c</h3>
              <p className="text-xs text-slate-500">
                Lowest qualifying value &middot; Excludes goals, targets, &amp; reference ranges
              </p>
            </div>
          </div>

          <div className="mt-5">
            {er?.hba1cValue !== null && er?.hba1cValue !== undefined ? (
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-50 p-4">
                  <span className="text-xs font-medium text-slate-500">HbA1c Value</span>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                      {er.hba1cValue}%
                    </span>
                    <ClassificationBadge classification={er.hba1cClassification} />
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    Measurement Date
                  </span>
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    {formatDateOnly(er.hba1cMeasurementDate)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                No qualifying HbA1c value extracted for this document.
              </p>
            )}

            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <strong>Note:</strong> {hba1cClassificationDisclaimer} (&gt;5.9 Diabetes, &gt;5.7
              Prediabetes, otherwise Normal).
            </p>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2.5">
          <Cpu className="h-5 w-5 text-slate-600" aria-hidden="true" />
          <h3 className="text-base font-semibold text-slate-900">
            Processing Confidence &amp; Rule Evaluation Notes
          </h3>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Overall Confidence</span>
            <div className="mt-2">
              <ConfidenceBar score={document.confidenceScore} />
            </div>
            {er?.extractionMetadata && (
              <p className="mt-2 text-xs text-slate-500">
                Scoring Method:{' '}
                <strong className="capitalize text-slate-700">
                  {er.extractionMetadata.confidenceMethod}
                </strong>
              </p>
            )}
          </div>

          <div className="space-y-1.5 text-xs text-slate-600">
            <p>
              <span className="text-slate-500">Document Source Type:</span>{' '}
              <strong className="text-slate-800">
                {er?.extractionMetadata?.documentSourceType ?? 'N/A'}
              </strong>
            </p>
            <p>
              <span className="text-slate-500">Processor Adapter:</span>{' '}
              <strong className="text-slate-800">
                {er?.extractionMetadata?.processorProvider ?? 'N/A'}
              </strong>
            </p>
            <p>
              <span className="text-slate-500">Mock Processing:</span>{' '}
              <strong className="text-slate-800">
                {er?.extractionMetadata
                  ? er.extractionMetadata.isMockProcessed
                    ? 'Yes (Local Dev Mock)'
                    : 'No (Live AI/OCR)'
                  : 'N/A'}
              </strong>
            </p>
          </div>

          <div>
            <span className="text-xs font-medium text-slate-500">Rule Evaluation Audit Trail</span>
            {er?.extractionMetadata?.ruleNotes && er.extractionMetadata.ruleNotes.length > 0 ? (
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
                {er.extractionMetadata.ruleNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-xs text-slate-400">No rule notes recorded.</p>
            )}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Processing Attempts History
              </h3>
              <p className="text-xs text-slate-500">
                Retries reuse the original uploaded PDF and append a new attempt record.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
            {document.processingAttempts.length} attempt
            {document.processingAttempts.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3 font-semibold">Attempt #</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Confidence</th>
                <th className="px-4 py-3 font-semibold">Started</th>
                <th className="px-4 py-3 font-semibold">Completed</th>
                <th className="px-4 py-3 font-semibold">Duration</th>
                <th className="px-6 py-3 font-semibold">Error Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {document.processingAttempts.map((attempt) => (
                <tr key={attempt.id}>
                  <td className="px-6 py-3.5 font-semibold tabular-nums text-slate-900">
                    #{attempt.attemptNumber}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={attempt.status} />
                  </td>
                  <td className="px-4 py-3.5">
                    <ConfidenceBar score={attempt.confidenceScore} compact />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    {formatDateTime(attempt.startedAt)}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">
                    {formatDateTime(attempt.completedAt)}
                  </td>
                  <td className="px-4 py-3.5 text-xs tabular-nums text-slate-600">
                    {formatDurationMs(attempt.startedAt, attempt.completedAt)}
                  </td>
                  <td className="px-6 py-3.5 text-xs text-rose-700">
                    {attempt.errorMessage ?? <span className="text-slate-400">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
