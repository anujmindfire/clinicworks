import { useCallback, useEffect, useState } from 'react';
import { fetchHealth } from '../services/documentApi';
import type { HealthCheckData } from '../types/index';

export const useHealth = () => {
  const [health, setHealth] = useState<HealthCheckData | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchHealth();
      setHealth(data);
      setIsOffline(false);
    } catch {
      setIsOffline(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { health, isOffline, refresh };
};
