// ─── Streaming loader for very large HES table responses (millions of rows) ───
// Used by Logs and Meters. Knows nothing about either – callers pass url + payload.
//
// The response body is read chunk by chunk and rows are extracted as soon as
// they arrive, so the table fills while the download is still running. The
// whole body is NEVER held as one string and never JSON.parse()d at once.
//
//  • At most MAX_TABLE_ROWS rows are kept in memory (the browser cannot hold
//    10M+ rows). When the limit is reached the download is cancelled and the
//    UI tells the user to narrow the date range / pick a meter.
//  • The user can press Stop at any time and keep the rows received so far.
import { authedPost } from './hesDashboardService';
import type { HesDeviceListTable } from '../types/hesDashboard.types';

/** Maximum rows kept in the browser. Raise/lower to suit the machines in use. */
export const MAX_TABLE_ROWS = 200_000;

export type PartialReason = 'limit' | 'stopped' | null;

export interface TableProgress {
  table: HesDeviceListTable;
  megabytes: number;
}

export interface TableResult extends TableProgress {
  /** Why the table holds fewer rows than the server returned (null = complete). */
  partial: PartialReason;
}

/** A cell can be text, a number, null, or an object (e.g. Profile Read "Command Name"). */
export function cellText(v: unknown): string | null {
  if (v == null) return null;
  if (Array.isArray(v)) return v.map((x) => cellText(x) ?? '').join(', ');
  if (typeof v === 'object') {
    return Object.entries(v as Record<string, unknown>)
      .map(([k, val]) => `${k}: ${cellText(val) ?? '—'}`)
      .join(', ');
  }
  return String(v);
}

/**
 * `data: [ { "1": [headers], "2": [row], "3": [row], … } ]`
 * Same shape as the meter-data tables, but cells may be objects.
 */
export function parseTable(data: unknown[]): HesDeviceListTable {
  let columns: string[] = [];
  const rows: (string | null)[][] = [];

  for (const block of data) {
    if (!block || typeof block !== 'object' || Array.isArray(block)) continue;
    const obj = block as Record<string, unknown>;

    if (!columns.length && Array.isArray(obj['1'])) {
      columns = (obj['1'] as unknown[]).map((h) => (h == null ? '' : String(h)));
    }
    if (!columns.length) continue;

    Object.keys(obj)
      .filter((k) => k !== '1' && /^\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b))
      .forEach((k) => {
        const r = obj[k];
        if (Array.isArray(r)) rows.push(columns.map((_, i) => cellText(r[i])));
      });
  }
  return { columns, rows };
}

interface Streamed {
  columns: string[];
  rows: (string | null)[][];
  bytes: number;
  partial: PartialReason;
  ok: boolean;
  message?: string;
  sawEnvelope: boolean;
}

const RAW_LIMIT = 20_000_000; // chars kept for the fallback parser
const LOOKBACK = 40; // enough to find the `"123":` key in front of a row

