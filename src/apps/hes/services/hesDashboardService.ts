import { api, TokenStore } from '../../../shared/utils/api';
import {
  DATE_PERIOD_LABELS,
  type DatePeriodLabel,
  type DatePeriodSuffix,
  type DonutPrefix,
  type DonutStatus,
  type DonutViewModel,
  type HesApiErrorCode,
  type HesDashboardRecord,
  type HesDashboardResult,
  type HesDevType,
  type DeviceListCommandType,
  type DeviceTypeRow,
  type HesDeviceListRequest,
  type HesDeviceListTable,
  type HesMetersCommCountRequest,
  type HesNumericKey,
  type KpiValues,
  type MeterTypeLabel,
} from '../types/hesDashboard.types';

// ─── Configuration ────────────────────────────────────────────────────────────
// NOTE: the audited bundle did not include the project's API client / env config,
// so the endpoint is kept in this one place. Point it at the existing API base
// URL setting if the project has one.
const API_BASE_URL = 'http://115.124.114.201:6402';
// const API_BASE_URL = 'http://localhost:8080';

const ENDPOINT_PATH = '/api/v1/devices/getMetersCommCount';
const DEVICE_LIST_ENDPOINT_PATH = '/api/v1/devices/getCommCountDevicesList';
export const DEFAULT_LEVEL_VALUE = 'MZR';
export const DEFAULT_TIMEOUT_MS = 20_000;

/** localStorage key under which the API's ownerName is saved. */
export const OWNER_NAME_STORAGE_KEY = 'ownerName';

/**
 * Meter Type dropdown → API `devType`.
 * ⚠ Only 'All' is confirmed by the sample response. The other values are
 * UNCONFIRMED guesses based on the response field names; verify with the
 * backend and edit here (single source of truth).
 */
export const METER_TYPE_TO_DEV_TYPE: Record<MeterTypeLabel, HesDevType> = {
  All: 'All',
  'Single Phase': 'Single Phase',
  'Three Phase': 'Three Phase',
  'HT Meter': 'HT Meter',
  'CT Meter': 'CT Meter',
};

// ─── Errors ───────────────────────────────────────────────────────────────────
export class HesApiError extends Error {
  readonly code: HesApiErrorCode;
  readonly status?: number;
  constructor(code: HesApiErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'HesApiError';
    this.code = code;
    this.status = status;
  }
}

export function isAbortError(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError';
}

// ─── Authentication ───────────────────────────────────────────────────────────
// Uses the app's EXISTING session: the access token is read from the shared
// TokenStore (localStorage 'accessToken') – the same source every other module's
// requests use. (useAuth().user.accessToken is only a login-time copy and goes
// stale after a refresh, so it is intentionally not used.)
// The token is never hardcoded, stored by this module or logged.
export type HesTokenGetter = () => string | null | undefined;

// ═════════════════════ TEMP: TEST TOKEN SWITCH ═════════════════════
// TESTING ONLY – never commit a real JWT.
//  • To test with a hardcoded token:  keep line A active, line B commented,
//    and paste your JWT in place of PASTE_TEST_JWT_HERE.
//  • To use the normal logged-in session (localStorage 'accessToken' + refresh):
//    comment out line A and uncomment line B.
// On the first request the console shows WHICH source is used (never the token).
// const TEST_TOKEN: string | null = 'eyJhbGciOiJIUzM4NCJ9.eyJpc3MiOiJodHRwczovL2hlc2FwaS5taXpvcG93ZXIuY29tIiwiYXVkIjoibWl6b3Bvd2VyLXVpIiwic3ViIjoidGhlcmF2aXl0Z0BnbWFpbC5jb20iLCJqdGkiOiJmZTIzYzlkYy1kNWYyLTQxYWMtYmJiMy1lMjVjYWYxMGEwYzUiLCJpYXQiOjE3OTcyNDczMDYsIm5iZiI6MTc5NzI0NzMwNiwiZXhwIjoxNzk3MzMzNzA2LCJyb2xlcyI6WyJXUklURV9BQ0NFU1MiXSwid3JpdGVhY2Nlc3MiOjEsIm93bmVyIjoiTVpSIn0.iCsVeB1i0Id-B_A6mYJpTuxARQ-_zoIxRlJeWGgBm3di5M7zTfDFGXTlXTXWzIqh'; // line A
const TEST_TOKEN: string | null = null; // line B
// ═══════════════════════════════════════════════════════════════════

