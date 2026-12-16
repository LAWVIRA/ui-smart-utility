import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';

import MeterDataTable, { exportCsv, viewRows, type TableSort } from '../components/MeterDataTable';
import {
  METER_INFO_SECTIONS,
  METER_INFO_URL,
  buildMeterInfoPayload,
  type MeterInfoQuery,
  type MeterInfoSection,
} from '../services/metersService';
import { MAX_TABLE_ROWS, fetchTableStream, type PartialReason } from '../services/tableStream';
import { isAbortError } from '../services/hesDashboardService';
import type { HesDeviceListTable } from '../types/hesDashboard.types';

const ctl: React.CSSProperties = {
  padding: '7px 10px',
  border: '1px solid var(--border)',
  borderRadius: 6,
  fontSize: 12,
  outline: 'none',
};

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

// ─── One section (filters + table). Nothing is fetched until Fetch is pressed ──
function MeterInfoTable({ section }: { section: MeterInfoSection }) {
  // Single input: a meter number → levelName METER, empty → levelName All (owner / tenant code).
  const [meterNo, setMeterNo] = useState('');
  const [query, setQuery] = useState<MeterInfoQuery | null>(null);
  const [version, setVersion] = useState(0); // bumped by Retry

  const [result, setResult] = useState<{
    loading: boolean;
    error: string;
    table: HesDeviceListTable | null;
    megabytes: number;
    partial: PartialReason;
  }>({ loading: false, error: '', table: null, megabytes: 0, partial: null });

  const stopRef = useRef<AbortController | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<TableSort>(null);

  // Rows stream in: the table fills while the download is still running.
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const stop = new AbortController();
    stopRef.current = stop;
    setResult({ loading: true, error: '', table: null, megabytes: 0, partial: null });

    let payload: unknown;
    try {
      payload = buildMeterInfoPayload(section, query);
    } catch (e: any) {
      setResult({ loading: false, error: e.message, table: null, megabytes: 0, partial: null });
      return;
    }

    fetchTableStream(METER_INFO_URL, payload, {
      signal: controller.signal,
      stop: stop.signal,
      onProgress: ({ table, megabytes }) => {
        if (!controller.signal.aborted) setResult({ loading: true, error: '', table, megabytes, partial: null });
      },
    })
      .then(({ table, megabytes, partial }) => {
        if (!controller.signal.aborted) setResult({ loading: false, error: '', table, megabytes, partial });
      })
      .catch((err: Error) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        setResult({ loading: false, error: err.message || 'Unable to load data.', table: null, megabytes: 0, partial: null });
      });

    return () => controller.abort();
  }, [query, version, section]);

  const { loading, error, table, megabytes, partial } = result;

  const submit = () => {
    if (loading) return;
    const meter = meterNo.trim();
    setSearch('');
    setSort(null);
    setQuery(meter ? { levelName: 'METER', meterNo: meter } : { levelName: 'All', meterNo: '' });
    setVersion((v) => v + 1); // pressing Fetch again always reloads
  };

  // While streaming show rows as they arrive; search / sort apply once loaded.
  const rows = useMemo(
    () => (!table ? [] : loading ? table.rows : viewRows(table.columns, table.rows, search, sort)),
    [table, search, sort, loading],
  );

  const handleExport = () => {
    if (!table || !rows.length) return;
    exportCsv(table.columns, rows, `${section.id}_${query?.levelName === 'METER' ? query.meterNo : 'all'}`);
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        {/* Title */}
        <h2 style={{ margin: 0, marginRight: 8, fontSize: 15 }}>{section.title}</h2>

        {/* Table search */}
        <input
          type="search"
          aria-label="Search table"
          placeholder="Search..."
          style={{ ...ctl, width: 160 }}
          disabled={!table || loading}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {/* Right side: Fetch → meter input → Export */}
        <div style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <button className="btn-sm btn-primary" disabled={loading} onClick={submit}>
            {loading ? <Spinner size={12} /> : <i className="ti ti-search" />} {loading ? 'Fetching...' : 'Fetch'}
          </button>

          <input
            aria-label="Meter number (leave empty for all meters)"
            title="Leave empty to fetch all meters"
            style={{ ...ctl, width: 170 }}
            placeholder="Meter number"
            value={meterNo}
            onChange={(e) => setMeterNo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />

          <button
            className="btn-sm"
            disabled={loading || !rows.length}
            style={{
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
      </div>

      {/* {!query && (
        <p role="status" style={{ fontSize: 12, color: 'var(--text2)' }}>
          Press <b>Fetch</b> to load all meters, or enter a meter number and press <b>Fetch</b> for one meter.
        </p>
      )} */}

      {loading && !table && (
        <div
          role="status"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 220, fontSize: 12, color: 'var(--text2)' }}
        >
          <Spinner size={44} color="var(--accent)" />
          <span>Loading {section.title}...</span>
        </div>
      )}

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
            ? `Showing the first ${MAX_TABLE_ROWS.toLocaleString()} rows — the server has more. Search a single meter to see the rest.`
            : `Stopped early — showing the ${table.rows.length.toLocaleString()} rows received so far.`}
        </p>
      )}

      {error && (
        <p role="alert" style={{ fontSize: 12, color: 'var(--danger)' }}>
          {error}{' '}
          {query && (
            <button className="btn-sm" onClick={() => setVersion((v) => v + 1)} disabled={loading}>
              <i className="ti ti-refresh" /> Retry
            </button>
          )}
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
            resetKey={`${query ? JSON.stringify(query) : ''}|${version}|${search}|${sort?.col}|${sort?.dir}`}
          />
        ) : (
          <p role="status" style={{ fontSize: 12, color: 'var(--text2)' }}>
            No meters found for this selection.
          </p>
        )
      )}
    </div>
  );
}

// Route: /hes/meters/consumer-info  |  /hes/meters/utility-info
export default function MetersPage() {
  const { pathname } = useLocation();
  const seg = pathname.replace(/\/+$/, '').split('/').pop();
  const section = METER_INFO_SECTIONS.find((s) => s.id === seg) ?? METER_INFO_SECTIONS[0];

  return (
    <div>
      <div className="card">
        {/* key → filters and results reset when switching between the two sections */}
        <MeterInfoTable key={section.id} section={section} />
      </div>
    </div>
  );
}