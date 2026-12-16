// ─── Analysis engine ──────────────────────────────────────────────────────────
// Turns any HES table ({ columns, rows }) into things a chart can draw.
// The meter-data and log APIs return different columns, so nothing here is
// hard-wired to one API: columns are classified by their NAME and VALUES
// (time / number / text), numbers are grouped by what they measure
// (energy, voltage, current…), and text columns with few distinct values
// become "count by …" charts.
import type { HesDeviceListTable } from '../types/hesDashboard.types';

// ── Time helpers ──────────────────────────────────────────────────────────────

/** Parses `2026-12-14 10:30[:ss]`, `14-12-2026 10:30`, `2026-12` … as LOCAL time. */
export function parseTs(raw: string | null | undefined): number | null {
  const t = (raw ?? '').trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
  m = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
  m = t.match(/^(\d{4})-(\d{2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, 1).getTime();
  // A bare number must not be mistaken for a date.
  if (/^-?\d+(\.\d+)?$/.test(t)) return null;
  const p = Date.parse(t);
  return Number.isFinite(p) ? p : null;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => String(n).padStart(2, '0');

export function fmtTs(ts: number): string {
  const d = new Date(ts);
  return `${p2(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** Short axis label – clock time for short ranges, date for long ones. */
export function fmtTick(ts: number, spanMs: number): string {
  const d = new Date(ts);
  if (spanMs <= 36 * 3600_000) return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  if (spanMs <= 5 * 86400_000) return `${p2(d.getDate())} ${MON[d.getMonth()]} ${p2(d.getHours())}:00`;
  return `${p2(d.getDate())} ${MON[d.getMonth()]}`;
}

export function fmtNum(n: number): string {
  const a = Math.abs(n);
  if (a >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  if (a >= 100) return String(Number(n.toFixed(1)));
  if (a >= 10) return String(Number(n.toFixed(2)));
  return String(Number(n.toFixed(3)));
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type CatKey = 'energy' | 'power' | 'voltage' | 'current' | 'pf' | 'freq' | 'other';

interface CatDef { key: CatKey; title: string; hint: string; test: RegExp | null }

/** Order matters: first match wins (so "Power Factor" is not taken as Power). */
const CATS: CatDef[] = [
  { key: 'pf', title: 'Power Factor', test: /\bpf\b|power[\s_-]*factor|cos\s*(phi|φ)/i,
    hint: 'How efficiently power is used. Closer to 1.0 is better; below 0.85 is usually considered poor.' },
  { key: 'freq', title: 'Frequency', test: /freq|\bhz\b/i,
    hint: 'Grid frequency. It should stay very close to 50 Hz.' },
  { key: 'energy', title: 'Energy', test: /kwh|kvah|kvarh|\bwh\b|energy|consumption|cumulative/i,
    hint: 'Energy used or exported over time. A steadily rising line means the meter register is accumulating consumption.' },
  { key: 'voltage', title: 'Voltage', test: /volt|\bv[ryb]n?\b|\bv[123]\b|\(v\)/i,
    hint: 'Supply voltage on each phase. Single-phase supply is nominally 230 V (±10% is the usual allowed band).' },
  { key: 'current', title: 'Current', test: /curr|\bi[ryb]\b|\bi[123]\b|\bamp|\(a\)/i,
    hint: 'Current drawn by the consumer. Peaks show when load is highest.' },
  { key: 'power', title: 'Power & Demand', test: /\bkw\b|\bkva\b|\bkvar\b|\bw\b|power|demand|\bmd\b|load|watt/i,
    hint: 'How much power is being drawn at a moment (kW / kVA). Demand is the highest average draw in an interval.' },
  { key: 'other', title: 'Other readings', test: null, hint: 'Remaining numeric values returned by the API.' },
];
const CAT_ORDER = CATS.map((c) => c.key);
const catOf = (name: string): CatDef => CATS.find((c) => c.test?.test(name)) ?? CATS[CATS.length - 1];

export interface SeriesData { name: string; ys: (number | null)[]; color: string }

export interface TrendGroup {
  key: CatKey;
  title: string;
  hint: string;
  series: SeriesData[];
  /** Plain-language observations for non-engineers. */
  notes: { tone: 'ok' | 'warn' | 'info'; text: string }[];
}

export interface Kpi { name: string; cat: CatKey; latest: number; min: number; max: number; avg: number }

export interface CategoryChart {
  column: string;
  total: number;
  items: { label: string; count: number }[];
}

export interface Analysis {
  rows: number;
  timeCol: string | null;
  /** x value per plotted row (timestamps, or 0…n-1 when there is no time column). */
  xs: number[];
  /** Text labels for the x axis when there is no time column (e.g. bill month). */
  xLabels: string[] | null;
  spanMs: number;
  from: number | null;
  to: number | null;
  kpis: Kpi[];
  groups: TrendGroup[];
  categories: CategoryChart[];
  /** Row counts per hour/day – shown for event-style data without numeric trends. */
  timeline: { xs: number[]; counts: number[]; unit: 'hour' | 'day' } | null;
}

export const PALETTE = ['#2563eb', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#0ea5e9', '#ec4899', '#84cc16'];

// ── Column classification ─────────────────────────────────────────────────────

const ID_LIKE = /meter|serial|s\.?\s?no|consumer|phone|mobile|\bid\b|imei|\bip\b|ipv|address|crn|version|firmware|sim/i;
const TIME_NAME = /date|time|stamp|month|period|\bat\b|\bdt\b/i;
const CAT_NAME_PREF = /status|severity|result|state|event|alarm|type|name|desc|command|code|reason|source/i;

const isNumeric = (v: string) => v.trim() !== '' && Number.isFinite(Number(v));

function downsampleIdx(n: number, max: number): number[] {
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  for (let i = 0; i < max; i++) out.push(Math.round((i * (n - 1)) / (max - 1)));
  return out;
}

const MAX_POINTS = 500;

// ── Main ──────────────────────────────────────────────────────────────────────

export function analyze(table: HesDeviceListTable): Analysis {
  const { columns, rows } = table;
  const n = rows.length;
  const empty: Analysis = {
    rows: n, timeCol: null, xs: [], xLabels: null, spanMs: 0, from: null, to: null,
    kpis: [], groups: [], categories: [], timeline: null,
  };
  if (!n || !columns.length) return empty;

  const colVals = (j: number) => rows.map((r) => (r[j] ?? '').trim());

  // 1. time column – by name, confirmed by values
  let timeIdx = -1;
  let times: (number | null)[] = [];
  for (let j = 0; j < columns.length && timeIdx < 0; j++) {
    if (!TIME_NAME.test(columns[j])) continue;
    const vals = colVals(j);
    const filled = vals.filter(Boolean);
    if (!filled.length) continue;
    const parsed = vals.map(parseTs);
    if (parsed.filter((x) => x != null).length >= filled.length * 0.7) {
      timeIdx = j;
      times = parsed;
    }
  }

  // 2. numeric / text columns
  const numCols: { name: string; idx: number; vals: (number | null)[]; cat: CatDef }[] = [];
  const textCols: { name: string; idx: number; vals: string[] }[] = [];
  columns.forEach((name, j) => {
    if (j === timeIdx) return;
    const vals = colVals(j);
    const filled = vals.filter(Boolean);
    if (!filled.length) return;
    const numeric = filled.filter(isNumeric).length >= filled.length * 0.7;
    if (numeric && !ID_LIKE.test(name) && !/status|code|command/i.test(name)) {
      numCols.push({ name, idx: j, vals: vals.map((v) => (isNumeric(v) ? Number(v) : null)), cat: catOf(name) });
    } else {
      textCols.push({ name, idx: j, vals });
    }
  });

  // 3. row order (oldest → newest) and plotted rows
  let order = Array.from({ length: n }, (_, i) => i);
  if (timeIdx >= 0) {
    order = order.filter((i) => times[i] != null).sort((a, b) => (times[a] as number) - (times[b] as number));
  }
  const plotted = downsampleIdx(order.length, MAX_POINTS).map((k) => order[k]);
  const xs = plotted.map((i, k) => (timeIdx >= 0 ? (times[i] as number) : k));

  let xLabels: string[] | null = null;
  if (timeIdx < 0) {
    const lab = textCols.find((c) => new Set(c.vals).size >= n * 0.8);
    xLabels = lab ? plotted.map((i) => lab.vals[i] || String(i + 1)) : null;
  }

  const from = timeIdx >= 0 && order.length ? (times[order[0]] as number) : null;
  const to = timeIdx >= 0 && order.length ? (times[order[order.length - 1]] as number) : null;
  const spanMs = from != null && to != null ? to - from : 0;

  // 4. numeric stats – skip columns that never change when there is a trend to show
  const stat = (c: (typeof numCols)[number]) => {
    const ys = order.map((i) => c.vals[i]).filter((v): v is number => v != null);
    if (!ys.length) return null;
    const min = Math.min(...ys);
    const max = Math.max(...ys);
    return { ys, min, max, avg: ys.reduce((a, b) => a + b, 0) / ys.length, latest: ys[ys.length - 1] };
  };
  const stats = numCols.map((c) => ({ c, s: stat(c) })).filter((x) => x.s) as {
    c: (typeof numCols)[number];
    s: NonNullable<ReturnType<typeof stat>>;
  }[];
  const varying = stats.filter(({ s }) => s.min !== s.max);
  const plot = n > 1 ? varying : stats;

  // 5. KPI cards – energy first, then power, voltage…
  const kpiPool = (varying.length ? varying : stats)
    .filter(({ c }) => n > 1 || c.cat.key !== 'other') // one-row tables (e.g. name plate) read better as key/value
    .slice()
    .sort((a, b) => CAT_ORDER.indexOf(a.c.cat.key) - CAT_ORDER.indexOf(b.c.cat.key));
  const kpis: Kpi[] = kpiPool.slice(0, 8).map(({ c, s }) => ({
    name: c.name, cat: c.cat.key, latest: s.latest, min: s.min, max: s.max, avg: s.avg,
  }));

  // 6. trend groups (only when there is more than one point to draw)
  const groups: TrendGroup[] = [];
  if (plotted.length > 1) {
    CATS.forEach((cat) => {
      const members = plot.filter(({ c }) => c.cat.key === cat.key).slice(0, 8);
      if (!members.length) return;
      const series: SeriesData[] = members.map(({ c }, k) => ({
        name: c.name,
        ys: plotted.map((i) => c.vals[i]),
        color: PALETTE[k % PALETTE.length],
      }));
      groups.push({
        key: cat.key,
        title: cat.title,
        hint: cat.hint,
        series,
        notes: members.flatMap(({ c, s }) => notesFor(cat.key, c.name, s, order, c.vals, times, timeIdx >= 0)),
      });
    });
  }

  // 7. "count by …" charts for low-cardinality text columns
  const categories: CategoryChart[] = textCols
    .map((c) => {
      const counts = new Map<string, number>();
      c.vals.forEach((v) => counts.set(v || '—', (counts.get(v || '—') ?? 0) + 1));
      return { c, counts };
    })
    .filter(({ c, counts }) => !ID_LIKE.test(c.name) && counts.size >= 2 && counts.size <= 40 && counts.size <= Math.max(2, n * 0.6))
    .sort((a, b) => {
      const pa = CAT_NAME_PREF.test(a.c.name) ? 0 : 1;
      const pb = CAT_NAME_PREF.test(b.c.name) ? 0 : 1;
      return pa - pb || a.counts.size - b.counts.size;
    })
    .slice(0, 2)
    .map(({ c, counts }) => {
      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
      const top = sorted.slice(0, 8).map(([label, count]) => ({ label, count }));
      const rest = sorted.slice(8).reduce((a, [, k]) => a + k, 0);
      if (rest) top.push({ label: 'Other', count: rest });
      return { column: c.name, total: n, items: top };
    });

  // 8. timeline of record counts (events / logs / missing intervals)
  let timeline: Analysis['timeline'] = null;
  if (timeIdx >= 0 && !groups.length && order.length >= 1) {
    const unit: 'hour' | 'day' = spanMs <= 3 * 86400_000 ? 'hour' : 'day';
    const step = unit === 'hour' ? 3600_000 : 86400_000;
    const bucket = (ts: number) => {
      const d = new Date(ts);
      return unit === 'hour'
        ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()).getTime()
        : new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    };
    const start = bucket(from as number);
    const end = bucket(to as number);
    const total = Math.floor((end - start) / step) + 1;
    if (total <= 400) {
      const counts = new Array(total).fill(0);
      order.forEach((i) => { counts[Math.round((bucket(times[i] as number) - start) / step)] += 1; });
      timeline = { xs: counts.map((_, k) => start + k * step), counts, unit };
    }
  }

  return { rows: n, timeCol: timeIdx >= 0 ? columns[timeIdx] : null, xs, xLabels, spanMs, from, to, kpis, groups, categories, timeline };
}

// ── Plain-language notes ──────────────────────────────────────────────────────

function notesFor(
  cat: CatKey,
  name: string,
  s: { min: number; max: number; avg: number; ys: number[] },
  order: number[],
  vals: (number | null)[],
  times: (number | null)[],
  hasTime: boolean,
): { tone: 'ok' | 'warn' | 'info'; text: string }[] {
  const at = (v: number) => {
    if (!hasTime) return '';
    const i = order.find((k) => vals[k] === v);
    return i != null && times[i] != null ? ` at ${fmtTs(times[i] as number)}` : '';
  };
  switch (cat) {
    case 'voltage':
      // Only judge low-voltage supply; HT meters report kV-scale values.
      if (s.avg < 150 || s.avg > 300) return [];
      return s.min < 207 || s.max > 253
        ? [{ tone: 'warn', text: `${name}: reached ${fmtNum(s.min)}–${fmtNum(s.max)} V, outside the usual 207–253 V band.` }]
        : [{ tone: 'ok', text: `${name}: stable, ${fmtNum(s.min)}–${fmtNum(s.max)} V (inside the usual 207–253 V band).` }];
    case 'pf':
      if (Math.abs(s.avg) > 1.05) return [];
      return s.avg < 0.85
        ? [{ tone: 'warn', text: `${name}: average ${fmtNum(s.avg)} is low – reactive power is wasting capacity.` }]
        : [{ tone: 'ok', text: `${name}: average ${fmtNum(s.avg)} is healthy.` }];
    case 'freq':
      if (s.avg < 40 || s.avg > 70) return [];
      return s.min < 49.5 || s.max > 50.5
        ? [{ tone: 'warn', text: `${name}: ranged ${fmtNum(s.min)}–${fmtNum(s.max)} Hz, outside 49.5–50.5 Hz.` }]
        : [{ tone: 'ok', text: `${name}: steady near 50 Hz.` }];
    case 'energy': {
      let rising = 0;
      for (let i = 1; i < s.ys.length; i++) if (s.ys[i] >= s.ys[i - 1]) rising += 1;
      if (s.ys.length >= 3 && rising >= (s.ys.length - 1) * 0.95) {
        return [{ tone: 'info', text: `${name}: running register – grew by ${fmtNum(s.ys[s.ys.length - 1] - s.ys[0])} over this period.` }];
      }
      return [{ tone: 'info', text: `${name}: peak ${fmtNum(s.max)}${at(s.max)}, average ${fmtNum(s.avg)}.` }];
    }
    case 'power':
    case 'current':
      return [{ tone: 'info', text: `${name}: peak ${fmtNum(s.max)}${at(s.max)}, average ${fmtNum(s.avg)}.` }];
    default:
      return [];
  }
}
