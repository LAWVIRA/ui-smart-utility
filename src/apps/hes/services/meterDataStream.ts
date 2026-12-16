
// ─── Progressive Meter Data loading ───
// Supports sections with and without date filters.

import { authedPost, parseDeviceListTable } from './hesDashboardService';
import { ownerCode, type MeterQuery, type MeterSection } from './meterDataService';
import type { HesDeviceListTable } from '../types/hesDashboard.types';

export interface Progress {
  table: HesDeviceListTable;
  megabytes: number;
}

/** One complete row: "12": ["a", null, 3] */
const VALUE = String.raw`(?:"(?:[^"\\]|\\.)*"|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)`;
const ROW = String.raw`"(\d+)"\s*:\s*(\[\s*(?:${VALUE}(?:\s*,\s*${VALUE})*)?\s*\])`;

const DEFAULT_DATE_FORMAT = 'yyyy-MM-dd HH:mm';

async function readWithProgress(
  res: Response,
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
): Promise<unknown> {
  if (!res.body) return res.json();

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  const rows: (string | null)[][] = [];

  let columns: string[] = [];
  let pending = '';
  let bytes = 0;
  let lastUpdate = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();

      if (signal?.aborted) {
        await reader.cancel();
        throw new DOMException('Aborted', 'AbortError');
      }

      if (done) break;

      bytes += value.byteLength;

      const text = decoder.decode(value, { stream: true });
      chunks.push(text);
      pending += text;

      const pattern = new RegExp(ROW, 'g');
      let used = 0;

      for (let m = pattern.exec(pending); m; m = pattern.exec(pending)) {
        const cells = (JSON.parse(m[2]) as unknown[]).map(
          (c) => (c == null ? null : String(c)),
        );

        if (m[1] === '1') {
          columns = cells.map((c) => c ?? '');
        } else {
          rows.push(cells);
        }

        used = pattern.lastIndex;
      }

      pending = pending.slice(used);

      // Refresh the screen at most twice a second.
      if (columns.length && rows.length && Date.now() - lastUpdate > 500) {
        lastUpdate = Date.now();

        onProgress({
          table: {
            columns,
            rows: rows.slice(),
          },
          megabytes: bytes / 1048576,
        });

        await new Promise((resolve) => setTimeout(resolve));
      }
    }

    chunks.push(decoder.decode());

    return JSON.parse(chunks.join(''));
  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancellation errors.
    }

    throw error;
  }
}

function formatDate(value: string, format?: string): string {
  if (!value) {
    throw new Error('Date value is required for this meter section.');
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

export async function fetchMeterDataProgressive(
  section: MeterSection,
  q: MeterQuery,
  signal: AbortSignal,
  onProgress: (p: Progress) => void,
): Promise<HesDeviceListTable> {
  const ctpt = q.devType === 'CTPT';

  // Validate CTPT support and resolve the correct endpoint.
  if (ctpt && section.supportsCTPT === false) {
    throw new Error(`${section.title} does not support CT/PT meters.`);
  }

  const endpoint = ctpt ? section.mfEndpoint : section.endpoint;

  if (!endpoint) {
    throw new Error(`API endpoint is not configured for ${section.title}.`);
  }

  // Base payload.
  const payload: Record<string, unknown> = {
    levelName: q.levelName,
    levelValue:
      q.levelName === 'METER'
        ? q.meterNo.trim()
        : ownerCode(),
  };

  // Add date fields only for sections that support date filtering.
  if (section.supportsDateFilter !== false) {
    if (!q.from || !q.to) {
      throw new Error('Please select both From and To dates.');
    }

    payload.startDate = formatDate(q.from, section.dateFormat);
    payload.endDate = formatDate(q.to, section.dateFormat);
  }

  // Add device type only when supported by this section.
  if (section.supportsDevType !== false) {
    payload.devType = ctpt ? '3P' : q.devType;
  }

  // Send the request.
  const { data } = await authedPost(
    endpoint,
    payload,
    {
      signal,
      timeoutMs: 90_000,
    },
    Array.isArray,
    (res) => readWithProgress(res, onProgress, signal),
  );

  return parseDeviceListTable(data);
}
