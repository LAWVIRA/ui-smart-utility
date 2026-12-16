import React, { useEffect, useState } from 'react';

type Row = (string | null)[];
export type TableSort = { col: string; dir: 1 | -1 } | null;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const isNum = (v: string) => v.trim() !== '' && Number.isFinite(Number(v));
const compare = (a: string, b: string) => (isNum(a) && isNum(b) ? Number(a) - Number(b) : collator.compare(a, b));

/** Rows after the search box and column sorting (used by both table and export). */
export function viewRows(columns: string[], rows: Row[], search: string, sort: TableSort): Row[] {
  const q = search.trim().toLowerCase();
  let out = q ? rows.filter((r) => r.some((v) => (v ?? '').toLowerCase().includes(q))) : rows;
  const col = sort ? columns.indexOf(sort.col) : -1;
  if (sort && col >= 0) out = [...out].sort((a, b) => sort.dir * compare(a[col] ?? '', b[col] ?? ''));
  return out;
}

export function exportCsv(columns: string[], rows: Row[], name: string) {
  const cell = (v: string | null) => {
    let s = v ?? '';
    if (/^[=+\-@]/.test(s) && !isNum(s)) s = `'${s}`; // stop spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [columns, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Zebra rows: 1st dark, 2nd light, 3rd dark… Tints are mixed from the theme's
 * own text colour, so the stripes follow the light/dark theme automatically.
 */
const ZEBRA_CSS = `
.hes-zebra tbody tr:nth-child(odd)  > td { background: color-mix(in srgb, var(--text, #0f172a) 6%, transparent); }
.hes-zebra tbody tr:nth-child(even) > td { background: transparent; }
.hes-zebra tbody tr:hover > td { background: color-mix(in srgb, var(--accent, #2563eb) 12%, transparent); }
.hes-zebra td { font-variant-numeric: tabular-nums; border-bottom: 1px solid color-mix(in srgb, var(--border, #e2e8f0) 60%, transparent); }
.hes-zebra td[data-empty] { color: var(--text2, #64748b); }
`;

const ctl: React.CSSProperties = { padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none' };

/** Table with API-driven columns, click-to-sort headers and paging. */
export default function MeterDataTable({ columns, rows, total, sort, onSort, resetKey, maxHeight = '60vh' }: {
  columns: string[]; rows: Row[]; total: number; sort: TableSort; onSort: (sort: TableSort) => void;
  /** Page 1 again only when this changes, not when more rows arrive. */
  resetKey: string;
  /** Scroll height of the table body (default 60vh). */
  maxHeight?: string | number;
}) {
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);

  useEffect(() => setPage(0), [resetKey, pageSize]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const toggleSort = (c: string) =>
    onSort(sort?.col !== c ? { col: c, dir: 1 } : sort.dir === 1 ? { col: c, dir: -1 } : null);

  return (
    <>
      <style>{ZEBRA_CSS}</style>
      <div style={{ overflow: 'auto', maxHeight }}>
        <table className="data-table hes-zebra" style={{ whiteSpace: 'nowrap' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 1, background: '#fff' }}>
            <tr>
              {columns.map((c) => (
                <th key={c} aria-sort={sort?.col === c ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                  <button onClick={() => toggleSort(c)} style={{ all: 'unset', cursor: 'pointer' }}>
                    {c} <i className={`ti ${sort?.col !== c ? 'ti-arrows-sort' : sort.dir === 1 ? 'ti-sort-ascending' : 'ti-sort-descending'}`}></i>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(current * pageSize, (current + 1) * pageSize).map((r, i) => (
              <tr key={i}>{columns.map((c, j) => <td key={c} {...(r[j] ? {} : { 'data-empty': '' })}>{r[j] || '—'}</td>)}</tr>
            ))}
            {!rows.length && <tr><td colSpan={columns.length}>No rows match your search.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12, color: 'var(--text2)' }}>
        <span style={{ marginRight: 'auto' }}>{rows.length.toLocaleString()} of {total.toLocaleString()} rows</span>
        <select aria-label="Rows per page" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} style={ctl}>
          {[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} / page</option>)}
        </select>
        <button className="btn-sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
        <span>Page {current + 1} of {pages}</span>
        <button className="btn-sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
      </div>
    </>
  );
}