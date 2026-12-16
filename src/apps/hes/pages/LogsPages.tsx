import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import MeterDataTable, {
  exportCsv,
  viewRows,
  type TableSort,
} from '../components/MeterDataTable';

import {
  DEFAULT_LOG_ID,
  LOG_SECTIONS,
  type LogLevel,
  type LogQuery,
  type LogSection,
} from '../services/logsService';

import { MAX_LOG_ROWS, fetchLogsStream, type PartialReason } from '../services/logsStream';
import { isAbortError } from '../services/hesDashboardService';
import type { HesDeviceListTable } from '../types/hesDashboard.types';

// ─── Helpers ────────────────────────────────────────────────────────────────

const ctl: React.CSSProperties = {
  padding: '7px 10px',
  border: '1px solid var(--border)',
  borderRadius: 6,
  fontSize: 12,
  outline: 'none',
};

const pad = (n: number) => String(n).padStart(2, '0');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const initialForm = (): LogQuery => ({
  levelName: 'All',
  meterNo: '',
  from: `${today()}T00:00`,
  to: `${today()}T23:59`,
});

function Spinner({ size, color = 'currentColor' }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 50 50" aria-hidden="true" style={{ verticalAlign: 'middle', flexShrink: 0 }}>
      <circle cx="25" cy="25" r="20" fill="none" stroke={color} strokeOpacity="0.2" strokeWidth="6" />
      <path d="M25 5a20 20 0 0 1 20 20" fill="none" stroke={color} strokeWidth="6" strokeLinecap="round">
        <animateTransform attributeName="transform" type="rotate" from="0 25 25" to="360 25 25" dur="0.8s" repeatCount="indefinite" />
      </path>
    </svg>
  );
}

// ─── One log section (filters + table). Nothing is fetched until Fetch is pressed ──