// Active when line A holds a JWT-shaped value (three dot-separated parts).
// Anything else (e.g. the PASTE_TEST_JWT_HERE placeholder, or null) → localStorage.
// No second copy of the placeholder exists, so only line A ever needs editing.
const JWT_SHAPE = /^[\w-]+\.[\w-]+\.[\w-]+$/;
const isTestTokenActive = (): boolean => !!TEST_TOKEN && JWT_SHAPE.test(TEST_TOKEN);

let loggedSource = false;
function logTokenSourceOnce(): void {
  if (loggedSource) return;
  loggedSource = true;
  const label = isTestTokenActive()
    ? 'hardcoded TEST_TOKEN'
    : TEST_TOKEN
      ? 'localStorage session (TEST_TOKEN is set but is not JWT-shaped – check what you pasted)'
      : 'localStorage session';
  console.info(`[HES dashboard] auth token source: ${label}`);
}

const defaultGetToken: HesTokenGetter = () => {
  logTokenSourceOnce();
  return isTestTokenActive() ? TEST_TOKEN : TokenStore.getAccess();
};

let refreshInFlight: Promise<string> | null = null;

/**
 * Refreshes the access token through the shared client's own refresh endpoint
 * (POST /api/auth/refresh { refreshToken } → data.accessToken / data.refreshToken)
 * and stores the result with TokenStore, exactly as shared/utils/api does.
 * Concurrent callers share one refresh.
 */
function refreshAccessToken(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const refreshToken = TokenStore.getRefresh();
      if (!refreshToken) {
        throw new HesApiError('SESSION_EXPIRED', 'Your session has expired. Please log in again.');
      }
      try {
        const d: any = await api.post('/api/auth/refresh', { refreshToken });
        const access = d?.data?.accessToken;
        if (typeof access !== 'string' || !access) throw new Error('bad refresh response');
        TokenStore.setTokens(access, d.data.refreshToken);
        return access;
      } catch (err: any) {
        // No HTTP status → the refresh call never reached the server.
        if (err?.status === undefined) {
          throw new HesApiError('NETWORK', 'Unable to reach the server. Check your connection.');
        }
        throw new HesApiError('SESSION_EXPIRED', 'Your session has expired. Please log in again.');
      }
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

// ─── Response parsing ─────────────────────────────────────────────────────────
const PREFIXES: DonutPrefix[] = ['comm', 'instant', 'daily', 'delta', 'event', 'billing'];
const STATUSES: DonutStatus[] = ['Success', 'Failure', 'Inactive', 'Never'];
const SUFFIXES: DatePeriodSuffix[] = ['Today', 'Yesterday', 'LastWeek', 'LastMonth'];
const METER_BASES = ['singlePhase', 'threePhase', 'ct', 'ht', 'ctc', 'htc'] as const;

/** Whitelist of numeric fields copied out of the raw payload. */
const NUMERIC_KEYS: HesNumericKey[] = [
  'meters',
  'active',
  'inactive',
  'never',
  ...METER_BASES.flatMap((b) => SUFFIXES.map((s) => `${b}${s}Meters` as HesNumericKey)),
  ...PREFIXES.flatMap((p) =>
    SUFFIXES.flatMap((s) => STATUSES.map((st) => `${p}${s}${st}Count` as HesNumericKey)),
  ),
];

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toCount(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
}

export function sanitizeRecord(raw: unknown): HesDashboardRecord | null {
  if (!isPlainObject(raw)) return null;
  const record: HesDashboardRecord = {
    ownerName: typeof raw.ownerName === 'string' ? raw.ownerName : '',
    devType: typeof raw.devType === 'string' ? raw.devType : '',
  };
  if (typeof raw.lastUpdatedTime === 'string') record.lastUpdatedTime = raw.lastUpdatedTime;
  for (const key of NUMERIC_KEYS) {
    const n = toCount(raw[key]);
    if (n !== undefined) record[key] = n;
  }
  return record;
}

// ─── API call ─────────────────────────────────────────────────────────────────
export interface FetchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Optional token getter (defaults to TokenStore.getAccess). */
  getToken?: HesTokenGetter;
}

