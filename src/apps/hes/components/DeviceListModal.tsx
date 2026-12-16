import React, { useEffect, useMemo, useState } from 'react';
import { useHesDeviceList } from '../hooks/useHesDeviceList';
import type { HesDeviceListRequest } from '../types/hesDashboard.types';

const PAGE_SIZES = [25, 50, 100];
const STATUS_PILL: Record<string, string> = {
  Success: 'pill-green',
  Failure: 'pill-red',
  Inactive: 'pill-amber',
  Never: 'pill-gray',
};

const ctl: React.CSSProperties = {
  padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6,
  fontSize: 12, outline: 'none', background: '#fff', fontFamily: 'inherit', color: 'var(--text)',
};

interface Props {
  title: string;
  subtitle?: string;
  /** Request for the clicked donut segment. */
  request: HesDeviceListRequest;
  onClose: () => void;
}

/** Device list behind a donut segment, with search, column filter, sorting and paging. */
export default function DeviceListModal({ title, subtitle, request, onClose }: Props) {
  const { status, table, error, retry } = useHesDeviceList(request);

  const [search, setSearch] = useState('');
  const [column, setColumn] = useState(-1); // -1 = all columns
  const [sort, setSort] = useState<{ col: number; dir: 'asc' | 'desc' } | null>(null);
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);

  // Esc closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const columns = table?.columns ?? [];

  const filtered = useMemo(() => {
    const rows = table?.rows ?? [];
    const q = search.trim().toLowerCase();
    let out = rows;
    if (q) {
      out = rows.filter((r) =>
        column >= 0
          ? (r[column] ?? '').toLowerCase().includes(q)
          : r.some((c) => (c ?? '').toLowerCase().includes(q)),
      );
    }
    if (sort) {
      const { col, dir } = sort;
      out = [...out].sort((a, b) => {
        const cmp = (a[col] ?? '').localeCompare(b[col] ?? '', undefined, { numeric: true, sensitivity: 'base' });
        return dir === 'asc' ? cmp : -cmp;
      });
    }
    return out;
  }, [table, search, column, sort]);

  // Back to page 1 whenever the result set changes shape.
  useEffect(() => setPage(0), [search, column, sort, pageSize, table]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const total = table?.rows.length ?? 0;

  const toggleSort = (col: number) =>
    setSort((s) => (!s || s.col !== col ? { col, dir: 'asc' } : s.dir === 'asc' ? { col, dir: 'desc' } : null));

  return (
    <div
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="card"
        style={{ width: 1000, maxWidth: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '1rem 1.25rem', background: '#fff', borderRadius: 10 }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
              {title}
              <span className={`pill ${STATUS_PILL[request.status] || 'pill-blue'}`}>{request.status}</span>
            </h3>
            {subtitle && <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 3 }}>{subtitle}</div>}
          </div>
          <button aria-label="Close" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'var(--text3)', fontSize: 18 }}>
            <i className="ti ti-x" />
          </button>
        </div>

        {/* Search + filter */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
          <input
            aria-label="Search devices"
            placeholder="Search…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            disabled={status !== 'success'}
            style={{ ...ctl, flex: 1, minWidth: 200 }}
          />
          <select
            aria-label="Filter column"
            value={column}
            onChange={(e) => setColumn(Number(e.target.value))}
            disabled={status !== 'success'}
            style={{ ...ctl, minWidth: 150 }}
          >
            <option value={-1}>All columns</option>
            {columns.map((c, i) => <option key={i} value={i}>{c}</option>)}
          </select>
          {(search || column >= 0) && (
            <button className="btn-sm" onClick={() => { setSearch(''); setColumn(-1); }}>
              <i className="ti ti-filter-off"></i> Clear
            </button>
          )}
        </div>

        {/* Body */}
        <div style={{ flex: 1, minHeight: 120, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
          {status === 'loading' && (
            <div role="status" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text3)', fontSize: 12 }}>
              <i className="ti ti-loader-2" style={{ marginRight: 6, animation: 'spin .8s linear infinite' }} /> Loading devices…
            </div>
          )}
          {status === 'error' && (
            <div role="alert" style={{ padding: '2rem', textAlign: 'center', color: 'var(--danger)', fontSize: 12 }}>
              <div style={{ marginBottom: 10 }}>Unable to load the device list. {error?.message}</div>
              <button className="btn-sm" onClick={retry}><i className="ti ti-refresh"></i> Retry</button>
            </div>
          )}
          {status === 'success' && columns.length === 0 && (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text3)', fontSize: 12 }}>No devices found.</div>
          )}
          {status === 'success' && columns.length > 0 && (
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>#</th>
                  {columns.map((c, i) => (
                    <th key={i} onClick={() => toggleSort(i)} style={{ cursor: 'pointer', whiteSpace: 'nowrap', position: 'sticky', top: 0, background: '#fff' }}>
                      {c}{' '}
                      <i className={`ti ${sort?.col === i ? (sort.dir === 'asc' ? 'ti-arrow-up' : 'ti-arrow-down') : 'ti-arrows-sort'}`} style={{ fontSize: 10, opacity: sort?.col === i ? 1 : 0.4 }} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 ? (
                  <tr><td colSpan={columns.length + 1} style={{ textAlign: 'center', color: 'var(--text3)', padding: '1.5rem' }}>No devices match your search.</td></tr>
                ) : visible.map((r, ri) => (
                  <tr key={safePage * pageSize + ri}>
                    <td style={{ color: 'var(--text3)' }}>{safePage * pageSize + ri + 1}</td>
                    {columns.map((_, ci) => <td key={ci} style={{ whiteSpace: 'nowrap' }}>{r[ci] ?? '—'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer: counts + paging */}
        {status === 'success' && columns.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginTop: 10, fontSize: 11, color: 'var(--text2)' }}>
            <span>
              {filtered.length === total ? `${total.toLocaleString()} devices` : `${filtered.length.toLocaleString()} of ${total.toLocaleString()} devices`}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <select aria-label="Rows per page" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} style={{ ...ctl, padding: '3px 6px', fontSize: 11 }}>
                {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} / page</option>)}
              </select>
              <button className="btn-sm" aria-label="Previous page" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}><i className="ti ti-chevron-left"></i></button>
              <span>Page {safePage + 1} of {pageCount}</span>
              <button className="btn-sm" aria-label="Next page" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}><i className="ti ti-chevron-right"></i></button>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}