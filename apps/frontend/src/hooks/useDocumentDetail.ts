import { useCallback, useEffect, useState } from 'react';
import { fetchDocumentById, retryDocumentProcessing } from '../services/documentApi';
import { extractApiErrorMessage } from '../services/apiClient';
import type { DocumentDetailData } from '../types/index';

const pollIntervalMs = 3_000;

export const useDocumentDetail = (id: string | undefined) => {
  const [document, setDocument] = useState<DocumentDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!id) {
        setError('Invalid document identifier.');
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await fetchDocumentById(id);
        setDocument(data);
      } catch (err) {
        if (!silent) {
          setError(extractApiErrorMessage(err, 'Failed to load document details.'));
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [id],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const isInProgress =
    document?.processingStatus === 'PENDING' || document?.processingStatus === 'PROCESSING';

  useEffect(() => {
    if (!id || !isInProgress) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      void load(true);
    }, pollIntervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [id, isInProgress, load]);

  const retry = useCallback(async () => {
    if (!id) return;
    setRetrying(true);
    setRetryError(null);
    try {
      const updated = await retryDocumentProcessing(id);
      setDocument(updated);
    } catch (err) {
      setRetryError(extractApiErrorMessage(err, 'Failed to retry document processing.'));
    } finally {
      setRetrying(false);
    }
  }, [id]);

  return { document, loading, retrying, error, retryError, refresh: () => load(false), retry };
};
