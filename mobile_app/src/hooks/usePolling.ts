// src/hooks/usePolling.ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { POLLING_INTERVAL_MS } from '../constants/config';

export function usePolling<T>(
  fetcher: () => Promise<T>,
  intervalMs = POLLING_INTERVAL_MS
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const refresh = useCallback(async () => {
    try {
      const res = await fetcherRef.current();
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || 'Lỗi kết nối máy chủ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, intervalMs);
    return () => clearInterval(timer);
  }, [refresh, intervalMs]);

  return { data, loading, error, refresh };
}
