// ─── Logs: streaming wrapper (generic loader lives in tableStream.ts) ─────────
import { fetchTableStream, MAX_TABLE_ROWS, type TableProgress, type TableResult, type PartialReason } from './tableStream';
import { buildLogPayload, type LogQuery, type LogSection } from './logsService';

/** Maximum rows kept in the browser (shared limit, see tableStream.ts). */
export const MAX_LOG_ROWS = MAX_TABLE_ROWS;
export type { PartialReason, TableProgress as LogProgress, TableResult as LogResult };

/** Fetches one log section (date range + level) and streams rows into `onProgress`. */
export function fetchLogsStream(
  section: LogSection,
  q: LogQuery,
  opts: { signal?: AbortSignal; stop?: AbortSignal; onProgress: (p: TableProgress) => void },
): Promise<TableResult> {
  return fetchTableStream(section.url, buildLogPayload(q), opts);
}
