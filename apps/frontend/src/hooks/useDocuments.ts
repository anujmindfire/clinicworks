import { useCallback, useEffect, useState } from 'react';
import { fetchDocuments } from '../services/documentApi';
import { extractApiErrorMessage } from '../services/apiClient';
import type { DocumentsListData, StatusFilterValue } from '../types/index';

const pollIntervalMs = 4_000;

export const useDocuments = (
  status: StatusFilterValue,
  search: string,
  page: number,
  limit = 15,
) => {
  const [data, setData] = useState<DocumentsListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const response = await fetchDocuments({ status, search, page, limit });
        setData(response);
      } catch (err) {
        if (!silent) {
          setError(extractApiErrorMessage(err, 'Failed to load documents list.'));
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [status, search, page, limit],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const hasInProgress =
    data?.items.some(
      (item) => item.processingStatus === 'PENDING' || item.processingStatus === 'PROCESSING',
    ) ?? false;

  useEffect(() => {
    if (!hasInProgress) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      void load(true);
    }, pollIntervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [hasInProgress, load]);

  return { data, loading, error, refresh: () => load(false) };
};
