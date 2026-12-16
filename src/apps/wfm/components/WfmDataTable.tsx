import React, { useState, useCallback, useEffect, useMemo } from 'react';

const inp: React.CSSProperties = {
  padding: '6px 10px', border: '1px solid var(--border)',
  borderRadius: 6, fontSize: 12, outline: 'none',
  background: '#fff', fontFamily: 'Inter,sans-serif',
};

// ── Pagination ─────────────────────────────────────────────────────────────────
export function Pagination({ total, page, setPage, pageSize }: { total?: any; page?: any; setPage?: any; pageSize?: any }) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  const start = Math.max(0, page - 2), end = Math.min(pages, start + 5);
  const nums = Array.from({ length: end - start }, (_, i) => start + i);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '10px 0 2px', borderTop: '1px solid var(--border)', marginTop: 8 }}>
      <span style={{ fontSize: 11, color: 'var(--text3)' }}>
        {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} of {total.toLocaleString()}
      </span>
      <div style={{ marginLeft: 'auto', display: 'flex', gap: 3 }}>
        {[['«', 0], ['‹', page - 1]].map(([l, p]: any[]) => (
          <button key={l} className="btn-sm" disabled={page === 0} onClick={() => setPage(Math.max(0, p))}
            style={{ minWidth: 28, padding: '3px 6px', fontSize: 11 }}>{l}</button>
        ))}
        {nums.map(n => (
          <button key={n} className="btn-sm" onClick={() => setPage(n)}
            style={{ minWidth: 30, padding: '3px 6px', fontSize: 11, background: n === page ? 'var(--accent)' : '', color: n === page ? '#fff' : '', border: `1px solid ${n === page ? 'var(--accent)' : 'var(--border)'}` }}>
            {n + 1}
          </button>
        ))}
        {[['›', page + 1], ['»', Math.ceil(total / pageSize) - 1]].map(([l, p]: any[]) => (
          <button key={l} className="btn-sm" disabled={page >= pages - 1} onClick={() => setPage(Math.min(pages - 1, p))}
            style={{ minWidth: 28, padding: '3px 6px', fontSize: 11 }}>{l}</button>
        ))}
      </div>
    </div>
  );
}

// ── Confirm dialog ─────────────────────────────────────────────────────────────
export function ConfirmDialog({ message, onConfirm, onCancel }: { message?: any; onConfirm?: any; onCancel?: any }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ width: 360, padding: '1.5rem' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Confirm Delete</div>
        <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 20 }}>{message}</div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn-sm" onClick={onCancel}>Cancel</button>
          <button className="btn-sm" onClick={onConfirm}
            style={{ background: '#dc2626', color: '#fff', border: 'none', fontWeight: 600 }}>Delete</button>
        </div>
      </div>
    </div>
  );
}

