import { useEffect, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import { hba1cClassificationDisclaimer, uploadConstraints } from '@clinicworks/shared';
import { fetchDocumentById, uploadClinicalDocument } from '../services/documentApi';
import { extractApiErrorMessage } from '../services/apiClient';
import { formatBloodPressure, formatFileSize } from '../services/formatters';
import type { DocumentDetailData } from '../types';
import { StatusBadge } from '../components/statusBadge';
import { ClassificationBadge } from '../components/classificationBadge';
import { ConfidenceBar } from '../components/confidenceBar';

const pollIntervalMs = 2_500;

interface UploadFormValues {
  file: FileList | null;
}

export const UploadPage = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploadedDoc, setUploadedDoc] = useState<DocumentDetailData | null>(null);
  const [pollingNotice, setPollingNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    reset,
    formState: { errors },
  } = useForm<UploadFormValues>();

  const uploadedDocId = uploadedDoc?.id;
  const uploadedDocStatus = uploadedDoc?.processingStatus;
  const isAsyncProcessing =
    uploadedDocStatus === 'PENDING' || uploadedDocStatus === 'PROCESSING';

  useEffect(() => {
    if (!uploadedDocId || !isAsyncProcessing) {
      setPollingNotice(null);
      return undefined;
    }

    let active = true;
    let inFlight = false;

    const pollStatus = async () => {
      if (!active || inFlight) return;
      inFlight = true;
      try {
        const latest = await fetchDocumentById(uploadedDocId);
        if (!active) return;
        setUploadedDoc(latest);
        setPollingNotice(null);
      } catch {
        if (!active) return;
        setPollingNotice(
          'Temporary connection issue while checking processing status. Retrying automatically...',
        );
      } finally {
        inFlight = false;
      }
    };

    const timer = window.setInterval(() => {
      void pollStatus();
    }, pollIntervalMs);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [uploadedDocId, isAsyncProcessing]);

  const validateAndSelectFile = (file: File | null) => {
    setSubmitError(null);
    setUploadedDoc(null);
    setPollingNotice(null);
    clearErrors('file');

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
    const isPdfMime = file.type === '' || uploadConstraints.allowedMimeTypes.includes(file.type);

    if (!isPdfExt || !isPdfMime) {
      setSelectedFile(null);
      setError('file', { message: 'Only PDF documents (.pdf, application/pdf) are allowed.' });
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setError('file', { message: 'Selected PDF file is empty.' });
      return;
    }
    if (file.size > uploadConstraints.maxFileSizeBytes) {
      setSelectedFile(null);
      setError('file', { message: 'File exceeds the maximum allowed size of 10 MB.' });
      return;
    }

    setSelectedFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    validateAndSelectFile(event.dataTransfer.files?.[0] ?? null);
  };

  const onSubmit = async () => {
    if (!selectedFile) {
      setError('file', { message: 'Please select a clinical PDF document to upload.' });
      return;
    }

    setUploading(true);
    setProgress(0);
    setSubmitError(null);
    setUploadedDoc(null);
    setPollingNotice(null);

    try {
      const result = await uploadClinicalDocument(selectedFile, setProgress);
      setUploadedDoc(result);
      setSelectedFile(null);
      reset();
    } catch (err) {
      setSubmitError(extractApiErrorMessage(err, 'Failed to upload and process document.'));
    } finally {
      setUploading(false);
    }
  };

  const fileInputProps = register('file', {
    onChange: (event) => {
      validateAndSelectFile((event.target as HTMLInputElement).files?.[0] ?? null);
    },
  });

  const getResultCardMeta = (status: DocumentDetailData['processingStatus']) => {
    if (status === 'PENDING' || status === 'PROCESSING') {
      return {
        borderClass: 'border-sky-200',
        title: 'Document Uploaded — Processing',
        icon: <Loader2 className="h-5 w-5 animate-spin text-sky-600" aria-hidden="true" />,
      };
    }
    if (status === 'SUCCESS') {
      return {
        borderClass: 'border-emerald-200',
        title: 'Document Uploaded & Processed',
        icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />,
      };
    }
    if (status === 'NEEDS_REVIEW') {
      return {
        borderClass: 'border-amber-200',
        title: 'Document Processed — Needs Review',
        icon: <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />,
      };
    }
    return {
      borderClass: 'border-rose-200',
      title: 'Document Processing Failed',
      icon: <AlertCircle className="h-5 w-5 text-rose-600" aria-hidden="true" />,
    };
  };

  const resultMeta = uploadedDoc ? getResultCardMeta(uploadedDoc.processingStatus) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Upload Clinical Document
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Upload a selectable-text or scanned clinical PDF to extract Blood Pressure and HbA1c
          measurements.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        noValidate
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${
            dragActive
              ? 'border-teal-500 bg-teal-50/50'
              : errors.file
                ? 'border-rose-300 bg-rose-50/30'
                : 'border-slate-300 bg-slate-50/60 hover:border-teal-400'
          }`}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-teal-700">
            <UploadCloud className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-900">
            Drag and drop a clinical PDF here, or browse your computer
          </p>
          <p className="mt-1 text-xs text-slate-500">
            PDF only (<code>application/pdf</code>) &middot; Maximum file size 10 MB
          </p>
          <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50">
            <span>Select PDF File</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="sr-only"
              {...fileInputProps}
            />
          </label>
        </div>

        {errors.file && (
          <p role="alert" className="mt-3 text-sm font-medium text-rose-600">
            {errors.file.message}
          </p>
        )}

        {selectedFile && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50/50 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <FileText className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">{formatFileSize(selectedFile.size)}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => validateAndSelectFile(null)}
              aria-label="Remove selected file"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {uploading && (
          <div className="mt-4 space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-slate-600">
              <span>Uploading &amp; running clinical extraction...</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-teal-600 transition-all"
                style={{ width: `${Math.max(progress, 15)}%` }}
              />
            </div>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {submitError}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />
            <span>Use synthetic clinical sample data only. No unnecessary PII is persisted.</span>
          </div>
          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            {uploading ? 'Uploading...' : 'Upload & Process'}
          </button>
        </div>
      </form>

      {uploadedDoc && resultMeta && (
        <section className={`rounded-2xl border ${resultMeta.borderClass} bg-white p-6 shadow-xs`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {resultMeta.icon}
              <div>
                <h3 className="text-base font-semibold text-slate-900">{resultMeta.title}</h3>
                <p className="text-xs text-slate-500">
                  {uploadedDoc.originalFilename} &middot; Processed by{' '}
                  {uploadedDoc.processedBy || 'User'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {uploadedDoc.documentType && (
                <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                  {uploadedDoc.documentType}
                </span>
              )}
              <StatusBadge status={uploadedDoc.processingStatus} />
            </div>
          </div>

          {isAsyncProcessing && (
            <p className="mt-3 text-xs text-sky-700">
              Extracting clinical measurements in the background. Results will appear automatically
              when processing completes.
            </p>
          )}

          {pollingNotice && isAsyncProcessing && (
            <div
              role="status"
              className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800"
            >
              {pollingNotice}
            </div>
          )}

          {uploadedDoc.errorMessage && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {uploadedDoc.errorMessage}
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <span className="text-xs font-medium text-slate-500">Blood Pressure</span>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {isAsyncProcessing
                  ? 'Processing...'
                  : formatBloodPressure(uploadedDoc.extractedResult)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <span className="text-xs font-medium text-slate-500">HbA1c</span>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-lg font-bold text-slate-900">
                  {isAsyncProcessing
                    ? 'Processing...'
                    : uploadedDoc.extractedResult?.hba1cValue !== null &&
                        uploadedDoc.extractedResult?.hba1cValue !== undefined
                      ? `${uploadedDoc.extractedResult.hba1cValue}%`
                      : 'Not extracted'}
                </span>
                {!isAsyncProcessing && (
                  <ClassificationBadge
                    classification={uploadedDoc.extractedResult?.hba1cClassification ?? null}
                  />
                )}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{hba1cClassificationDisclaimer}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <span className="text-xs font-medium text-slate-500">Confidence Score</span>
              <div className="mt-2">
                <ConfidenceBar score={uploadedDoc.confidenceScore} />
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <Link
              to={`/documents/${uploadedDoc.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              View Full Document Details
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
};
