import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_LEVEL_VALUE,
  DEFAULT_TIMEOUT_MS,
  METER_TYPE_TO_DEV_TYPE,
  HesApiError,
  TABLE_DEV_TYPES,
  buildActiveMeters,
  buildDeviceTypeRows,
  buildDonuts,
  buildKpis,
  fetchMetersCommCount,
  isAbortError,
  isDatePeriodLabel,
  saveOwnerName,
  type HesTokenGetter,
} from '../services/hesDashboardService';
import {
  METER_TYPE_LABELS,
  type DashboardStatus,
  type DatePeriodLabel,
  type DeviceTypeRow,
  type DonutViewModel,
  type HesDashboardRecord,
  type HesDevType,
  type KpiValues,
  type MeterTypeLabel,
} from '../types/hesDashboard.types';

export interface UseHesDashboardOptions {
  levelValue?: string;
  timeoutMs?: number;
  /** Optional token getter; defaults to the app's TokenStore (existing session). */
  getToken?: HesTokenGetter;
}

interface FetchState {
  /** devType the stored result belongs to. */
  forDevType: HesDevType | null;
  status: Exclude<DashboardStatus, 'empty'>;
  record: HesDashboardRecord | null;
  error: HesApiError | null;
}

function isMeterTypeLabel(v: unknown): v is MeterTypeLabel {
  return typeof v === 'string' && (METER_TYPE_LABELS as readonly string[]).includes(v);
}

export function useHesDashboard({
  levelValue = DEFAULT_LEVEL_VALUE,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  getToken,
}: UseHesDashboardOptions = {}) {
  // Central filter state. Day-wise only changes which fields are READ from the
  // response (the API returns all periods at once), so it never triggers a request.
  const [period, setPeriodState] = useState<DatePeriodLabel>('Today');
  const [meterType, setMeterTypeState] = useState<MeterTypeLabel>('All');
  const [reloadKey, setReloadKey] = useState(0);
  const [fetched, setFetched] = useState<FetchState>({
    forDevType: null,
    status: 'loading',
    record: null,
    error: null,
  });

  const devType = METER_TYPE_TO_DEV_TYPE[meterType];

  // Keep the latest token accessor without making it an effect dependency
  // (an inline arrow from the caller would otherwise refetch on every render).
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;

  // One request per (devType, levelValue, retry). The cleanup aborts the
  // in-flight request, so a stale response can never overwrite a newer one.
  useEffect(() => {
    const controller = new AbortController();
    // Keep the previous record only for a same-type refresh (retry); never carry
    // another meter type's data over under the new selection.
    setFetched((prev) => ({
      forDevType: devType,
      status: 'loading',
      record: prev.forDevType === devType ? prev.record : null,
      error: null,
    }));

    fetchMetersCommCount(
      { levelValue, devType },
      { signal: controller.signal, timeoutMs, getToken: tokenRef.current },
    )
      .then(({ record }) => {
        if (controller.signal.aborted) return;
        saveOwnerName(record?.ownerName);
        setFetched({ forDevType: devType, status: 'success', record, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        const error =
          err instanceof HesApiError ? err : new HesApiError('NETWORK', 'Unexpected error loading dashboard data.');
        setFetched({ forDevType: devType, status: 'error', record: null, error });
      });

    return () => controller.abort();
  }, [devType, levelValue, timeoutMs, reloadKey, tokenRef]);

  // "All Devices by Type" table: independent of the Meter Type dropdown, so it
  // loads every type once (All + the 4 meter types) and again only on Retry.
  // Day-wise changes just re-read the period fields – no request.
  const [typeData, setTypeData] = useState<{
    status: 'loading' | 'success' | 'error';
    records: Partial<Record<HesDevType, HesDashboardRecord | null>>;
  }>({ status: 'loading', records: {} });

  useEffect(() => {
    const controller = new AbortController();
    setTypeData((prev) => ({ status: 'loading', records: prev.records }));
    Promise.allSettled(
      TABLE_DEV_TYPES.map((dt) =>
        fetchMetersCommCount(
          { levelValue, devType: dt },
          { signal: controller.signal, timeoutMs, getToken: tokenRef.current },
        ),
      ),
    ).then((results) => {
      if (controller.signal.aborted) return;
      const records: Partial<Record<HesDevType, HesDashboardRecord | null>> = {};
      let failed = 0;
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') records[TABLE_DEV_TYPES[i]] = r.value.record;
        else failed += 1;
      });
      setTypeData({ status: failed === results.length ? 'error' : 'success', records });
    });
    return () => controller.abort();
  }, [levelValue, timeoutMs, reloadKey, tokenRef]);

  // Data belonging to a previously selected meter type is never shown as current.
  const isCurrent = fetched.forDevType === devType;
  const record = isCurrent ? fetched.record : null;
  const error = isCurrent ? fetched.error : null;
  const baseStatus: Exclude<DashboardStatus, 'empty'> = isCurrent ? fetched.status : 'loading';
  const status: DashboardStatus = baseStatus === 'success' && !record ? 'empty' : baseStatus;

  // Active Meters = Communication Success + Failure + Never (all but Inactive).
  const kpis: KpiValues = useMemo(
    () => ({ ...buildKpis(record, period), active: buildActiveMeters(record, period) }),
    [record, period],
  );
  const donuts: DonutViewModel[] = useMemo(() => buildDonuts(record, period), [record, period]);

  const deviceTypeRows: DeviceTypeRow[] = useMemo(
    () => buildDeviceTypeRows(typeData.records, period),
    [typeData.records, period],
  );

  const setPeriod = useCallback((value: string) => {
    if (isDatePeriodLabel(value)) setPeriodState(value);
  }, []);
  const setMeterType = useCallback((value: string) => {
    if (isMeterTypeLabel(value)) setMeterTypeState(value);
  }, []);
  const reset = useCallback(() => {
    setPeriodState('Today');
    setMeterTypeState('All');
  }, []);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  return {
    period,
    meterType,
    devType,
    status,
    isLoading: status === 'loading',
    error,
    record,
    lastUpdatedTime: record?.lastUpdatedTime,
    kpis,
    donuts,
    deviceTypeRows,
    deviceTypeStatus: typeData.status,
    setPeriod,
    setMeterType,
    reset,
    retry,
  };
}