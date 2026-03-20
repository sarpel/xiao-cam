import { useState, useEffect, useCallback, useRef } from 'react';

interface UseApiOptions {
  enabled?: boolean;
  refetchInterval?: number;
}

export function useApi<T>(
  fetcher: () => Promise<T>,
  options: UseApiOptions = {}
) {
  const { enabled = true, refetchInterval } = options;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const execute = useCallback(async () => {
    try {
      if (!mountedRef.current) return;
      setLoading(true);
      if (!mountedRef.current) return;
      setError(null);
      const result = await fetcher();
      if (!mountedRef.current) return;
      setData(result);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      if (!mountedRef.current) return;
      setLoading(false);
    }
  }, [fetcher]);

  useEffect(() => {
    if (!enabled) return;
    
    execute();

    if (refetchInterval) {
      const intervalId = setInterval(execute, refetchInterval);
      return () => clearInterval(intervalId);
    }
  }, [execute, enabled, refetchInterval]);

  return { data, error, loading, refetch: execute, mutate: setData };
}
