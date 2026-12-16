import React, { useState, useEffect, useCallback, useMemo } from 'react';
import auditLogApi from '../api/auditLogApi';

// ═══════════════════════════════════════════════════════════════════════════
// AuditLogPanel — reusable, scoped audit-trail viewer. Every WFM section
// that has its own real backend module embeds this with `fixedModules` set
// to just its own module(s), so each section only ever shows ITS OWN audit
// history — Production shows production meter events, Master Data shows
// hierarchy events, Organisations shows org events, Utility Data shows
// utility events, Survey Data shows survey events. Nothing cross-leaks.
//
// The backend's audit query is single-moduleName-at-a-time, so when a
// section spans more than one module (Utility Data: 3 modules; Survey Data
// used to before its own module existed) this fetches broadly and filters
// client-side to `fixedModules` — same approach already proven in the
// Utility/Survey Data pages, just extracted here so every section shares
// one implementation instead of copy-pasting it.
//
// Props:
//   fixedModules   — required string[] — the only module(s) this panel will
//                     ever show, regardless of what a user could technically
//                     type into search. e.g. ['PRODUCTION_METER'], ['ORG'],
//                     ['MASTER_DATA'], ['SURVEY'],
//                     ['UTILITY_CONSUMER','UTILITY_FEEDER_CONSUMER','UTILITY_DT_CONSUMER']
//   moduleOptions  — optional {value,label}[] — when a section's audit trail
//                     spans multiple modules, render a dropdown to narrow to
//                     one of them (value must be one of fixedModules).
//                     Omit for single-module sections — no dropdown shown.
//   actionOptions  — optional string[] — narrows the Action dropdown to the
//                     actions that actually occur in this module (e.g. Master
//                     Data never has APPROVE/REJECT/ASSIGN_CONTRACTOR).
//                     Defaults to the full common set.
// ═══════════════════════════════════════════════════════════════════════════

const inp: React.CSSProperties = { padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none', background: '#fff' };
const fmtDateTime = (v) => v ? String(v).replace('T', ' ').substring(0, 19) : '—';
const todayStr = () => new Date().toISOString().slice(0, 10);

const ACTION_COLORS = {
  CREATE: '#16a34a', UPDATE: '#1a6bff', DELETE: '#dc2626',
  APPROVE: '#16a34a', REJECT: '#dc2626', ASSIGN_CONTRACTOR: '#7c3aed',
  STORE_ACCEPT: '#1a6bff',
};

const DEFAULT_ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'ASSIGN_CONTRACTOR', 'STORE_ACCEPT'];

export default function AuditLogPanel({ fixedModules, moduleOptions, actionOptions = DEFAULT_ACTIONS }: { fixedModules?: any; moduleOptions?: any; actionOptions?: any }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState(todayStr());
  const [toDate,   setToDate]   = useState(todayStr());

  // Single-module sections query the backend with that exact module; multi-module
  // sections query broadly (moduleName=null) and filter client-side to fixedModules.
  const backendModuleName = moduleOptions ? (moduleName || null) : (fixedModules.length === 1 ? fixedModules[0] : null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await auditLogApi.query({ moduleName: backendModuleName, action: action || null, search, size: 500, sortBy: 'createdAt', direction: 'desc' });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load audit logs.'); setRows([]); }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendModuleName, action, search]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const from = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const to   = toDate   ? new Date(`${toDate}T23:59:59`)   : null;
    return rows.filter(r => {
      if (!fixedModules.includes(r.moduleName)) return false;
      const ts = r.performedAt || r.createdAt;
      if (!ts) return true;
      const d = new Date(ts);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
  }, [rows, fixedModules, fromDate, toDate]);

  const resetToToday = () => { setFromDate(todayStr()); setToDate(todayStr()); };

  const columns: any[] = [
    { key: 'createdAt', label: 'When', render: fmtDateTime },
    ...(moduleOptions ? [{ key: 'moduleName', label: 'Module' }] : []),
    { key: 'entityName', label: 'Entity Type', render: v => v || '—' },
    { key: 'action', label: 'Action', render: v => v ? (
      <span style={{ fontSize: 9, fontWeight: 600, color: ACTION_COLORS[v] || '#64748b', background: `${ACTION_COLORS[v] || '#64748b'}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span>
    ) : '—' },
    { key: 'entityNumber', label: 'Entity' },
    { key: 'oldStatus', label: 'Old Status', render: v => v || '—' },
    { key: 'newStatus', label: 'New Status', render: v => v || '—' },
    { key: 'performedByName', label: 'Performed By' },
    { key: 'performedRole', label: 'Role' },
    { key: 'description', label: 'Description' },
  ];

  return (
    <>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>From</label>
          <input type="date" style={inp} value={fromDate} onChange={e => setFromDate(e.target.value)} />
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>To</label>
          <input type="date" style={inp} value={toDate} onChange={e => setToDate(e.target.value)} />
        </div>
        <button className="btn-sm" onClick={resetToToday} title="Reset to today">
          <i className="ti ti-calendar-event" style={{ marginRight: 4 }} />Today
        </button>
        {moduleOptions && (
          <select style={inp} value={moduleName} onChange={e => setModuleName(e.target.value)}>
            <option value="">All Modules</option>
            {moduleOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )}
        <select style={inp} value={action} onChange={e => setAction(e.target.value)}>
          <option value="">All Actions</option>
          {actionOptions.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <input style={{ ...inp, width: 220 }} placeholder="Search entity / performer…" value={search} onChange={e => setSearch(e.target.value)} />
        <button className="btn-sm" onClick={load} disabled={loading} title="Refresh">
          <i className="ti ti-refresh" style={{ animation: loading ? 'spin .8s linear infinite' : 'none' }} />
        </button>
        {error && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}><i className="ti ti-alert-triangle" style={{ marginRight: 4 }} />{error}</span>}
      </div>

      <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 6 }}>
        {filtered.length.toLocaleString()} audit entries between <b>{fromDate}</b> and <b>{toDate}</b>
      </div>

      <div className="card">
        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text3)' }}>
            <i className="ti ti-loader-2" style={{ fontSize: 22, animation: 'spin .8s linear infinite' }} />
            <div style={{ marginTop: 8, fontSize: 12 }}>Loading audit logs…</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead><tr>{columns.map(c => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={columns.length} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text3)' }}>No audit entries in this range</td></tr>
                ) : filtered.map((row, i) => (
                  <tr key={row.auditId ?? i}>
                    {columns.map(c => <td key={c.key}>{c.render ? c.render(row[c.key], row) : (row[c.key] ?? '—')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </>
  );
}
