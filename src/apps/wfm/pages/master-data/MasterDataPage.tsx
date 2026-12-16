import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router';
import WfmDataTable from '../../components/WfmDataTable';
import WfmModal, { Field, TextInput, SelectInput, Row2 } from '../../components/WfmModal';
import hierarchyApi, { RESOURCE } from '../../api/hierarchyApi';
import AuditLogPanel from '../../components/AuditLogPanel';

// ═══════════════════════════════════════════════════════════════════════════════
// MASTER DATA — Zone → Circle → Division → Subdivision → Substation → Feeder → DT
//
// Backed live by wfm-service's Hierarchy API (POST /api/wfm/hierarchy/**).
// "SIM Data" and "Customer Data" are intentionally NOT included here — the WFM
// backend does not expose those resources (they belong to MDM's own master
// data). Only the 7 real hierarchy levels below are wired up.
// ═══════════════════════════════════════════════════════════════════════════════

const LEVELS = [
  {
    key: 'zone', label: 'Zone', icon: 'ti-map', color: '#1a6bff',
    nameField: 'zoneName', nameLabel: 'Zone Name',
    parentLevel: null, parentField: null, parentRefKey: null, parentLabel: null,
    hasCode: false,
    importCols: 'zoneName, latitude, longitude',
  },
  {
    key: 'circle', label: 'Circle', icon: 'ti-circle', color: '#7c3aed',
    nameField: 'circleName', nameLabel: 'Circle Name',
    parentLevel: 'zone', parentField: 'zoneId', parentRefKey: 'zone', parentLabel: 'Zone',
    hasCode: false,
    importCols: 'zoneName, circleName, latitude, longitude',
  },
  {
    key: 'division', label: 'Division', icon: 'ti-git-branch', color: '#0d9488',
    nameField: 'divisionName', nameLabel: 'Division Name',
    parentLevel: 'circle', parentField: 'circleId', parentRefKey: 'circle', parentLabel: 'Circle',
    hasCode: false,
    importCols: 'zoneName, circleName, divisionName, latitude, longitude',
  },
  {
    key: 'subdivision', label: 'Subdivision', icon: 'ti-map-pin', color: '#d97706',
    nameField: 'subdivisionName', nameLabel: 'Subdivision Name',
    parentLevel: 'division', parentField: 'divisionId', parentRefKey: 'division', parentLabel: 'Division',
    hasCode: false,
    importCols: 'zoneName, circleName, divisionName, subdivisionName, latitude, longitude',
  },
  {
    key: 'substation', label: 'Substation', icon: 'ti-plug', color: '#dc2626',
    nameField: 'substationName', nameLabel: 'Substation Name',
    parentLevel: 'subdivision', parentField: 'subdivisionId', parentRefKey: 'subdivision', parentLabel: 'Subdivision',
    hasCode: false,
    importCols: 'zoneName, circleName, divisionName, subdivisionName, substationName, latitude, longitude',
  },
  {
    key: 'feeder', label: 'Feeder', icon: 'ti-bolt', color: '#0d9488',
    nameField: 'feederName', nameLabel: 'Feeder Name',
    parentLevel: 'substation', parentField: 'substationId', parentRefKey: 'substation', parentLabel: 'Substation',
    hasCode: true, codeField: 'feederCode', codeLabel: 'Feeder Code',
    importCols: 'zoneName, circleName, divisionName, subdivisionName, substationName, feederCode, feederName, latitude, longitude',
  },
  {
    key: 'dt', label: 'DT', icon: 'ti-transformer', color: '#7c3aed',
    nameField: 'dtName', nameLabel: 'DT Name',
    parentLevel: 'feeder', parentField: 'feederId', parentRefKey: 'feeder', parentLabel: 'Feeder',
    hasCode: true, codeField: 'dtCode', codeLabel: 'DT Code',
    importCols: 'zoneName, circleName, divisionName, subdivisionName, substationName, feederName, dtCode, dtName, latitude, longitude',
  },
];

const levelByKey = (k) => LEVELS.find(l => l.key === k) || LEVELS[0];

function Toast({ msg, error }: { msg?: any; error?: any }) {
  if (!msg) return null;
  return (
    <div style={{
      position: 'fixed', bottom: 20, right: 20, zIndex: 2000,
      background: error ? '#dc2626' : '#1e293b', color: '#fff',
      padding: '10px 18px', borderRadius: 8, fontSize: 12, fontWeight: 600,
      maxWidth: 380, boxShadow: '0 6px 18px rgba(0,0,0,.18)',
    }}>
      <i className={`ti ${error ? 'ti-alert-triangle' : 'ti-check'}`} style={{ marginRight: 6 }} />{msg}
    </div>
  );
}

