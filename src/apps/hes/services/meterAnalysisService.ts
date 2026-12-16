// ─── Meter Analysis: meter profile + per-section data loaders ─────────────────
// Everything goes through the shared `authedPost` (session token, one refresh +
// retry on 401), exactly like the rest of the HES module. No token is stored here.
import { authedPost, parseDeviceListTable } from './hesDashboardService';
import {
  METER_SECTIONS,
  fetchMeterData,
  type DevTypeChoice,
  type MeterSection,
} from './meterDataService';
import { LOG_SECTIONS, fetchLogs, type LogSection } from './logsService';
import { toCoords } from './meterMapService';
import type { HesDeviceListTable } from '../types/hesDashboard.types';

// ── Meter profile (getDeviceList) ─────────────────────────────────────────────

const DEVICE_LIST_PATH = '/api/v1/devices/getDeviceList';

export interface MeterProfile {
  meterNo: string;
  /** Column name → cleaned value ("", "NA", "na" → ""). */
  fields: Record<string, string>;
  lat: number | null;
  lng: number | null;
}

const clean = (v: string | null | undefined): string => {
  const s = (v ?? '').trim();
  return s.toLowerCase() === 'na' ? '' : s;
};

/** Meter numbers are letters, digits and a few separators – reject anything else early. */
export const METER_NO_PATTERN = /^[A-Za-z0-9._-]{3,40}$/;

export async function fetchMeterProfile(meterNo: string, signal?: AbortSignal): Promise<MeterProfile> {
  const { data } = await authedPost(
    DEVICE_LIST_PATH,
    { levelName: 'METER', levelValue: meterNo },
    { signal, timeoutMs: 30_000 },
  );
  const table = parseDeviceListTable(data);
  if (!table.rows.length) throw new Error(`No meter found for "${meterNo}".`);

  const fields: Record<string, string> = {};
  table.columns.forEach((c, i) => { fields[c] = clean(table.rows[0][i]); });

  const [lat, lng] = toCoords(fields['Latitude'], fields['Longitude']);
  return { meterNo: fields['Meter S.No.'] || meterNo, fields, lat, lng };
}

/** "Single Phase" → 1P, everything else (Three Phase, CT, HT …) → 3P. */
export function devTypeOf(profile: MeterProfile): DevTypeChoice {
  const t = profile.fields['Meter Type'] ?? '';
  return /single|(^|\W)1\s*-?\s*(p|ph|phase)\b/i.test(t) ? '1P' : '3P';
}

/** `2026-07-28T13:27:15.000+00:00` → `28 Jul 2026, 18:57` (viewer's local time). */
export function fmtApiDate(v: string): string {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? v
    : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ── Date range (default: today 00:00 → now) ───────────────────────────────────

export interface DateRange { from: string; to: string }

const p2 = (n: number) => String(n).padStart(2, '0');
/** `datetime-local` value, e.g. 2026-12-14T09:30 */
export const toLocalInput = (d: Date) =>
  `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;

export function defaultRange(): DateRange {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
  return { from: toLocalInput(start), to: toLocalInput(now) };
}

export const RANGE_PRESETS: { label: string; make: () => DateRange }[] = [
  { label: 'Today', make: defaultRange },
  { label: 'Last 24 h', make: () => { const n = new Date(); return { from: toLocalInput(new Date(n.getTime() - 86400_000)), to: toLocalInput(n) }; } },
  { label: 'Last 7 days', make: () => { const n = new Date(); return { from: toLocalInput(new Date(n.getTime() - 7 * 86400_000)), to: toLocalInput(n) }; } },
  { label: 'Last 30 days', make: () => { const n = new Date(); return { from: toLocalInput(new Date(n.getTime() - 30 * 86400_000)), to: toLocalInput(n) }; } },
];

export function rangeError(r: DateRange): string {
  if (!r.from || !r.to) return 'Choose both From and To.';
  if (r.from > r.to) return 'From must be earlier than To.';
  return '';
}

// ── Data sections shown on the page ───────────────────────────────────────────

export interface AnalysisTab {
  section: MeterSection;
  icon: string;
  /** One plain-language line: what this data tells you. */
  desc: string;
  /** Few rows (bills) read better as bars than as a line. */
  preferBars?: boolean;
}

const TAB_META: Record<string, Omit<AnalysisTab, 'section'>> = {
  'name-plate': { icon: 'ti-id-badge-2', desc: 'Fixed identity and configuration details stored inside the meter.' },
  'instant': { icon: 'ti-bolt', desc: 'Readings captured at a moment in time – voltage, current, power, power factor and energy.' },
  'daily-lp': { icon: 'ti-calendar-stats', desc: 'Day-wise load profile: how much energy was recorded each day.' },
  'load-profile': { icon: 'ti-chart-line', desc: 'Interval-by-interval consumption – shows how the load behaves through the day.' },
  'missing-lp': { icon: 'ti-chart-dots-3', desc: 'Intervals the meter did not report. Many gaps mean communication or meter problems.' },
  'current-billing': { icon: 'ti-receipt', desc: 'Billing registers for the running month, up to now.', preferBars: true },
  'billing': { icon: 'ti-file-invoice', desc: 'Month-end billing snapshots – compare consumption and demand month to month.', preferBars: true },
  'events': { icon: 'ti-alert-circle', desc: 'Events recorded by the meter: tamper, power fail/restore, voltage and current events.' },
  'alarms': { icon: 'ti-bell-ringing', desc: 'Alarms pushed by the meter as they happened.' },
  'instant-push': { icon: 'ti-arrow-bar-to-down', desc: 'Instant readings the meter pushed to the HES on its own schedule.' },
  'meter-status': { icon: 'ti-heartbeat', desc: 'Communication status of the meter.' },
};

export const ANALYSIS_TABS: AnalysisTab[] = METER_SECTIONS.map((section) => ({
  section,
  icon: TAB_META[section.id]?.icon ?? 'ti-table',
  desc: TAB_META[section.id]?.desc ?? '',
  preferBars: TAB_META[section.id]?.preferBars,
}));

export const DEFAULT_ANALYSIS_TAB = 'instant';

export const LOG_TABS: LogSection[] = LOG_SECTIONS;

// ── Loaders (called only when the user opens that tab) ────────────────────────

export function loadSectionData(
  section: MeterSection,
  meterNo: string,
  devType: DevTypeChoice,
  range: DateRange,
  signal: AbortSignal,
): Promise<HesDeviceListTable> {
  return fetchMeterData(
    section,
    { levelName: 'METER', meterNo, devType, from: range.from, to: range.to },
    signal,
  );
}

export function loadLogData(
  section: LogSection,
  meterNo: string,
  range: DateRange,
  signal: AbortSignal,
): Promise<HesDeviceListTable> {
  return fetchLogs(section, { levelName: 'METER', meterNo, from: range.from, to: range.to }, signal);
}
