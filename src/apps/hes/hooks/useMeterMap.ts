import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_LEVEL_VALUE } from '../services/hesDashboardService';
import { loadMeterMap, type MapMeter } from '../services/meterMapService';

/** Meter rows for the map (from IndexedDB, or the API on the first load). */
export function useMeterMap(levelValue: string = DEFAULT_LEVEL_VALUE) {
  const [state, setState] = useState<{ meters: MapMeter[]; loading: boolean; error: string }>({
    meters: [], loading: true, error: '',
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState((prev) => ({ ...prev, loading: true, error: '' }));
    loadMeterMap(levelValue)
      .then((meters) => { if (active) setState({ meters, loading: false, error: '' }); })
      .catch((err: unknown) => {
        if (active) setState({ meters: [], loading: false, error: err instanceof Error ? err.message : 'Unable to load meters.' });
      });
    return () => { active = false; };
  }, [levelValue, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