function LogTable({ section }: { section: LogSection }) {
  const [form, setForm] = useState<LogQuery>(initialForm);
  const [query, setQuery] = useState<LogQuery | null>(null);
  const [version, setVersion] = useState(0); // bumped by Retry

  const [result, setResult] = useState<{
    loading: boolean;
    error: string;
    table: HesDeviceListTable | null;
    megabytes: number;
    partial: PartialReason;
  }>({ loading: false, error: '', table: null, megabytes: 0, partial: null });

  // Stop = keep the rows received so far (different from a cancel, which discards).
  const stopRef = useRef<AbortController | null>(null);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [sort, setSort] = useState<TableSort>(null);

  // Fetch only when `query` is set by the Fetch button (or Retry).
  // Rows are streamed: the table fills while the download is still running.
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const stop = new AbortController();
    stopRef.current = stop;
    setResult({ loading: true, error: '', table: null, megabytes: 0, partial: null });

    fetchLogsStream(section, query, {
      signal: controller.signal,
      stop: stop.signal,
      onProgress: ({ table, megabytes }) => {
        if (!controller.signal.aborted) {
          setResult({ loading: true, error: '', table, megabytes, partial: null });
        }
      },
    })
      .then(({ table, megabytes, partial }) => {
        if (!controller.signal.aborted) setResult({ loading: false, error: '', table, megabytes, partial });
      })
      .catch((err: Error) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setResult({ loading: false, error: err.message || 'Unable to load logs.', table: null, megabytes: 0, partial: null });
      });

    return () => controller.abort();
  }, [query, version, section]);

  const { loading, error, table, megabytes, partial } = result;

  const invalid =
    !form.from || !form.to
      ? 'Choose both dates.'
      : form.from > form.to
        ? 'The start date must be before the end date.'
        : form.levelName === 'METER' && !form.meterNo.trim()
          ? 'Enter a meter number.'
          : '';

  const choose = (patch: Partial<LogQuery>) => setForm((f) => ({ ...f, ...patch }));

  const submit = () => {
    if (invalid) return;
    setSearch('');
    setStatus('All');
    setSort(null);
    setQuery({ ...form, meterNo: form.levelName === 'METER' ? form.meterNo.trim() : '' });
  };

  // Status filter options come from the data itself (values differ per API: "Failed", "success"…).
  const statusCol = table ? table.columns.findIndex((c) => c.trim().toLowerCase() === 'status') : -1;
  const statuses = useMemo(() => {
    if (!table || loading || statusCol < 0) return [];
    return [...new Set(table.rows.map((r) => (r[statusCol] ?? '').trim()).filter(Boolean))].sort();
  }, [table, statusCol, loading]);

  const rows = useMemo(() => {
    if (!table) return [];
    // While streaming, show rows as they arrive; search / sort / filter apply once loaded.
    if (loading) return table.rows;
    const base =
      status !== 'All' && statusCol >= 0
        ? table.rows.filter((r) => (r[statusCol] ?? '').trim() === status)
        : table.rows;
    return viewRows(table.columns, base, search, sort);
  }, [table, search, sort, status, statusCol, loading]);

  const handleExport = () => {
    if (!table || !rows.length) return;
    exportCsv(table.columns, rows, `${section.id}_${(query?.from ?? today()).slice(0, 10)}`);
  };

  return (
    <div>
      {/* Filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <input
          aria-label="Start date"
          type="datetime-local"
          style={{ ...ctl, width: 185 }}
          value={form.from}
          onChange={(e) => choose({ from: e.target.value })}
        />
        <input
          aria-label="End date"
          type="datetime-local"
          style={{ ...ctl, width: 185 }}
          value={form.to}
          onChange={(e) => choose({ to: e.target.value })}
        />

        <select
          aria-label="Level"
          style={ctl}
          value={form.levelName}
          onChange={(e) => choose({ levelName: e.target.value as LogLevel, meterNo: '' })}
        >
          <option value="All">All</option>
          <option value="METER">Meter</option>
        </select>

        {form.levelName === 'METER' && (
          <input
            aria-label="Meter number"
            style={{ ...ctl, width: 150 }}
            placeholder="Meter number"
            value={form.meterNo}
            onChange={(e) => choose({ meterNo: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        )}

        <button className="btn-sm btn-primary" disabled={!!invalid || loading} onClick={submit}>
          {loading ? <Spinner size={12} /> : <i className="ti ti-search" />} {loading ? 'Fetching...' : 'Fetch'}
        </button>

        {/* Table tools – available once loading has finished */}
        {table && !loading && (
          <>
            <input
              type="search"
              aria-label="Search table"
              placeholder="Search..."
              style={{ ...ctl, width: 140, marginLeft: 8 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {statuses.length > 0 && (
              <select aria-label="Status" style={ctl} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="All">All Status</option>
                {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            )}
          </>
        )}

        <button
          className="btn-sm"
          disabled={loading || !rows.length}
          style={{
            marginLeft: 'auto',
            background: '#16a34a',
            borderColor: '#16a34a',
            color: '#fff',
            opacity: !loading && rows.length ? 1 : 0.5,
          }}
          onClick={handleExport}
        >
          <i className="ti ti-file-export" /> Export
        </button>
      </div>

      {invalid && <p role="status" style={{ fontSize: 12, color: 'var(--text2)' }}>{invalid}</p>}

      {/* Nothing fetched yet */}
      {!query && !invalid && (
        <p role="status" style={{ fontSize: 12, color: 'var(--text2)' }}>
          Choose the dates{form.levelName === 'METER' ? ' and meter number' : ''}, then press <b>Fetch</b> to load {section.title.toLowerCase()}.
        </p>
      )}

      {/* Waiting for the first rows */}
      {loading && !table && (
        <div
          role="status"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 220, fontSize: 12, color: 'var(--text2)' }}
        >
          <Spinner size={44} color="var(--accent)" />
          <span>Loading {section.title}...</span>
        </div>
      )}

      {/* Rows are arriving: table below is already usable */}
      {loading && table && (
        <div role="status" style={{ marginBottom: 10, padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--text2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Spinner size={16} color="var(--accent)" />
            <span style={{ marginRight: 'auto' }}>
              Loading more... <b>{table.rows.length.toLocaleString()}</b> rows received ({megabytes.toFixed(1)} MB).
              Search, sort and export are available when loading finishes.
            </span>
            <button className="btn-sm" onClick={() => stopRef.current?.abort()}>
              <i className="ti ti-player-stop" /> Stop &amp; keep rows
            </button>
          </div>
          <progress aria-label="Loading rows" style={{ width: '100%', height: 4, marginTop: 6, display: 'block' }} />
        </div>
      )}

      {!loading && partial && table && (
        <p role="status" style={{ fontSize: 12, color: 'var(--warn, #d97706)', margin: '0 0 10px' }}>
          {partial === 'limit'
            ? `Showing the first ${MAX_LOG_ROWS.toLocaleString()} rows — the server has more. Narrow the date range or search one meter to see the rest.`
            : `Stopped early — showing the ${table.rows.length.toLocaleString()} rows received so far.`}
        </p>
      )}

      {error && (
        <p role="alert" style={{ fontSize: 12, color: 'var(--danger)' }}>
          {error}{' '}
          <button className="btn-sm" onClick={() => setVersion((v) => v + 1)} disabled={loading}>
            <i className="ti ti-refresh" /> Retry
          </button>
        </p>
      )}

      {table && (
        loading || table.rows.length ? (
          <MeterDataTable
            columns={table.columns}
            rows={rows}
            total={table.rows.length}
            sort={loading ? null : sort}
            onSort={(next) => { if (!loading) setSort(next); }}
            resetKey={`${query ? JSON.stringify(query) : ''}|${version}|${search}|${status}|${sort?.col}|${sort?.dir}`}
          />
        ) : (
          <p role="status" style={{ fontSize: 12, color: 'var(--text2)' }}>
            No logs found for this selection. Try another date range or meter.
          </p>
        )
      )}
    </div>
  );
}

// ─── Page: the active log type comes from the URL (/hes/logs/<id>) ────────────

function useActiveLog(): LogSection {
  const { pathname } = useLocation();
  const seg = pathname.replace(/\/+$/, '').split('/').pop();
  return LOG_SECTIONS.find((s) => s.id === seg) ?? LOG_SECTIONS.find((s) => s.id === DEFAULT_LOG_ID)!;
}

export function LogsPage({ logType }: { logType?: string }) {
  const section = LOG_SECTIONS.find((s) => s.id === logType);
  if (!section) return null;
  return (
    <div>
      <div className="page-header">
        <h2>{section.title}</h2>
        <p>{section.desc}</p>
      </div>
      <div className="card">
        <LogTable key={section.id} section={section} />
      </div>
    </div>
  );
}

// Combined Logs page with tabs (sidebar links and tabs both navigate by URL)
export function HesLogsPage() {
  const active = useActiveLog();
  const navigate = useNavigate();

  return (
    <div>
      <div className="page-header">
        <h2>System Logs</h2>
        <p>{active.desc}</p>
      </div>
      <div className="card">
        <div className="tabs">
          {LOG_SECTIONS.map((t) => (
            <button
              key={t.id}
              className={`tab ${active.id === t.id ? 'active' : ''}`}
              onClick={() => navigate(`/hes/logs/${t.id}`)}
            >
              <i className={`ti ${t.icon}`}></i> {t.title}
            </button>
          ))}
        </div>
        {/* key → filters/results reset when switching log type */}
        <LogTable key={active.id} section={active} />
      </div>
    </div>
  );
}
