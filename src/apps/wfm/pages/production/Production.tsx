import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import WfmDataTable from '../../components/WfmDataTable';
import WfmModal, { Field, TextInput, SelectInput, Row2 } from '../../components/WfmModal';
import MediaManager from '../../components/MediaManager';
import AuditLogPanel from '../../components/AuditLogPanel';
import orgApi from '../../api/orgApi';
import productionMeterApi, { METER_STATUSES } from '../../api/productionMeterApi';

// ═══════════════════════════════════════════════════════════════════════════════
// PRODUCTION — meter inventory lifecycle
//
// Backed live by wfm-service's ProductionMeterController
// (POST /api/wfm/meters/production/**), rewritten to match the current
// production_meter DDL and its 3-stage workflow:
//
//   MANUFACTURER creates a meter  -> status PENDING
//   STORE accepts it              -> status IN_STORE   (Store Accept action)
//   STORE assigns to a CONTRACTOR -> status ASSIGNED    (Assign Contractor action)
//
// mfgId / storeId / contractorId are plain numeric org ids (from wfm_org) —
// once the WFM Organisation list endpoint is wired into a shared picker,
// swap the number inputs below for a searchable select, the same way Master
// Data's parent dropdown works. tenantCode / createdBy / meterStatus (on
// create) are never sent by the client — always stamped server-side.
// ═══════════════════════════════════════════════════════════════════════════════

const METER_TYPES  = ['SINGLE_PHASE', 'THREE_PHASE', 'CT_METER', 'CONSUMER', 'FEEDER', 'DT', 'DTC', 'HTC'];
const SIM_STATUSES = ['ACTIVE', 'INACTIVE'];

const STATUS_COLORS = { PENDING: '#d97706', IN_STORE: '#1a6bff', ASSIGNED: '#16a34a' };

