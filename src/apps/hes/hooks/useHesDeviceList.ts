import { useEffect, useState } from 'react';
import {
  HesApiError,
  fetchCommCountDevicesList,
  isAbortError,
  type HesTokenGetter,
} from '../services/hesDashboardService';
import type { HesDeviceListRequest, HesDeviceListTable } from '../types/hesDashboard.types';

type ListState =
  | { key: string; status: 'loading' }
  | { key: string; status: 'success'; table: HesDeviceListTable }
  | { key: string; status: 'error'; error: HesApiError };

export interface UseHesDeviceListOptions {
  timeoutMs?: number;
  getToken?: HesTokenGetter;
}

/**
 * Loads the device list behind a donut segment. Pass `null` while the modal is
 * closed (no request). A new request cancels the previous one, and a stale
 * response is never shown for a different selection.
 */
export function useHesDeviceList(request: HesDeviceListRequest | null, options: UseHesDeviceListOptions = {}) {
  const key = request ? JSON.stringify(request) : '';
  const [state, setState] = useState<ListState | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { timeoutMs, getToken } = options;

  useEffect(() => {
    if (!key) {
      setState(null);
      return;
    }
    const controller = new AbortController();
    setState({ key, status: 'loading' });
    fetchCommCountDevicesList(JSON.parse(key) as HesDeviceListRequest, {
      signal: controller.signal,
      timeoutMs,
      getToken,
    })
      .then((table) => {
        if (!controller.signal.aborted) setState({ key, status: 'success', table });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        const error =
          err instanceof HesApiError ? err : new HesApiError('NETWORK', 'Unexpected error loading the device list.');
        setState({ key, status: 'error', error });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reloadKey, timeoutMs]);

  const current = state && state.key === key ? state : null;
  return {
    status: (current?.status ?? (key ? 'loading' : 'idle')) as 'idle' | 'loading' | 'success' | 'error',
    table: current?.status === 'success' ? current.table : null,
    error: current?.status === 'error' ? current.error : null,
    retry: () => setReloadKey((k) => k + 1),
  };
}