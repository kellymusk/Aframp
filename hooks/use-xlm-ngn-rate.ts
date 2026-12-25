'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface ExchangeRateState {
  rate: number | null;
  isLoading: boolean;
  error: string | null;
  countdown: number;
  warning: string | null;
  refresh: () => Promise<void>;
}

const COINGECKO_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=stellar&vs_currencies=ngn';

const REFRESH_INTERVAL_SECONDS = 30;

interface CoinGeckoResponse {
  stellar?: {
    ngn?: number;
  };
}

export function useXlmNgnRate(): ExchangeRateState {
  const [rate, setRate] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(REFRESH_INTERVAL_SECONDS);

  const hasRateRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const isFetchingRef = useRef<boolean>(false);

  const fetchRate = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    if (!hasRateRef.current) {
      setIsLoading(true);
    }

    try {
      const response = await fetch(COINGECKO_URL);

      if (!response.ok) {
        throw new Error(`Failed to fetch rate (status ${response.status})`);
      }

      const data = (await response.json()) as CoinGeckoResponse;
      const ngnRate = data?.stellar?.ngn;

      if (typeof ngnRate !== 'number' || !Number.isFinite(ngnRate) || ngnRate <= 0) {
        throw new Error('Invalid rate received');
      }

      if (!isMountedRef.current) return;

      hasRateRef.current = true;
      setRate(ngnRate);
      setError(null);
      setWarning(null);
      setCountdown(REFRESH_INTERVAL_SECONDS);
    } catch (err) {
      if (!isMountedRef.current) return;

      const message = err instanceof Error ? err.message : 'Failed to fetch rate';

      if (hasRateRef.current) {
        setWarning('Unable to refresh the current rate. Showing the last known rate.');
        setError(null);
        setCountdown(REFRESH_INTERVAL_SECONDS);
      } else {
        setError(message);
        setWarning(null);
      }
    } finally {
      isFetchingRef.current = false;
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    setCountdown(REFRESH_INTERVAL_SECONDS);
    await fetchRate();
  }, [fetchRate]);

  // Initial fetch
  useEffect(() => {
    isMountedRef.current = true;
    void fetchRate();

    return () => {
      isMountedRef.current = false;
    };
  }, [fetchRate]);

  // Countdown and auto-refresh
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void fetchRate();
          return REFRESH_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [fetchRate]);

  return {
    rate,
    isLoading,
    error,
    countdown,
    warning,
    refresh,
  };
}

export default useXlmNgnRate;