/** One HTTP attempt with timeout + caller cancellation. */
async function postOnce(
  path: string,
  payload: unknown,
  token: string,
  signal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const relayAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', relayAbort, { once: true });
  }
  try {
    // Absolute URLs (e.g. logs APIs on another port) are used as-is.
    return await fetch(/^https?:\/\//.test(path) ? path : `${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) throw new HesApiError('TIMEOUT', 'The request timed out. Please try again.');
    if (isAbortError(err)) throw err; // caller cancelled – not an error to display
    throw new HesApiError('NETWORK', 'Unable to reach the server. Check your connection.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relayAbort);
  }
}

/**
 * Shared authenticated POST for every HES endpoint: session token, one refresh
 * + retry on 401, 403 / HTTP / envelope validation. Resolves with the response
 * envelope (`result === true`); the raw body is never exposed beyond this.
 */
export async function authedPost(
  path: string,
  payload: unknown,
  { signal, timeoutMs = DEFAULT_TIMEOUT_MS, getToken = defaultGetToken }: FetchOptions = {},
  isValidData: (data: unknown) => boolean = Array.isArray,
  readBody: (res: Response) => Promise<unknown> = (r) => r.json(),
): Promise<{ data: unknown[]; message?: string }> {
  const token = getToken();
  if (!token) {
    throw new HesApiError('NO_SESSION', 'You are not signed in. Please log in to view the dashboard.');
  }

  let res = await postOnce(path, payload, token, signal, timeoutMs);

  if (res.status === 401 && isTestTokenActive() && getToken === defaultGetToken) {
    // Hardcoded test token: never run the app's refresh flow with it.
    throw new HesApiError('UNAUTHORIZED', 'The test token was rejected (invalid or expired).', 401);
  }
  // Expired access token → refresh once via the existing mechanism, then retry once.
  if (res.status === 401) {
    const current = getToken();
    // Another request (e.g. the shared client) may already have refreshed it.
    const fresh = current && current !== token ? current : await refreshAccessToken();
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    res = await postOnce(path, payload, fresh, signal, timeoutMs);
    if (res.status === 401) {
      throw new HesApiError(
        'UNAUTHORIZED',
        'The HES server rejected your session token. Please log in again or contact your administrator.',
        401,
      );
    }
  }

  if (res.status === 403) {
    throw new HesApiError('FORBIDDEN', 'Permission denied. You do not have access to this dashboard data.', 403);
  }
  if (!res.ok) {
    throw new HesApiError('HTTP', `Server returned an error (HTTP ${res.status}).`, res.status);
  }

  let body: unknown;
  try {
    body = await readBody(res);
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new HesApiError('INVALID_RESPONSE', 'The server sent an unreadable response.');
  }

  if (!isPlainObject(body) || typeof body.result !== 'boolean') {
    throw new HesApiError('INVALID_RESPONSE', 'The server sent an unexpected response.');
  }
  const message = typeof body.message === 'string' ? body.message : undefined;
  if (body.result === false) {
    throw new HesApiError('API_FAILURE', message || 'The server could not fetch dashboard data.');
  }
  if (!isValidData(body.data)) {
    throw new HesApiError('INVALID_RESPONSE', 'The server response has no data list.');
  }
  // The raw body (which may include a refreshed apiKey) is intentionally discarded here.
  return { data: body.data as unknown[], message };
}

export async function fetchMetersCommCount(
  request: HesMetersCommCountRequest,
  options: FetchOptions = {},
): Promise<HesDashboardResult> {
  const { data, message } = await authedPost(ENDPOINT_PATH, request, options);
  if (data.length === 0) return { record: null, message };
  const record = sanitizeRecord(data[0]);
  if (!record) throw new HesApiError('INVALID_RESPONSE', 'The server data row is malformed.');
  return { record, message };
}

// ─── Meter map (dashboardDetails) ─────────────────────────────────────────────
/** `data` here is an object of column arrays (DEVICE, LATITUDE, …), not a list. */
export async function fetchDashboardDetails(
  request: { levelName: string; levelValue: string },
  options: FetchOptions = {},
): Promise<Record<string, unknown>> {
  const { data } = await authedPost(
    '/api/v1/dashboard/dashboardDetails',
    request,
    { timeoutMs: 60_000, ...options }, // large response
    (d) => isPlainObject(d) && Array.isArray(d.DEVICE),
  );
  return data as unknown as Record<string, unknown>;
}

// ─── Device list (donut drill-down) ───────────────────────────────────────────
/**
 * The API returns `data: [ { "1": [headers], "2": [row], "3": [row], … } ]`.
 * Key "1" is the header row; the remaining numeric keys are data rows in numeric order.
 */
export function parseDeviceListTable(data: unknown[]): HesDeviceListTable {
  if (data.length === 0) return { columns: [], rows: [] };
  const first = data[0];
  if (!isPlainObject(first)) throw new HesApiError('INVALID_RESPONSE', 'The device list is malformed.');
  const header = first['1'];
  if (header === undefined) return { columns: [], rows: [] }; // empty result set
  if (!Array.isArray(header)) throw new HesApiError('INVALID_RESPONSE', 'The device list has no header row.');
  const columns = header.map((h) => (h == null ? '' : String(h)));
  const rows: (string | null)[][] = [];
  const dataKeys = Object.keys(first)
    .filter((k) => k !== '1' && /^\d+$/.test(k))
    .sort((a, b) => Number(a) - Number(b));
  for (const k of dataKeys) {
    const r = first[k];
    if (!Array.isArray(r)) continue;
    rows.push(columns.map((_, i) => (r[i] == null ? null : String(r[i]))));
  }
  return { columns, rows };
}

export async function fetchCommCountDevicesList(
  request: HesDeviceListRequest,
  options: FetchOptions = {},
): Promise<HesDeviceListTable> {
  const { data } = await authedPost(DEVICE_LIST_ENDPOINT_PATH, request, options);
  return parseDeviceListTable(data);
}

/** Donut chart (API prefix) → `commandType` of the device-list API. */
export const DONUT_COMMAND_TYPE: Record<DonutPrefix, DeviceListCommandType> = {
  comm: 'LastComm',
  instant: 'Instant',
  daily: 'DailyLP',
  delta: 'DeltaLP',
  event: 'Events',
  billing: 'Billing',
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const toYmd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/**
 * `startDate` for the device-list API from the Day-wise selection (local date).
 * ⚠ UNCONFIRMED: the API takes a single startDate; Yesterday = today-1,
 * Last Week = today-7, Last Month = one calendar month back. Verify with the backend.
 */
export function getPeriodStartDate(period: DatePeriodLabel, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'Yesterday') d.setDate(d.getDate() - 1);
  else if (period === 'Last Week') d.setDate(d.getDate() - 7);
  else if (period === 'Last Month') d.setMonth(d.getMonth() - 1);
  return toYmd(d);
}

export function buildDeviceListRequest(
  prefix: DonutPrefix,
  status: DonutStatus,
  period: DatePeriodLabel,
  meterType: MeterTypeLabel,
  levelValue: string = DEFAULT_LEVEL_VALUE,
  now: Date = new Date(),
): HesDeviceListRequest {
  return {
    commandType: DONUT_COMMAND_TYPE[prefix],
    levelName: 'All',
    levelValue,
    startDate: getPeriodStartDate(period, now),
    status,
    meterType: METER_TYPE_TO_DEV_TYPE[meterType],
  };
}

// ─── ownerName persistence ────────────────────────────────────────────────────
export function saveOwnerName(ownerName: string | undefined): void {
  if (!ownerName) return;
  try {
    localStorage.setItem(OWNER_NAME_STORAGE_KEY, ownerName);
  } catch {
    /* storage unavailable (private mode / quota) – non-fatal */
  }
}

// ─── Mapping: UI selection → API fields ───────────────────────────────────────
const PERIOD_SUFFIX: Record<DatePeriodLabel, DatePeriodSuffix> = {
  Today: 'Today',
  Yesterday: 'Yesterday',
  'Last Week': 'LastWeek',
  'Last Month': 'LastMonth',
};

export function isDatePeriodLabel(v: unknown): v is DatePeriodLabel {
  return typeof v === 'string' && (DATE_PERIOD_LABELS as readonly string[]).includes(v);
}

export function getPeriodSuffix(period: DatePeriodLabel): DatePeriodSuffix {
  return PERIOD_SUFFIX[period];
}

/** Existing chart title → API prefix. */
export const DONUT_CHARTS: { title: string; prefix: DonutPrefix }[] = [
  { title: 'Communication', prefix: 'comm' },
  { title: 'Instant Data', prefix: 'instant' },
  { title: 'Daily Load Profile', prefix: 'daily' },
  { title: 'Load Profile Data', prefix: 'delta' },
  { title: 'Event Data', prefix: 'event' },
  { title: 'Billing History', prefix: 'billing' },
];

/**
 * Communication donut (and therefore the map sidebar Summary, which reads the same
 * segments): Inactive / Never always use the response's top-level `inactive` /
 * `never` totals, for every Day-wise period. Set to false to prefer the
 * period-specific fields (e.g. commLastWeekNeverCount) when the API sends them.
 */
export const COMM_INACTIVE_NEVER_ALWAYS_FROM_TOTALS = true;

function donutCount(record: HesDashboardRecord, prefix: DonutPrefix, suffix: DatePeriodSuffix, label: DonutStatus): number {
  const periodValue = record[`${prefix}${suffix}${label}Count` as HesNumericKey];
  if (prefix === 'comm' && (label === 'Inactive' || label === 'Never')) {
    const total = label === 'Inactive' ? record.inactive : record.never;
    return (COMM_INACTIVE_NEVER_ALWAYS_FROM_TOTALS ? total : periodValue ?? total) ?? 0;
  }
  return periodValue ?? 0;
}

/**
 * Six donuts for the selected period. With no record every count is null
 * ("unavailable"); with a record, fields the backend omitted count as 0
 * (e.g. commTodayInactiveCount / commTodayNeverCount are absent for Today).
 */
export function buildDonuts(record: HesDashboardRecord | null, period: DatePeriodLabel): DonutViewModel[] {
  const suffix = getPeriodSuffix(period);
  return DONUT_CHARTS.map(({ title, prefix }) => ({
    title,
    prefix,
    segments: STATUSES.map((label) => ({
      label,
      count: record ? donutCount(record, prefix, suffix, label) : null,
    })),
  }));
}

/**
 * Top KPIs. ctc/htc (concentrators) are NOT added to CT/HT, and dcu is not
 * used for "Comm. Devices".
 */
export function buildKpis(record: HesDashboardRecord | null, period: DatePeriodLabel): KpiValues {
  if (!record) {
    return { total: null, singlePhase: null, threePhase: null, ht: null, ct: null, active: null, inactive: null, commDevices: null };
  }
  const s = getPeriodSuffix(period);
  const pick = (key: HesNumericKey): number | null => record[key] ?? null;
  return {
    total: pick('meters'),
    singlePhase: pick(`singlePhase${s}Meters`),
    threePhase: pick(`threePhase${s}Meters`),
    ht: pick(`ht${s}Meters`),
    ct: pick(`ct${s}Meters`),
    active: pick('active'),
    inactive: pick('inactive'),
    commDevices: pick(`comm${s}SuccessCount`),
  };
}

/**
 * Active Meters KPI = Communication Success + Failure + Never for the selected
 * period (everything except Inactive). Uses the same counts as the Communication
 * donut, so the card and the donut always agree. null when there is no data.
 */
export function buildActiveMeters(record: HesDashboardRecord | null, period: DatePeriodLabel): number | null {
  if (!record) return null;
  return buildDonuts(record, period)[0].segments.reduce(
    (sum, seg) => (seg.label === 'Inactive' ? sum : sum + (seg.count ?? 0)),
    0,
  );
}

// ─── "All Devices by Type" table ──────────────────────────────────────────────
/** devTypes fetched (one request each) to fill the table's Active / Inactive columns. */
export const TABLE_DEV_TYPES: HesDevType[] = ['All', 'Single Phase', 'Three Phase', 'HT Meter', 'CT Meter'];

/**
 * Rows for the "All Devices by Type" table.
 *  • Total    – `<type><Period>Meters` from the devType=All response (same fields as the KPI cards).
 *  • Active – Communication Success + Failure + Never for the selected period, taken from the
 *    devType=<type> response (same calculation as the Active Meters KPI, see buildActiveMeters).
 *  • Inactive – `inactive` of the devType=<type> response.
 * A missing source gives null ("—"), never a made-up number.
 */
/** Label of the summary row (the page styles this row differently). */
export const ALL_METERS_LABEL = 'All Meters';

export function buildDeviceTypeRows(
  records: Partial<Record<HesDevType, HesDashboardRecord | null>>,
  period: DatePeriodLabel,
): DeviceTypeRow[] {
  const s = getPeriodSuffix(period);
  const all = records.All ?? null;
  const num = (r: HesDashboardRecord | null | undefined, k: HesNumericKey): number | null => (r ? r[k] ?? null : null);
  const typed = (label: string, devType: HesDevType, base: 'singlePhase' | 'threePhase' | 'ht' | 'ct'): DeviceTypeRow => ({
    type: label,
    total: num(all, `${base}${s}Meters`),
    active: buildActiveMeters(records[devType] ?? null, period),
    inactive: num(records[devType], 'inactive'),
  });
  return [
    typed('Single Phase Meter', 'Single Phase', 'singlePhase'),
    typed('Three Phase Meter', 'Three Phase', 'threePhase'),
    typed('HT Meter', 'HT Meter', 'ht'),
    typed('CT Meter', 'CT Meter', 'ct'),
    // Summary row: devType=All response – same fields as the Total / Active / Inactive KPI cards.
    {
      type: ALL_METERS_LABEL,
      total: num(all, 'meters'),
      active: buildActiveMeters(all, period),
      inactive: num(all, 'inactive'),
    },
  ];
}