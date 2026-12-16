// ─── HES Dashboard – API & view-model types ───────────────────────────────────
// Endpoint: POST /api/v1/devices/getMetersCommCount

// ── Date period ───────────────────────────────────────────────────────────────
/** Values shown in the Day-wise dropdown (these are also the <option> values). */
export const DATE_PERIOD_LABELS = ['Today', 'Yesterday', 'Last Week', 'Last Month'] as const;
export type DatePeriodLabel = (typeof DATE_PERIOD_LABELS)[number];

/** Suffix used inside API field names, e.g. commLastWeekSuccessCount. */
export type DatePeriodSuffix = 'Today' | 'Yesterday' | 'LastWeek' | 'LastMonth';

// ── Meter / device type ───────────────────────────────────────────────────────
/** Values shown in the Meter Type dropdown (these are also the <option> values). */
export const METER_TYPE_LABELS = ['All', 'Single Phase', 'Three Phase', 'HT Meter', 'CT Meter'] as const;
export type MeterTypeLabel = (typeof METER_TYPE_LABELS)[number];

/**
 * `devType` values sent to the API.
 * Only 'All' is confirmed by the supplied sample. The other four are UNCONFIRMED
 * and must be verified against the backend (see METER_TYPE_TO_DEV_TYPE in the service).
 */
export type HesDevType = 'All' | 'Single Phase' | 'Three Phase' | 'HT Meter' | 'CT Meter';

// ── Request ───────────────────────────────────────────────────────────────────
export interface HesMetersCommCountRequest {
  levelValue: string;
  devType: HesDevType;
}

// ── Response field keys ───────────────────────────────────────────────────────
export type DonutPrefix = 'comm' | 'instant' | 'daily' | 'delta' | 'event' | 'billing';
export type DonutStatus = 'Success' | 'Failure' | 'Inactive' | 'Never';

/** e.g. "commTodaySuccessCount" */
export type DonutCountKey = `${DonutPrefix}${DatePeriodSuffix}${DonutStatus}Count`;

/** e.g. "singlePhaseTodayMeters" */
export type PeriodMeterKey = `${'singlePhase' | 'threePhase' | 'ct' | 'ht'}${DatePeriodSuffix}Meters`;

/** Concentrator counts (ctc/htc). Parsed but deliberately NOT merged into CT/HT KPIs. */
export type ConcentratorMeterKey = `${'ctc' | 'htc'}${DatePeriodSuffix}Meters`;

/** Period-independent counters used by the dashboard. */
export type StaticCountKey = 'meters' | 'active' | 'inactive' | 'never';

export type HesNumericKey = DonutCountKey | PeriodMeterKey | ConcentratorMeterKey | StaticCountKey;

/**
 * Sanitised record built by the service. Only whitelisted keys are kept
 * (the raw payload's apiKey and unused fields such as faulty/dt/feeder/
 * subDivision/subStation/dcu are dropped). A numeric key is `undefined`
 * when the backend omitted it or sent null / a non-number.
 */
export type HesDashboardRecord = {
  ownerName: string;
  devType: string;
  lastUpdatedTime?: string;
} & Partial<Record<HesNumericKey, number>>;

/** Raw envelope returned by the API (data is validated at runtime). */
export interface HesMetersCommCountResponse {
  result?: boolean;
  data?: unknown;
  message?: string;
}

export interface HesDashboardResult {
  /** null when the API succeeded but returned no rows. */
  record: HesDashboardRecord | null;
  message?: string;
}

// ── Errors ────────────────────────────────────────────────────────────────────
export type HesApiErrorCode =
  | 'NO_SESSION' // no access token in the existing session
  | 'SESSION_EXPIRED' // access token expired and the existing refresh failed / is unavailable
  | 'UNAUTHORIZED' // HES API still returned 401 after a successful refresh
  | 'FORBIDDEN' // HTTP 403
  | 'HTTP'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'API_FAILURE'
  | 'INVALID_RESPONSE';

// ── View models ───────────────────────────────────────────────────────────────
export interface DonutSegment {
  label: DonutStatus;
  /** null = data not available (loading / error / empty). */
  count: number | null;
}

export interface DonutViewModel {
  title: string;
  prefix: DonutPrefix;
  segments: DonutSegment[];
}

export interface KpiValues {
  total: number | null;
  singlePhase: number | null;
  threePhase: number | null;
  ht: number | null;
  ct: number | null;
  active: number | null;
  inactive: number | null;
  /** Comm. Devices KPI = comm<Period>SuccessCount. */
  commDevices: number | null;
}

export type DashboardStatus = 'loading' | 'success' | 'empty' | 'error';

// ── Device list (donut drill-down) ────────────────────────────────────────────
// POST /api/v1/devices/getCommCountDevicesList
/** `commandType` values of the device-list API (one per donut chart). */
export type DeviceListCommandType = 'LastComm' | 'Instant' | 'DailyLP' | 'DeltaLP' | 'Events' | 'Billing';

export interface HesDeviceListRequest {
  commandType: DeviceListCommandType;
  levelName: string;
  levelValue: string;
  /** yyyy-mm-dd */
  startDate: string;
  status: DonutStatus;
  meterType: HesDevType;
}

/** Parsed table: the API sends row "1" as the header and rows "2".."n" as data. */
export interface HesDeviceListTable {
  columns: string[];
  rows: (string | null)[][];
}

/** Selection made by clicking a donut segment / legend row. */
export interface DeviceListSelection {
  chartTitle: string;
  prefix: DonutPrefix;
  status: DonutStatus;
}

// ── "All Devices by Type" table ───────────────────────────────────────────────
export interface DeviceTypeRow {
  type: string;
  total: number | null;
  active: number | null;
  inactive: number | null;
}