export default function MasterDataPage() {
  const { section } = useParams();
  const navigate = useNavigate();

  const initialLevel = LEVELS.some(l => l.key === section) ? section : 'zone';
  const [activeLevel, setActiveLevel] = useState(initialLevel);
  const [view, setView] = useState('hierarchy'); // 'hierarchy' | 'audit-logs'

  // Keep the tab in sync with the URL (sidebar links to /wfm/master/:section).
  useEffect(() => {
    if (section && LEVELS.some(l => l.key === section) && section !== activeLevel) {
      setActiveLevel(section);
    }
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeLevel = (key) => {
    setActiveLevel(key);
    setParentFilter('');
    navigate(`/wfm/master/${key}`);
  };

  const level = levelByKey(activeLevel);

  // ── Data state ────────────────────────────────────────────────────────────
  const [rows,        setRows]        = useState<any[]>([]);
  const [loading,      setLoading]     = useState(false);
  const [error,        setError]       = useState('');
  const [parentFilter, setParentFilter] = useState(''); // immediate-parent id, '' = all
  const [parentOptions, setParentOptions] = useState<any[]>([]); // {value,label} for filter + form dropdown

  const [modal,   setModal]   = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form,    setForm]    = useState<any>({});
  const [saving,  setSaving]  = useState(false);
  const [toast,   setToast]   = useState('');
  const [toastErr,setToastErr]= useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileInputRef = useRef(null);

  const [levelCounts, setLevelCounts] = useState<any>({}); // { [levelKey]: total | null }

  const showToast = (m, isErr = false) => { setToast(m); setToastErr(isErr); setTimeout(() => setToast(''), 3500); };

  // ── Load per-level record counts (for the summary cards) ──────────────────
  const loadCounts = useCallback(async () => {
    const entries = await Promise.all(LEVELS.map(async (l) => {
      try {
        const res = await hierarchyApi.query(l.key, { size: 1, page: 1 });
        return [l.key, res?.total ?? 0];
      } catch (ex) {
        return [l.key, null];
      }
    }));
    setLevelCounts(Object.fromEntries(entries));
  }, []);

  useEffect(() => { loadCounts(); }, [loadCounts]);

  // ── Load parent options (for filter bar + Add/Edit form dropdown) ─────────
  const loadParentOptions = useCallback(async () => {
    if (!level.parentLevel) { setParentOptions([]); return; }
    const parentLvl = levelByKey(level.parentLevel);
    try {
      const res = await hierarchyApi.query(level.parentLevel, { size: 500, sortBy: parentLvl.nameField, direction: 'asc' });
      const list = res?.data || [];
      setParentOptions(list.map(r => ({ value: String(r.id), label: r[parentLvl.nameField] })));
    } catch (ex) {
      setParentOptions([]);
    }
  }, [level.parentLevel]);

  // ── Load current level's data (optionally filtered by immediate parent) ───
  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await hierarchyApi.query(activeLevel, {
        parentId: parentFilter ? Number(parentFilter) : null,
        size: 500,
        sortBy: level.nameField,
        direction: 'asc',
      });
      setRows(res?.data || []);
    } catch (ex) {
      setError(ex?.message || 'Failed to load data from WFM service.');
      setRows([]);
    }
    setLoading(false);
  }, [activeLevel, parentFilter, level.nameField]);

  useEffect(() => { loadParentOptions(); }, [loadParentOptions]);
  useEffect(() => { loadData(); }, [loadData]);

  // ── Add / Edit ──────────────────────────────────────────────────────────
  const openAdd = () => {
    setEditRow(null);
    setForm(level.parentField ? { [level.parentField]: parentFilter || '' } : {});
    setModal(true);
  };

  const openEdit = (row) => {
    setEditRow(row);
    const f = {
      id: row.id,
      [level.nameField]: row[level.nameField] || '',
      latitude: row.latitude ?? '',
      longitude: row.longitude ?? '',
    };
    if (level.parentField) f[level.parentField] = row[level.parentRefKey]?.id ? String(row[level.parentRefKey].id) : '';
    if (level.hasCode) f[level.codeField] = row[level.codeField] || '';
    setForm(f);
    setModal(true);
  };

  const handleSave = async () => {
    if (!form[level.nameField] || !form[level.nameField].trim()) {
      showToast(`${level.nameLabel} is required`, true);
      return;
    }
    if (level.parentField && !form[level.parentField]) {
      showToast(`${level.parentLabel} is required`, true);
      return;
    }
    const payload = {
      [level.nameField]: form[level.nameField].trim(),
      latitude: form.latitude === '' || form.latitude === undefined ? null : Number(form.latitude),
      longitude: form.longitude === '' || form.longitude === undefined ? null : Number(form.longitude),
    };
    if (level.parentField) payload[level.parentField] = Number(form[level.parentField]);
    if (level.hasCode) payload[level.codeField] = form[level.codeField] ? form[level.codeField].trim() : null;
    if (editRow) payload.id = editRow.id;

    setSaving(true);
    try {
      if (editRow) await hierarchyApi.update(activeLevel, payload);
      else await hierarchyApi.create(activeLevel, payload);
      setModal(false);
      showToast(`${level.label} ${editRow ? 'updated' : 'created'} successfully`);
      loadData();
      loadCounts();
    } catch (ex) {
      showToast(ex?.message || 'Save failed', true);
    }
    setSaving(false);
  };

  // ── Delete ──────────────────────────────────────────────────────────────
  const handleDelete = async (row) => {
    try {
      await hierarchyApi.remove(activeLevel, row.id);
      showToast(`${level.label} deleted`);
      loadData();
      loadCounts();
    } catch (ex) {
      showToast(ex?.message || 'Delete failed', true);
    }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => hierarchyApi.remove(activeLevel, r.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    showToast(failed ? `${rowsToDelete.length - failed} deleted, ${failed} failed` : `${rowsToDelete.length} deleted`, !!failed);
    loadData();
    loadCounts();
  };

  // ── Bulk import ─────────────────────────────────────────────────────────
  const handleImportClick = () => fileInputRef.current && fileInputRef.current.click();

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const res = await hierarchyApi.importFile(activeLevel, file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished');
      loadData();
      loadCounts();
    } catch (ex) {
      showToast(ex?.message || 'Import failed', true);
    }
    setImporting(false);
  };

  // ── Table columns ───────────────────────────────────────────────────────
  const columns = useMemo(() => {
    const cols = [];
    if (level.hasCode) cols.push({ key: level.codeField, label: level.codeLabel });
    cols.push({ key: level.nameField, label: level.nameLabel });
    if (level.parentRefKey) {
      cols.push({
        key: level.parentRefKey, label: level.parentLabel,
        render: v => v?.name ?? '—',
      });
    }
    cols.push({
      key: 'latitude', label: 'Coordinates',
      render: (_v, row) => (row.latitude != null && row.longitude != null)
        ? `${row.latitude}, ${row.longitude}` : '—',
    });
    cols.push({ key: 'createdBy', label: 'Created By' });
    cols.push({
      key: 'createdAt', label: 'Created At',
      render: v => v ? String(v).replace('T', ' ').substring(0, 19) : '—',
    });
    return cols;
  }, [level]);

  const searchFields = level.hasCode ? [level.codeField, level.nameField] : [level.nameField];

  return (
    <>

      {/* Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(120px,1fr))', gap: 8, marginBottom: 12 }}>
        {LEVELS.map(l => (
          <div key={l.key} className="card" style={{ borderBottom: `3px solid ${l.color}`, padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: 'var(--text3)' }}>{l.label}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: l.color }}>
              {levelCounts[l.key] != null ? levelCounts[l.key].toLocaleString() : '—'}
            </div>
          </div>
        ))}
      </div>

      {/* Level tabs */}
      <div style={{ display: 'flex', gap: 5, marginBottom: 12, flexWrap: 'wrap' }}>
        {LEVELS.map(l => (
          <button key={l.key} onClick={() => { changeLevel(l.key); setView('hierarchy'); }}
            style={{ padding: '6px 12px', borderRadius: 7, fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
              border: `1.5px solid ${view === 'hierarchy' && activeLevel === l.key ? l.color : 'var(--border)'}`,
              background: view === 'hierarchy' && activeLevel === l.key ? l.color : '#fff',
              color: view === 'hierarchy' && activeLevel === l.key ? '#fff' : 'var(--text2)', transition: 'all .15s' }}>
            <i className={`ti ${l.icon}`} style={{ fontSize: 12 }} />{l.label}
          </button>
        ))}
        <button onClick={() => setView('audit-logs')}
          style={{ padding: '6px 12px', borderRadius: 7, fontSize: 11, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
            border: `1.5px solid ${view === 'audit-logs' ? '#0d9488' : 'var(--border)'}`,
            background: view === 'audit-logs' ? '#0d9488' : '#fff',
            color: view === 'audit-logs' ? '#fff' : 'var(--text2)', transition: 'all .15s' }}>
          <i className="ti ti-history" style={{ fontSize: 12 }} />Audit Logs
        </button>
      </div>

      {view === 'audit-logs' ? (
        <AuditLogPanel fixedModules={['MASTER_DATA']} actionOptions={['CREATE', 'UPDATE', 'DELETE']} />
      ) : (
      <>
      <div className="card">
        <div style={{ fontSize: 10, color: 'var(--text3)', marginBottom: 8 }}>
          Import columns for {level.label}: <code>{level.importCols}</code>
        </div>

        {importResult && (
          <div style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 6, background: importResult.failureCount ? '#fef2f2' : '#f0fdf4', border: `1px solid ${importResult.failureCount ? '#fecaca' : '#bbf7d0'}`, fontSize: 11 }}>
            <b>{importResult.successCount}</b> of <b>{importResult.totalRows}</b> rows imported successfully.
            {importResult.failureCount > 0 && (
              <>
                {' '}<b style={{ color: '#dc2626' }}>{importResult.failureCount} failed.</b>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, maxHeight: 120, overflowY: 'auto' }}>
                  {importResult.errors?.map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}
                </ul>
              </>
            )}
            <button className="btn-sm" style={{ marginTop: 6, padding: '2px 8px', fontSize: 10 }} onClick={() => setImportResult(null)}>Dismiss</button>
          </div>
        )}

        <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: 'none' }} onChange={handleImportFile} />

        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={searchFields}
          topFilters={
            <>
              {level.parentLevel && (
                <select
                  value={parentFilter}
                  onChange={e => setParentFilter(e.target.value)}
                  style={{ padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none', background: '#fff', minWidth: 180 }}
                >
                  <option value="">All {level.parentLabel}s</option>
                  {parentOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              )}
              <button className="btn-sm" onClick={loadData} disabled={loading} title="Refresh">
                <i className="ti ti-refresh" style={{ animation: loading ? 'spin .8s linear infinite' : 'none' }} />
              </button>
              <button className="btn-sm" onClick={handleImportClick} disabled={importing}>
                {importing ? <><i className="ti ti-loader-2" style={{ marginRight: 4, animation: 'spin .8s linear infinite' }} />Importing…</> : <><i className="ti ti-upload" style={{ marginRight: 4 }} />Import</>}
              </button>
              <a className="btn-sm" href={`/templates/${RESOURCE[activeLevel]}_template.csv`} download
                style={{ fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                <i className="ti ti-download" style={{ marginRight: 4 }} />Download Template
              </a>
              {error && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}><i className="ti ti-alert-triangle" style={{ marginRight: 4 }} />{error}</span>}
              {loading && <span style={{ fontSize: 11, color: 'var(--text3)' }}><i className="ti ti-loader-2" style={{ marginRight: 4, animation: 'spin .8s linear infinite' }} />Loading…</span>}
            </>
          }
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          accentColor={level.color}
        />
      </div>

      {modal && (
        <WfmModal title={editRow ? `Edit ${level.label}` : `Add ${level.label}`} onClose={() => setModal(false)} onSave={handleSave} saving={saving}>
          {level.parentField && (
            <Field label={level.parentLabel} required>
              <SelectInput
                value={form[level.parentField] || ''}
                onChange={v => setForm(f => ({ ...f, [level.parentField]: v }))}
                options={parentOptions}
                placeholder={`Select ${level.parentLabel}…`}
              />
            </Field>
          )}
          <Row2>
            <Field label={level.nameLabel} required>
              <TextInput value={form[level.nameField] || ''} onChange={v => setForm(f => ({ ...f, [level.nameField]: v }))} />
            </Field>
            {level.hasCode ? (
              <Field label={level.codeLabel}>
                <TextInput value={form[level.codeField] || ''} onChange={v => setForm(f => ({ ...f, [level.codeField]: v }))} />
              </Field>
            ) : <div />}
          </Row2>
          <Row2>
            <Field label="Latitude"><TextInput type="number" value={form.latitude ?? ''} onChange={v => setForm(f => ({ ...f, latitude: v }))} /></Field>
            <Field label="Longitude"><TextInput type="number" value={form.longitude ?? ''} onChange={v => setForm(f => ({ ...f, longitude: v }))} /></Field>
          </Row2>
        </WfmModal>
      )}
      </>
      )}

      <Toast msg={toast} error={toastErr} />
      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </>
  );
}