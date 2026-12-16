
// ─── Meter Data Sections: Centralized API and Filter Configuration ──────────

import {
  DEFAULT_LEVEL_VALUE,
  OWNER_NAME_STORAGE_KEY,
  authedPost,
  parseDeviceListTable,
} from './hesDashboardService';

import { TokenStore } from '../../../shared/utils/api';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface MeterSection {
  id: string;
  title: string;

  endpoint: string;
  mfEndpoint?: string;
  dateFormat?: string;

  supportsDateFilter?: boolean;
  supportsCTPT?: boolean;
  supportsDevType?: boolean;
}

export type DevTypeChoice = '1P' | '3P' | 'CTPT';
export type LevelName = 'All' | 'METER';

export interface MeterQuery {
  devType: DevTypeChoice;
  levelName: LevelName;
  meterNo: string;
  from: string;
  to: string;
}

// ─── Common Defaults ────────────────────────────────────────────────────────

const DEFAULT_DATE_FORMAT = 'yyyy-MM-dd HH:mm';

// ================= NAME PLATE =================

const NAME_PLATE: Partial<MeterSection> = {
  endpoint: '/api/v1/devices/getNamePlate',
  supportsDateFilter: false,
  supportsCTPT: false,
  supportsDevType: false,
};

// ================= INSTANT =================

const INSTANT: Partial<MeterSection> = {
  endpoint: '/api/v1/instant/getUiInstantData',
  mfEndpoint: '/api/v1/instant/getUiInstantDataMF',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: true,
};

// ================= DAILY LP =================

const DAILY_LP: Partial<MeterSection> = {
  endpoint: '/api/v1/daily/getUiDailyLoadProfileData',
  mfEndpoint: '/api/v1/daily/getUiDailyLoadProfileDataMF',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: true,
};

// ================= BILLING HISTORY =================

const BILLING_HISTORY: Partial<MeterSection> = {
  endpoint: '/api/v1/billing/getUiBillingData',
  mfEndpoint: '/api/v1/billing/getUiBillingDataMF',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: true,
};

// ================= CURRENT BILL =================

const CURR_BILL: Partial<MeterSection> = {
  endpoint: '/api/v1/currbill/getUiBillingData',
  mfEndpoint: '/api/v1/billing/mfg/getUiBillingData',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: true,
};

// ================= DELTA LP =================

const DELTA_LP: Partial<MeterSection> = {
  endpoint: '/api/v1/delta/getUiLoadProfileData',
  mfEndpoint: '/api/v1/delta/mfg/getUiLoadProfileData',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: true,
};

// ================= MISSING LP =================

const MISSING_LP: Partial<MeterSection> = {
  endpoint: '/api/v1/lp/getUiLPMissingData',
  mfEndpoint: '/api/v1/lp/mfg/getUiLPMissingData',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: false,
};

// ================= EVENT DATA =================

const EVENT_DATA: Partial<MeterSection> = {
  endpoint: '/api/v1/events/getUiEventData',
  mfEndpoint: '/api/v1/event/mfg/getUiEventData',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: true,
};

// ================= EVENT DATA PUSH =================

const EVENT_DATA_PUSH: Partial<MeterSection> = {
  endpoint: '/api/v1/events/getEventDataPush',
  mfEndpoint: '/api/v1/events/mfg/getEventDataPush',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: true,
};

// ================= INSTANT PUSH DATA =================

const INSTANT_PUSH: Partial<MeterSection> = {
  endpoint: '/api/v1/instant/getInstantPushData',
  dateFormat: DEFAULT_DATE_FORMAT,
  supportsDateFilter: true,
  supportsCTPT: false,
  supportsDevType: false,
};

// ================= DEVICE STATUS =================

const DEVICE_STATUS: Partial<MeterSection> = {
  endpoint: '/api/v1/devices/status',
  supportsDateFilter: true,
  supportsCTPT: false,
  supportsDevType: false,
};

// ─── Meter Sections ─────────────────────────────────────────────────────────

