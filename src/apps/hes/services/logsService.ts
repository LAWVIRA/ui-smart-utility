// ─── Logs section: endpoints, request builder and response parser ─────────────
import { authedPost } from './hesDashboardService';
import { ownerCode } from './meterDataService';
import { parseTable as parseLogTable } from './tableStream';
import type { HesDeviceListTable } from '../types/hesDashboard.types';

// ─── Types ────────────────────────────────────────────────────────────────────

export type LogLevel = 'All' | 'METER';

export interface LogQuery {
  levelName: LogLevel;
  meterNo: string;
  /** `datetime-local` value, e.g. 2026-12-14T00:00 */
  from: string;
  to: string;
}

export interface LogSection {
  /** Route segment: /hes/logs/<id> */
  id: string;
  title: string;
  desc: string;
  icon: string;
  /** Full URL – the logs APIs live on different ports. */
  url: string;
}

// ─── Endpoints ────────────────────────────────────────────────────────────────

const CFG = 'https://hesapi.mizopower.com:6011/api/v1/cfg';

export const LOG_SECTIONS: LogSection[] = [
  {
    id: 'profile-read',
    title: 'Profile Read',
    desc: 'Scheduled and on-demand profile read commands',
    icon: 'ti-chart-line',
    url: 'https://hesapi.mizopower.com:8082/api/v1/devices/cmd/getProfileRead',
  },
  {
    id: 'config-read',
    title: 'Config Read',
    desc: 'Meter configuration read commands',
    icon: 'ti-settings',
    url: `${CFG}/getConfigReadLogs`,
  },
  {
    id: 'config-write',
    title: 'Config Write',
    desc: 'Meter configuration write and update commands',
    icon: 'ti-edit',
    url: `${CFG}/getConfigWriteLogs`,
  },
  {
    id: 'fota',
    title: 'Firmware Logs',
    desc: 'Firmware over-the-air (FOTA) update commands',
    icon: 'ti-cloud-upload',
    url: `${CFG}/getFirmwareLogs`,
  },
  {
    id: 'ping',
    title: 'Ping Logs',
    desc: 'Device ping commands and their results',
    icon: 'ti-activity',
    url: `${CFG}/getDevicePingLogs`,
  },
  {
    id: 'device-push',
    title: 'HES Device Push',
    desc: 'Data pushed by devices to the HES (WFM push logs)',
    icon: 'ti-arrow-bar-to-down',
    url: 'https://hesapi.mizopower.com:6011/api/wfm/getWfmPushDatadatewise',
  },
];

export const DEFAULT_LOG_ID = LOG_SECTIONS[0].id;

// ─── Request ──────────────────────────────────────────────────────────────────

/** `2026-12-14T09:30` → `2026-12-14 09:30` (the format every logs API expects). */
function apiDate(value: string, label: string): string {
  if (!value) throw new Error(`Please select the ${label} date.`);
  return value.replace('T', ' ').slice(0, 16);
}

export function buildLogPayload(q: LogQuery) {
  const meter = q.meterNo.trim();
  if (q.levelName === 'METER' && !meter) throw new Error('Enter a meter number.');
  return {
    levelName: q.levelName,
    // All → owner / tenant code, METER → the meter number typed by the user.
    levelValue: q.levelName === 'METER' ? meter : ownerCode(),
    startDate: apiDate(q.from, 'start'),
    endDate: apiDate(q.to, 'end'),
  };
}

// ─── Response parsing ─────────────────────────────────────────────────────────

// Parsing helpers are shared with Meters (see tableStream.ts).
export { cellText, parseTable as parseLogTable } from './tableStream';

// ─── Fetch ────────────────────────────────────────────────────────────────────

export async function fetchLogs(
  section: LogSection,
  q: LogQuery,
  signal?: AbortSignal,
): Promise<HesDeviceListTable> {
  const { data } = await authedPost(section.url, buildLogPayload(q), {
    signal,
    timeoutMs: 90_000,
  });
  return parseLogTable(data);
}