const inp: React.CSSProperties = { padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none', background: '#fff' };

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

const fmtDateTime = (v) => v ? String(v).replace('T', ' ').substring(0, 19) : '—';

const emptyForm = { meterType: 'SINGLE_PHASE', isReturnMeter: false };

const PROD_TABS = [
  { key: 'meters',     label: 'Production Meters', icon: 'ti-package' },
  { key: 'audit-logs', label: 'Audit Logs',         icon: 'ti-history' },
];

export default function Production() {
  const [activeTab, setActiveTab] = useState('meters');
  const [rows,    setRows]    = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [filters, setFilters] = useState<any>({ meterType: '', meterStatus: '', mfgId: '', storeId: '', contractorId: '' });

  // Contractor / Store username options — for the Accept / Assign action modals (username, not raw id).
  const [contractorOptions, setContractorOptions] = useState<any[]>([]);
  const [storeOptions,      setStoreOptions]      = useState<any[]>([]);
  useEffect(() => {
    orgApi.query({ orgType: 'CONTRACTOR', size: 500 }).then(res => setContractorOptions(res?.data || [])).catch(() => {});
    orgApi.query({ orgType: 'STORE', size: 500 }).then(res => setStoreOptions(res?.data || [])).catch(() => {});
  }, []);

  const [modal,   setModal]   = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form,    setForm]    = useState<any>(emptyForm);
  const [saving,  setSaving]  = useState(false);
  const [toast,   setToast]   = useState('');
  const [toastErr,setToastErr]= useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<any>(undefined);

  // Store-accept / Assign-contractor action modals
  const [actionRow,  setActionRow]  = useState<any>(null); // meter row currently being actioned
  const [actionType, setActionType] = useState<any>(null); // 'accept' | 'assign'
  const [actionForm, setActionForm] = useState<any>({});
  const [actionBusy, setActionBusy] = useState(false);

  // Attachments (photos/documents) manager
  const [attachRow, setAttachRow] = useState<any>(null);

  const showToast = (m, isErr = false) => { setToast(m); setToastErr(isErr); setTimeout(() => setToast(''), 3500); };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await productionMeterApi.query({
        meterType: filters.meterType || null,
        meterStatus: filters.meterStatus || null,
        mfgId: filters.mfgId ? Number(filters.mfgId) : null,
        storeId: filters.storeId ? Number(filters.storeId) : null,
        contractorId: filters.contractorId ? Number(filters.contractorId) : null,
        size: 500,
        sortBy: 'meterId',
        direction: 'desc',
      });
      setRows(res?.data || []);
    } catch (ex) {
      setError(ex?.message || 'Failed to load production meters from WFM service.');
      setRows([]);
    }
    setLoading(false);
  }, [filters]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── Add / Edit ──────────────────────────────────────────────────────────
  const openAdd = () => { setEditRow(null); setForm(emptyForm); setModal(true); };

  const openEdit = (row) => {
    setEditRow(row);
    setForm({
      meterNo: row.meterNo || '',
      meterType: row.meterType || '',
      meterMode: row.meterMode || '',
      msisdn: row.msisdn || '',
      iccid: row.iccid || '',
      imsiNo: row.imsiNo || '',
      ipAddress: row.ipAddress || '',
      simNetwork: row.simNetwork || '',
      simStatus: row.simStatus || '',
      gprsSealNo: row.gprsSealNo || '',
      meterSealNo: row.meterSealNo || '',
      meterBoxSealNo: row.meterBoxSealNo || '',
      meterTerminalSealNo: row.meterTerminalSealNo || '',
      boxId: row.boxId || '',
      isReturnMeter: !!row.isReturnMeter,
      remarks: row.remarks || '',
    });
    setModal(true);
  };

  const handleSave = async () => {
    if (!form.meterNo || !form.meterNo.trim()) { showToast('Meter Number is required', true); return; }

    const payload: any = {
      meterNo: form.meterNo.trim(),
      meterType: form.meterType || null,
      meterMode: form.meterMode || null,
      msisdn: form.msisdn || null,
      iccid: form.iccid || null,
      imsiNo: form.imsiNo || null,
      ipAddress: form.ipAddress || null,
      simNetwork: form.simNetwork || null,
      simStatus: form.simStatus || null,
      gprsSealNo: form.gprsSealNo || null,
      meterSealNo: form.meterSealNo || null,
      meterBoxSealNo: form.meterBoxSealNo || null,
      meterTerminalSealNo: form.meterTerminalSealNo || null,
      boxId: form.boxId || null,
      isReturnMeter: !!form.isReturnMeter,
      remarks: form.remarks || null,
    };
    if (editRow) payload.id = editRow.id;

    setSaving(true);
    try {
      if (editRow) await productionMeterApi.update(payload);
      else await productionMeterApi.create(payload);
      setModal(false);
      showToast(`Meter ${editRow ? 'updated' : 'created'} successfully`);
      loadData();
    } catch (ex) {
      showToast(ex?.message || 'Save failed', true);
    }
    setSaving(false);
  };

  // ── Delete ──────────────────────────────────────────────────────────────
  const handleDelete = async (row) => {
    try {
      await productionMeterApi.remove(row.id);
      showToast('Meter deleted');
      loadData();
    } catch (ex) {
      showToast(ex?.message || 'Delete failed', true);
    }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => productionMeterApi.remove(r.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    showToast(failed ? `${rowsToDelete.length - failed} deleted, ${failed} failed` : `${rowsToDelete.length} deleted`, !!failed);
    loadData();
  };

  // ── Bulk import ─────────────────────────────────────────────────────────
  const handleImportClick = () => fileRef.current?.click();

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const res = await productionMeterApi.importFile(file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished');
      loadData();
    } catch (ex) {
      showToast(ex?.message || 'Import failed', true);
    }
    setImporting(false);
  };

  // ── Workflow: Store Accept / Assign Contractor ─────────────────────────
  const openAccept = (row) => { setActionRow(row); setActionType('accept'); setActionForm({ storeUsername: '', remarks: '' }); };
  const openAssign = (row) => { setActionRow(row); setActionType('assign'); setActionForm({ contractorUsername: '', remarks: '' }); };
  const closeAction = () => { setActionRow(null); setActionType(null); setActionForm({}); };

  const submitAction = async () => {
    if (!actionRow) return;
    setActionBusy(true);
    try {
      if (actionType === 'accept') {
        await productionMeterApi.storeAccept(actionRow.id, {
          storeUsername: actionForm.storeUsername || null,
          remarks: actionForm.remarks || '',
        });
        showToast(`Meter ${actionRow.meterNo} accepted into store`);
      } else if (actionType === 'assign') {
        if (!actionForm.contractorUsername) { showToast('Contractor is required', true); setActionBusy(false); return; }
        await productionMeterApi.assignContractor(actionRow.id, {
          contractorUsername: actionForm.contractorUsername,
          remarks: actionForm.remarks || '',
        });
        showToast(`Meter ${actionRow.meterNo} assigned to contractor`);
      }
      closeAction();
      loadData();
    } catch (ex) {
      showToast(ex?.message || 'Action failed', true);
    }
    setActionBusy(false);
  };

  // ── Summary cards (from currently loaded page) ─────────────────────────
  const summary = useMemo(
    () => METER_STATUSES.reduce((acc, s) => { acc[s] = rows.filter(r => r.meterStatus === s).length; return acc; }, {}),
    [rows]
  );

  const columns = [
    { key: 'meterNo',    label: 'Meter No.' },
    { key: 'meterType',  label: 'Type', render: v => v ? <span className="pill pill-blue" style={{ fontSize: 9 }}>{v}</span> : '—' },
    { key: 'meterStatus', label: 'Status', render: v => v ? (
      <span style={{ fontSize: 9, fontWeight: 600, color: STATUS_COLORS[v] || '#64748b', background: `${STATUS_COLORS[v] || '#64748b'}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span>
    ) : '—' },
    { key: 'mfgUsername',        label: 'Manufacturer', render: (v, row) => v || row.mfgId || '—' },
    { key: 'storeUsername',      label: 'Store', render: (v, row) => v || row.storeId || '—' },
    { key: 'contractorUsername', label: 'Contractor', render: (v, row) => v || row.contractorId || '—' },
    { key: 'msisdn',     label: 'MSISDN' },
    { key: 'iccid',      label: 'ICCID' },
    { key: 'ipAddress',  label: 'IP Address' },
    { key: 'isReturnMeter', label: 'Return?', render: v => v ? 'Yes' : 'No' },
    { key: 'storeReceivedAt', label: 'Store Received', render: fmtDateTime },
    { key: 'contractorAssignedAt', label: 'Contractor Assigned', render: fmtDateTime },
    { key: 'createdAt',  label: 'Created At', render: fmtDateTime },
  ];

  return (
    <>
      <div className="page-header">
        <h2>Production</h2>
        <p>Meter inventory: manufacturer creates → store accepts → assigned to contractor</p>
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        {PROD_TABS.map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key)}
            style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              border: `1.5px solid ${activeTab === t.key ? '#0d9488' : 'var(--border)'}`,
              background: activeTab === t.key ? '#0d9488' : '#fff',
              color: activeTab === t.key ? '#fff' : 'var(--text2)', transition: 'all .15s' }}>
            <i className={`ti ${t.icon}`} style={{ fontSize: 13 }} />{t.label}
          </button>
        ))}
      </div>

      {activeTab === 'audit-logs' ? (
        <AuditLogPanel fixedModules={['PRODUCTION_METER']} actionOptions={['CREATE', 'UPDATE', 'DELETE', 'STORE_ACCEPT', 'ASSIGN_CONTRACTOR']} />
      ) : (
    <>
      {/* Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gap: 8, marginBottom: 12 }}>
        {METER_STATUSES.map(s => (
          <div key={s} className="card" style={{ borderBottom: `3px solid ${STATUS_COLORS[s]}`, padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: 'var(--text3)' }}>{s.replace('_', ' ')}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: STATUS_COLORS[s] }}>{(summary[s] || 0).toLocaleString()}</div>
          </div>
        ))}
      </div>

      {/* Import toolbar + filters */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={handleImportFile} />
        <button className="btn-sm" onClick={handleImportClick} disabled={importing}
          style={{ background: '#1a6bff', color: '#fff', border: 'none', fontWeight: 600 }}>
          {importing
            ? <><i className="ti ti-loader-2" style={{ marginRight: 4, animation: 'spin .8s linear infinite' }} />Importing…</>
            : <><i className="ti ti-upload" style={{ marginRight: 4 }} />Import Excel / CSV</>}
        </button>
        <button className="btn-sm" onClick={loadData} disabled={loading} title="Refresh">
          <i className="ti ti-refresh" style={{ animation: loading ? 'spin .8s linear infinite' : 'none' }} />
        </button>
        <a className="btn-sm" href="/templates/wfm-production-meter-upload-template.xlsx" download
          style={{ fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
          <i className="ti ti-download" style={{ marginRight: 4 }} />Download Template
        </a>
        {error && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}><i className="ti ti-alert-triangle" style={{ marginRight: 4 }} />{error}</span>}

        {/* Filters */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <select style={inp} value={filters.meterType} onChange={e => setFilters(f => ({ ...f, meterType: e.target.value }))}>
            <option value="">Meter Type</option>
            {METER_TYPES.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select style={inp} value={filters.meterStatus} onChange={e => setFilters(f => ({ ...f, meterStatus: e.target.value }))}>
            <option value="">Status</option>
            {METER_STATUSES.map(o => <option key={o} value={o}>{o.replace('_', ' ')}</option>)}
          </select>
          <input style={{ ...inp, width: 95 }} type="number" placeholder="Mfg ID" value={filters.mfgId}
            onChange={e => setFilters(f => ({ ...f, mfgId: e.target.value }))} />
          <select style={{ ...inp, width: 150 }} value={filters.storeId}
            onChange={e => setFilters(f => ({ ...f, storeId: e.target.value }))}>
            <option value="">All Stores</option>
            {storeOptions.map(o => <option key={o.id} value={o.id}>{o.orgName}{o.username ? ` (${o.username})` : ''}</option>)}
          </select>
          <select style={{ ...inp, width: 170 }} value={filters.contractorId}
            onChange={e => setFilters(f => ({ ...f, contractorId: e.target.value }))}>
            <option value="">All Contractors</option>
            {contractorOptions.map(o => <option key={o.id} value={o.id}>{o.orgName}{o.username ? ` (${o.username})` : ''}</option>)}
          </select>
        </div>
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

      <div className="card">
        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text3)' }}>
            <i className="ti ti-loader-2" style={{ fontSize: 22, animation: 'spin .8s linear infinite' }} />
            <div style={{ marginTop: 8, fontSize: 12 }}>Loading production meters…</div>
          </div>
        ) : (
          <WfmDataTable
            columns={columns}
            data={rows}
            searchFields={['meterNo', 'msisdn', 'iccid', 'imsiNo', 'ipAddress']}
            onAdd={openAdd}
            onEdit={openEdit}
            onDelete={handleDelete}
            onBulkDelete={handleBulkDelete}
            rowColor={row => STATUS_COLORS[row.meterStatus]}
            accentColor="#0d9488"
            extraActions={row => (
              <>
                <button className="btn-sm" onClick={() => setAttachRow(row)}
                  style={{ padding: '3px 8px', fontSize: 11, color: '#7c3aed', borderColor: '#ddd6fe' }}
                  title="Attachments">
                  <i className="ti ti-paperclip" />
                </button>
                {row.meterStatus === 'PENDING' && (
                  <button className="btn-sm" onClick={() => openAccept(row)}
                    style={{ padding: '3px 8px', fontSize: 11, color: '#1a6bff', borderColor: '#bfdbfe' }}
                    title="Store Accept">
                    <i className="ti ti-package-import" style={{ marginRight: 3 }} />Accept
                  </button>
                )}
                {row.meterStatus === 'IN_STORE' && (
                  <button className="btn-sm" onClick={() => openAssign(row)}
                    style={{ padding: '3px 8px', fontSize: 11, color: '#16a34a', borderColor: '#bbf7d0' }}
                    title="Assign to Contractor">
                    <i className="ti ti-user-check" style={{ marginRight: 3 }} />Assign
                  </button>
                )}
              </>
            )}
          />
        )}
      </div>

      {modal && (
        <WfmModal title={editRow ? 'Edit Meter' : 'Add Meter'} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={620}>
          {editRow && (
            <Row2>
              <Field label="Status">
                <div style={{ padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, background: '#f8fafc', color: 'var(--text2)' }}>
                  {editRow.meterStatus} <span style={{ color: 'var(--text3)' }}>(use Accept / Assign actions to change)</span>
                </div>
              </Field>
              <Field label="Manufacturer Org ID">
                <div style={{ padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, background: '#f8fafc', color: 'var(--text2)' }}>
                  {editRow.mfgId ?? '—'} <span style={{ color: 'var(--text3)' }}>(not editable)</span>
                </div>
              </Field>
            </Row2>
          )}
          <Row2>
            <Field label="Meter Number" required>
              <TextInput value={form.meterNo || ''} onChange={v => setForm(f => ({ ...f, meterNo: v }))} />
            </Field>
            <Field label="Meter Type">
              <SelectInput value={form.meterType || ''} onChange={v => setForm(f => ({ ...f, meterType: v }))} options={METER_TYPES} />
            </Field>
          </Row2>
          <Row2>
            <Field label="Meter Mode"><TextInput value={form.meterMode || ''} onChange={v => setForm(f => ({ ...f, meterMode: v }))} placeholder="e.g. PREPAID" /></Field>
            <Field label="Box ID"><TextInput value={form.boxId || ''} onChange={v => setForm(f => ({ ...f, boxId: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>SIM / Communication</div>
          <Row2>
            <Field label="MSISDN"><TextInput value={form.msisdn || ''} onChange={v => setForm(f => ({ ...f, msisdn: v }))} /></Field>
            <Field label="ICCID"><TextInput value={form.iccid || ''} onChange={v => setForm(f => ({ ...f, iccid: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="IMSI No."><TextInput value={form.imsiNo || ''} onChange={v => setForm(f => ({ ...f, imsiNo: v }))} /></Field>
            <Field label="IP Address"><TextInput value={form.ipAddress || ''} onChange={v => setForm(f => ({ ...f, ipAddress: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="SIM Network"><TextInput value={form.simNetwork || ''} onChange={v => setForm(f => ({ ...f, simNetwork: v }))} placeholder="AIRTEL / JIO" /></Field>
            <Field label="SIM Status"><SelectInput value={form.simStatus || ''} onChange={v => setForm(f => ({ ...f, simStatus: v }))} options={SIM_STATUSES} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Seals</div>
          <Row2>
            <Field label="GPRS Seal No."><TextInput value={form.gprsSealNo || ''} onChange={v => setForm(f => ({ ...f, gprsSealNo: v }))} /></Field>
            <Field label="Meter Seal No."><TextInput value={form.meterSealNo || ''} onChange={v => setForm(f => ({ ...f, meterSealNo: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Meter Box Seal No."><TextInput value={form.meterBoxSealNo || ''} onChange={v => setForm(f => ({ ...f, meterBoxSealNo: v }))} /></Field>
            <Field label="Meter Terminal Seal No."><TextInput value={form.meterTerminalSealNo || ''} onChange={v => setForm(f => ({ ...f, meterTerminalSealNo: v }))} /></Field>
          </Row2>

          <Row2>
            <Field label="Return Meter?">
              <SelectInput
                value={form.isReturnMeter ? 'true' : 'false'}
                onChange={v => setForm(f => ({ ...f, isReturnMeter: v === 'true' }))}
                options={[{ value: 'false', label: 'No' }, { value: 'true', label: 'Yes' }]}
              />
            </Field>
            <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
          </Row2>
        </WfmModal>
      )}

      {/* Store Accept / Assign Contractor action modal */}
      {actionRow && actionType && (
        <WfmModal
          title={actionType === 'accept' ? `Accept Meter ${actionRow.meterNo} into Store` : `Assign Meter ${actionRow.meterNo} to Contractor`}
          onClose={closeAction}
          onSave={submitAction}
          saving={actionBusy}
          width={420}
        >
          {actionType === 'accept' ? (
            <Field label="Store">
              <SelectInput value={actionForm.storeUsername || ''} onChange={v => setActionForm(f => ({ ...f, storeUsername: v }))}
                options={storeOptions.filter(o => o.username).map(o => ({ value: o.username, label: `${o.orgName} (${o.username})` }))}
                placeholder="Leave blank to use your own store" />
            </Field>
          ) : (
            <Field label="Contractor" required>
              <SelectInput value={actionForm.contractorUsername || ''} onChange={v => setActionForm(f => ({ ...f, contractorUsername: v }))}
                options={contractorOptions.filter(o => o.username).map(o => ({ value: o.username, label: `${o.orgName} (${o.username})` }))}
                placeholder="Select a contractor…" />
            </Field>
          )}
          <Field label="Remarks">
            <TextInput value={actionForm.remarks || ''} onChange={v => setActionForm(f => ({ ...f, remarks: v }))} />
          </Field>
        </WfmModal>
      )}

      {attachRow && (
        <MediaManager
          entityType="PRODUCTION_METER"
          entityId={attachRow.id}
          title={`Meter ${attachRow.meterNo} — Attachments`}
          documentTypeOptions={['METER_PHOTO', 'SEAL_PHOTO', 'BOX_PHOTO', 'INSTALLATION_PHOTO', 'OTHER']}
          onClose={() => setAttachRow(null)}
        />
      )}

      <Toast msg={toast} error={toastErr} />
      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </>
      )}
    </>
  );
}