// ── Main WFM data table component ─────────────────────────────────────────────
export default function WfmDataTable({
  title,
  subtitle,
  columns,          // [{ key, label, render? }]
  data,             // full array
  searchFields = [],// field keys to search in
  topFilters,       // optional JSX extra filters
  onAdd,            // () => void
  onEdit,           // (row) => void
  onDelete,         // (row) => void
  onBulkDelete,     // (rows) => void
  extraActions,     // (row) => JSX  e.g. approve/reject buttons
  rowColor,         // (row) => color string
  accentColor = '#0d9488',
  pageSize = 20,
  onSelectionChange, // optional (rows) => void — fires whenever the checkbox selection changes; lets a parent build its own custom bulk-action bar (e.g. "Assign to Contractor") alongside the built-in bulk-delete.
}: { title?: any; subtitle?: any; columns?: any; data?: any; searchFields?: any; topFilters?: any; onAdd?: any; onEdit?: any; onDelete?: any; onBulkDelete?: any; extraActions?: any; rowColor?: any; accentColor?: any; pageSize?: any; onSelectionChange?: any }) {
  const [search,    setSearch]    = useState('');
  const [page,      setPage]      = useState(0);
  const [selected,  setSelected]  = useState<any>(null);   // single radio-selected row
  const [checked,   setChecked]   = useState<Set<any>>(new Set()); // multi checkbox
  const [confirmDel,setConfirmDel]= useState<any>(null);   // row to delete | 'bulk'

  // Filter by search
  const filtered = useMemo(() => (
    search
      ? data.filter(r => searchFields.some(k => String(r[k] ?? '').toLowerCase().includes(search.toLowerCase())))
      : data
  ), [data, search, searchFields]);

  useEffect(() => {
    if (onSelectionChange) {
      onSelectionChange([...checked].map(i => filtered[i]).filter(Boolean));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, filtered]);

  const pageData = filtered.slice(page * pageSize, (page + 1) * pageSize);

  const toggleCheck = (id) => setChecked(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const toggleAll = () => {
    const ids = pageData.map((_, i) => page * pageSize + i);
    const allChecked = ids.every(i => checked.has(i));
    setChecked(prev => {
      const next = new Set(prev);
      ids.forEach(i => allChecked ? next.delete(i) : next.add(i));
      return next;
    });
  };

  const handleBulkDelete = useCallback(() => {
    const rows = [...checked].map(i => data[i]).filter(Boolean);
    onBulkDelete && onBulkDelete(rows);
    setChecked(new Set());
    setConfirmDel(null);
  }, [checked, data, onBulkDelete]);

  const handleDelete = useCallback((row) => {
    onDelete && onDelete(row);
    setConfirmDel(null);
    if (selected === row) setSelected(null);
  }, [onDelete, selected]);

  const checkedCount = checked.size;
  const allPageChecked = pageData.length > 0 && pageData.every((_, i) => checked.has(page * pageSize + i));

  return (
    <>
      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {/* Search */}
        <input style={{ ...inp, width: 200 }} placeholder="Search…"
          value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} />

        {/* Extra top filters */}
        {topFilters}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {/* Bulk delete */}
          {checkedCount > 0 && (
            <button className="btn-sm" onClick={() => setConfirmDel('bulk')}
              style={{ background: '#dc2626', color: '#fff', border: 'none', fontWeight: 600 }}>
              <i className="ti ti-trash" style={{ marginRight: 4 }} />
              Delete ({checkedCount})
            </button>
          )}
          {/* Add button */}
          {onAdd && (
            <button className="btn-sm btn-primary" onClick={onAdd}
              style={{ background: accentColor, border: 'none', fontWeight: 600, color: '#fff' }}>
              <i className="ti ti-plus" style={{ marginRight: 4 }} />
              Add New
            </button>
          )}
        </div>
      </div>

      {/* Count */}
      <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 6 }}>
        {filtered.length.toLocaleString()} records{search && <span style={{ color: accentColor, marginLeft: 4 }}>filtered</span>}
      </div>

      {/* Table */}
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 36 }}>
                <input type="checkbox" checked={allPageChecked} onChange={toggleAll}
                  style={{ cursor: 'pointer' }} />
              </th>
              <th style={{ width: 36 }}>Sel</th>
              {columns.map(c => <th key={c.key}>{c.label}</th>)}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pageData.length === 0 ? (
              <tr><td colSpan={columns.length + 3} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text3)' }}>
                No records found
              </td></tr>
            ) : pageData.map((row, ri) => {
              const gi = page * pageSize + ri;
              const isSelected = selected === row;
              const isChecked  = checked.has(gi);
              const rowC       = rowColor ? rowColor(row) : null;
              return (
                <tr key={gi}
                  style={{
                    background: isSelected ? `${accentColor}10` : isChecked ? '#fafafa' : undefined,
                    borderLeft: rowC ? `3px solid ${rowC}` : undefined,
                    cursor: 'pointer',
                  }}
                  onClick={() => setSelected(isSelected ? null : row)}
                >
                  {/* Checkbox */}
                  <td onClick={e => e.stopPropagation()}>
                    <input type="checkbox" checked={isChecked} onChange={() => toggleCheck(gi)}
                      style={{ cursor: 'pointer' }} />
                  </td>
                  {/* Radio */}
                  <td>
                    <div style={{
                      width: 14, height: 14, borderRadius: '50%',
                      border: `2px solid ${isSelected ? accentColor : '#d1d5db'}`,
                      background: isSelected ? accentColor : '#fff',
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {isSelected && <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#fff' }} />}
                    </div>
                  </td>
                  {/* Data cells */}
                  {columns.map(c => (
                    <td key={c.key}>
                      {c.render ? c.render(row[c.key], row) : (row[c.key] ?? '—')}
                    </td>
                  ))}
                  {/* Action buttons */}
                  <td onClick={e => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      {onEdit && (
                        <button className="btn-sm" onClick={() => onEdit(row)}
                          style={{ padding: '3px 8px', fontSize: 11 }}>
                          <i className="ti ti-pencil" />
                        </button>
                      )}
                      {onDelete && (
                        <button className="btn-sm" onClick={() => setConfirmDel(row)}
                          style={{ padding: '3px 8px', fontSize: 11, color: '#dc2626', borderColor: '#fecaca' }}>
                          <i className="ti ti-trash" />
                        </button>
                      )}
                      {extraActions && extraActions(row)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Pagination total={filtered.length} page={page} setPage={setPage} pageSize={pageSize} />

      {/* Confirm dialog */}
      {confirmDel && (
        <ConfirmDialog
          message={confirmDel === 'bulk'
            ? `Delete ${checkedCount} selected records?`
            : 'Delete this record? This action cannot be undone.'}
          onConfirm={() => confirmDel === 'bulk' ? handleBulkDelete() : handleDelete(confirmDel)}
          onCancel={() => setConfirmDel(null)}
        />
      )}
    </>
  );
}
