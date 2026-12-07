import { useCallback, useEffect, useState } from 'react';
import { fetchDashboardSummary } from '../services/documentApi';
import { extractApiErrorMessage } from '../services/apiClient';
import type { DashboardSummaryData } from '../types/index';

export const useDashboardSummary = () => {
  const [data, setData] = useState<DashboardSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const summary = await fetchDashboardSummary();
      setData(summary);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load dashboard summary.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, error, refresh: load };
};