async function readTableStream(
  res: Response,
  onProgress: (p: TableProgress) => void,
  signal: AbortSignal | undefined,
  stop: AbortSignal | undefined,
): Promise<Streamed> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();

  let columns: string[] = [];
  const rows: (string | null)[][] = [];
  let bytes = 0;
  let lastUpdate = 0;
  let partial: PartialReason = null;
  let head = '';
  let tail = '';
  let raw = ''; // kept only until the first header row is found (fallback parsing)
  let rawOk = true;

  // JSON scanner state (kept between chunks)
  let inStr = false;
  let esc = false;
  let depth = 0; // {1 data:[2 {3 "n":[4 …  → rows are the arrays opened at depth 3
  let inRow = false;
  let key = '';
  let carry = '';

  // Stop must work even while the server is silent (read() would otherwise wait).
  stop?.addEventListener('abort', () => {
    partial ??= 'stopped';
    reader.cancel().catch(() => undefined);
  }, { once: true });

  try {
    outer: for (;;) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (stop?.aborted) { partial = 'stopped'; break; }

      const { done, value } = await reader.read();
      if (done) break;

      bytes += value.byteLength;
      const chunk = decoder.decode(value, { stream: true });
      if (head.length < 4096) head += chunk.slice(0, 4096 - head.length);
      tail = (tail + chunk).slice(-1024);
      if (rawOk && !columns.length) {
        raw += chunk;
        if (raw.length > RAW_LIMIT) { raw = ''; rawOk = false; }
      } else if (raw) raw = '';

      const text = carry + chunk;
      const n = text.length;
      let rowStart = inRow ? 0 : -1;

      for (let i = carry.length; i < n; i++) {
        const c = text.charCodeAt(i);
        if (inStr) {
          if (esc) esc = false;
          else if (c === 92) esc = true;
          else if (c === 34) inStr = false;
          continue;
        }
        if (c === 34) { inStr = true; continue; }

        if (c === 123 || c === 91) {
          if (c === 91 && depth === 3) {
            rowStart = i;
            inRow = true;
            const m = /"(\d+)"\s*:\s*$/.exec(text.slice(Math.max(0, i - LOOKBACK), i));
            key = m ? m[1] : '';
          }
          depth++;
        } else if (c === 125 || c === 93) {
          depth--;
          if (c === 93 && depth === 3 && inRow) {
            inRow = false;
            let arr: unknown;
            try { arr = JSON.parse(text.slice(rowStart, i + 1)); } catch { arr = null; }
            rowStart = -1;
            if (!Array.isArray(arr)) continue;

            if (key === '1') {
              columns = arr.map((h) => (h == null ? '' : String(h)));
            } else {
              rows.push(columns.length ? columns.map((_, k) => cellText(arr[k])) : arr.map(cellText));
              if (rows.length >= MAX_TABLE_ROWS) { partial = 'limit'; break outer; }
            }
          }
        }
      }

      // Keep only what the next chunk needs: the unfinished row, or the key lookback.
      carry = inRow ? text.slice(rowStart) : text.slice(-LOOKBACK);

      // Refresh the screen every ~½ s (every 1.5 s once the table is big).
      const gap = rows.length > 50_000 ? 1500 : 500;
      if (columns.length && rows.length && Date.now() - lastUpdate > gap) {
        lastUpdate = Date.now();
        onProgress({ table: { columns, rows: rows.slice() }, megabytes: bytes / 1048576 });
        await new Promise((r) => setTimeout(r)); // let React paint
      }
    }
  } finally {
    try { await reader.cancel(); } catch { /* already closed */ }
  }

  // Fallback: no `"1": [headers]` table found → try `data: [ {col: value, …}, … ]`.
  if (!columns.length && raw) {
    try {
      const body: any = JSON.parse(raw);
      const list: unknown[] = Array.isArray(body?.data) ? body.data : [];
      const t = parseTable(list);
      if (t.columns.length) {
        columns = t.columns;
        rows.push(...t.rows);
      } else if (list.length && list.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
        const objs = list as Record<string, unknown>[];
        columns = [...new Set(objs.flatMap((o) => Object.keys(o)))];
        for (const o of objs.slice(0, MAX_TABLE_ROWS)) rows.push(columns.map((c) => cellText(o[c])));
        if (objs.length > MAX_TABLE_ROWS) partial = 'limit';
      }
    } catch { /* not JSON – handled below as an unexpected response */ }
  }

  const meta = head + tail;
  return {
    columns,
    rows,
    bytes,
    partial,
    ok: !/"result"\s*:\s*false/.test(meta),
    message: /"message"\s*:\s*"([^"]*)"/.exec(meta)?.[1],
    sawEnvelope: /"result"\s*:/.test(meta),
  };
}

/**
 * Streams any HES table API (`data: [ {"1": [headers], "2": [row], …} ]`).
 * @param signal abort = cancel everything (leaving the page / new Fetch)
 * @param stop   abort = stop downloading but KEEP the rows received so far
 */
export async function fetchTableStream(
  url: string,
  payload: unknown,
  opts: { signal?: AbortSignal; stop?: AbortSignal; onProgress: (p: TableProgress) => void },
): Promise<TableResult> {
  let streamed: Streamed | null = null;

  await authedPost(
    url,
    payload,
    { signal: opts.signal, timeoutMs: 90_000 },
    Array.isArray,
    async (res) => {
      if (!res.body) {
        // Very old browsers: no streaming, fall back to a normal read.
        const body: any = await res.json();
        const t = parseTable(Array.isArray(body?.data) ? body.data : []);
        streamed = { ...t, bytes: 0, partial: null, ok: body?.result !== false, message: body?.message, sawEnvelope: true };
      } else {
        streamed = await readTableStream(res, opts.onProgress, opts.signal, opts.stop);
      }
      const s = streamed!;
      if (!s.sawEnvelope && !s.columns.length) {
        return { result: undefined, message: 'bad' }; // → "unexpected response" from authedPost
      }
      return { result: s.ok, message: s.message, data: [] };
    },
  );

  const s = streamed as Streamed | null;
  if (!s) throw new Error('The server sent an unexpected response.');
  return {
    table: { columns: s.columns, rows: s.rows },
    megabytes: s.bytes / 1048576,
    partial: s.partial,
  };
}