export const METER_SECTIONS: MeterSection[] = [
  {
    id: 'name-plate',
    title: 'Name Plate',
    ...NAME_PLATE,
  } as MeterSection,

  {
    id: 'instant',
    title: 'Instant Data',
    ...INSTANT,
  } as MeterSection,

  {
    id: 'daily-lp',
    title: 'Daily Load Profile',
    ...DAILY_LP,
  } as MeterSection,

  {
    id: 'load-profile',
    title: 'Load Profile',
    ...DELTA_LP,
  } as MeterSection,

  {
    id: 'missing-lp',
    title: 'Missing LP Data',
    ...MISSING_LP,
  } as MeterSection,

  {
    id: 'current-billing',
    title: 'Current Billing',
    ...CURR_BILL,
  } as MeterSection,

  {
    id: 'billing',
    title: 'Billing History',
    ...BILLING_HISTORY,
  } as MeterSection,

  {
    id: 'events',
    title: 'Events Data',
    ...EVENT_DATA,
  } as MeterSection,

  {
    id: 'alarms',
    title: 'Alarm Data',
    ...EVENT_DATA_PUSH,
  } as MeterSection,

  {
    id: 'instant-push',
    title: 'Instant Data Push',
    ...INSTANT_PUSH,
  } as MeterSection,

  {
    id: 'meter-status',
    title: 'Meter Status',
    ...DEVICE_STATUS,
  } as MeterSection,
];

// ─── Owner Code ─────────────────────────────────────────────────────────────

/** levelValue for All = saved owner / tenant code / token owner. */

export function ownerCode(): string {
  try {
    const saved =
      localStorage.getItem(OWNER_NAME_STORAGE_KEY) ||
      localStorage.getItem('tenantCode');

    if (saved) return saved;

    const token = TokenStore.getAccess();

    if (!token) return DEFAULT_LEVEL_VALUE;

    const parts = token.split('.');

    if (!parts[1]) return DEFAULT_LEVEL_VALUE;

    const part = parts[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    const payload = JSON.parse(atob(part));

    return payload.owner || DEFAULT_LEVEL_VALUE;
  } catch {
    return DEFAULT_LEVEL_VALUE;
  }
}

// ─── Date Formatting ────────────────────────────────────────────────────────

function formatDate(value: string, format?: string): string {
  if (!value) {
    throw new Error('Date value is required.');
  }

  const dateFormat = format || DEFAULT_DATE_FORMAT;

  const [date, time = '00:00'] = value.split('T');

  const [yyyy, MM, dd] = date.split('-');
  const [HH, mm, ss = '00'] = time.split(':');

  const parts: Record<string, string> = {
    yyyy,
    MM,
    dd,
    HH,
    mm,
    ss,
  };

  return dateFormat.replace(
    /yyyy|MM|dd|HH|mm|ss/g,
    (token) => parts[token] ?? token,
  );
}

// ─── Fetch Meter Data ───────────────────────────────────────────────────────

export async function fetchMeterData(
  section: MeterSection,
  q: MeterQuery,
  signal?: AbortSignal,
) {
  const ctpt = q.devType === 'CTPT';

  // Validate CT/PT support.
  if (ctpt && section.supportsCTPT === false) {
    throw new Error(
      `${section.title} does not support CT/PT meter type.`,
    );
  }

  // Resolve endpoint.
  const endpoint = ctpt
    ? section.mfEndpoint
    : section.endpoint;

  if (!endpoint) {
    throw new Error(
      `API endpoint is not configured for ${section.title}.`,
    );
  }

  // Build base payload.
  const payload: Record<string, unknown> = {
    levelName: q.levelName,
    levelValue:
      q.levelName === 'METER'
        ? q.meterNo.trim()
        : ownerCode(),
  };

  // Add date fields only when supported.
  if (section.supportsDateFilter !== false) {
    if (!q.from || !q.to) {
      throw new Error(
        `Please select both From Date and To Date for ${section.title}.`,
      );
    }

    payload.startDate = formatDate(
      q.from,
      section.dateFormat,
    );

    payload.endDate = formatDate(
      q.to,
      section.dateFormat,
    );
  }

  // Add device type only when supported.
  if (section.supportsDevType !== false) {
    payload.devType = ctpt ? '3P' : q.devType;
  }

  // API request.
  const { data } = await authedPost(
    endpoint,
    payload,
    {
      signal,
      timeoutMs: 90_000,
    },
  );

  return parseDeviceListTable(data);
}
