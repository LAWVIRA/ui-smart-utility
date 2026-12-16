import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router';
import WfmDataTable from '../../components/WfmDataTable';
import WfmModal, { Field, TextInput, Row2 } from '../../components/WfmModal';
import MediaManager from '../../components/MediaManager';
import AuditLogPanel from '../../components/AuditLogPanel';
import { consumerApi, feederConsumerApi, dtConsumerApi } from '../../api/utilityDataApi';

// ═══════════════════════════════════════════════════════════════════════════════
// UTILITY DATA — left-sidebar section, backed live by wfm-service:
//
//   Consumer Data          UtilityConsumerDataController   /api/wfm/utility/consumer/**       (+ /assign-contractor)
//   Feeder Consumer Data   UtilityFeederConsumerDataController /api/wfm/utility/feeder-consumer/**
//   DT Consumer Data       UtilityDtConsumerDataController /api/wfm/utility/dt-consumer/**    (1:1 survey keyed by consumerId)
//   Audit Logs              AuditLogController               /api/wfm/audit-logs/query, filtered to the utility modules,
//                            default date range = today (client-side filter — see auditLogApi.js)
//
// NOTE: field surveys (Consumer/Feeder/DT/DTC/HTC Survey) moved OUT of this
// page into their own top-level nav section — see
// pages/survey-data/SurveyDataPage.js. This page now only covers the 3
// Utility Data tables + their own audit trail.
//
// Consumer/Feeder/DT Consumer Data tabs each have an "Attachments" row action
// (generic MediaManager — upload/view/delete any document against that
// record).
// ═══════════════════════════════════════════════════════════════════════════════

const TABS = [
  { key: 'consumer',         label: 'Consumer Data',         icon: 'ti-users-group' },
  { key: 'feeder-consumer',  label: 'Feeder Consumer Data',  icon: 'ti-bolt' },
  { key: 'dt-consumer',      label: 'DT Consumer Data',      icon: 'ti-transformer' },
  { key: 'audit-logs',       label: 'Audit Logs',            icon: 'ti-history' },
];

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

const inp: React.CSSProperties = { padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none', background: '#fff' };
const fmtDateTime = (v) => v ? String(v).replace('T', ' ').substring(0, 19) : '—';
const useToast = () => {
  const [toast, setToast] = useState('');
  const [err,   setErr]   = useState(false);
  const show = (m, isErr = false) => { setToast(m); setErr(isErr); setTimeout(() => setToast(''), 3500); };
  return [toast, err, show] as const;
};

function ImportBar({ importing, onImportClick, onImportFile, fileRef, templateHref, columns, loading, onRefresh, error }: { importing?: any; onImportClick?: any; onImportFile?: any; fileRef?: any; templateHref?: any; columns?: any; loading?: any; onRefresh?: any; error?: any }) {
  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onImportFile} />
      <button className="btn-sm" onClick={onImportClick} disabled={importing}
        style={{ background: '#1a6bff', color: '#fff', border: 'none', fontWeight: 600 }}>
        {importing
          ? <><i className="ti ti-loader-2" style={{ marginRight: 4, animation: 'spin .8s linear infinite' }} />Importing…</>
          : <><i className="ti ti-upload" style={{ marginRight: 4 }} />Import Excel / CSV</>}
      </button>
      <button className="btn-sm" onClick={onRefresh} disabled={loading} title="Refresh">
        <i className="ti ti-refresh" style={{ animation: loading ? 'spin .8s linear infinite' : 'none' }} />
      </button>
      {templateHref && (
        <a className="btn-sm" href={templateHref} download
          style={{ fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
          <i className="ti ti-download" style={{ marginRight: 4 }} />Download Template
        </a>
      )}
      {columns && <span style={{ fontSize: 10, color: 'var(--text3)' }}>Columns: <code>{columns}</code></span>}
      {error && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600, marginLeft: 'auto' }}><i className="ti ti-alert-triangle" style={{ marginRight: 4 }} />{error}</span>}
    </div>
  );
}

function ImportResultBanner({ result, onDismiss }: { result?: any; onDismiss?: any }) {
  if (!result) return null;
  return (
    <div style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 6, background: result.failureCount ? '#fef2f2' : '#f0fdf4', border: `1px solid ${result.failureCount ? '#fecaca' : '#bbf7d0'}`, fontSize: 11 }}>
      <b>{result.successCount}</b> of <b>{result.totalRows}</b> rows imported successfully.
      {result.failureCount > 0 && (
        <>
          {' '}<b style={{ color: '#dc2626' }}>{result.failureCount} failed.</b>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18, maxHeight: 120, overflowY: 'auto' }}>
            {result.errors?.map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}
          </ul>
        </>
      )}
      <button className="btn-sm" style={{ marginTop: 6, padding: '2px 8px', fontSize: 10 }} onClick={onDismiss}>Dismiss</button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Consumer Data (Utility Consumer Data)
// ═══════════════════════════════════════════════════════════════════════════

const ASSIGNMENT_STATUSES = ['UNASSIGNED', 'ASSIGNED'];
const ASSIGNMENT_COLORS = { UNASSIGNED: '#d97706', ASSIGNED: '#16a34a' };

function ConsumerDataTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<any>({ zone: '', division: '', substation: '', assignmentStatus: '' });

  const [modal, setModal] = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<any>(undefined);

  const [assignRow, setAssignRow] = useState<any>(null);
  const [assignForm, setAssignForm] = useState<any>({ contractorId: '', remarks: '' });
  const [assigning, setAssigning] = useState(false);

  const [attachRow, setAttachRow] = useState<any>(null);

  const [toast, toastErr, showToast] = useToast();

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await consumerApi.query({
        zone: filters.zone || null, division: filters.division || null,
        substation: filters.substation || null, assignmentStatus: filters.assignmentStatus || null,
        size: 500, sortBy: 'consumerId', direction: 'desc',
      });
      setRows(res?.data || []);
    } catch (ex) {
      setError(ex?.message || 'Failed to load consumer data.');
      setRows([]);
    }
    setLoading(false);
  }, [filters]);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => { setEditRow(null); setForm({}); setModal(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ ...row }); setModal(true); };

  const handleSave = async () => {
    if (!form.consumerNo || !form.consumerNo.trim()) { showToast('Consumer Number is required', true); return; }
    const payload = { ...form, consumerNo: form.consumerNo.trim() };
    if (editRow) payload.id = editRow.id;
    setSaving(true);
    try {
      if (editRow) await consumerApi.update(payload);
      else await consumerApi.create(payload);
      setModal(false);
      showToast(`Consumer ${editRow ? 'updated' : 'created'} successfully`);
      loadData();
    } catch (ex) {
      showToast(ex?.message || 'Save failed', true);
    }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    try { await consumerApi.remove(row.id); showToast('Consumer deleted'); loadData(); }
    catch (ex) { showToast(ex?.message || 'Delete failed', true); }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => consumerApi.remove(r.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    showToast(failed ? `${rowsToDelete.length - failed} deleted, ${failed} failed` : `${rowsToDelete.length} deleted`, !!failed);
    loadData();
  };

  const handleImportClick = () => fileRef.current?.click();
  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setImporting(true); setImportResult(null);
    try {
      const res = await consumerApi.importFile(file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished');
      loadData();
    } catch (ex) { showToast(ex?.message || 'Import failed', true); }
    setImporting(false);
  };

  const openAssign = (row) => { setAssignRow(row); setAssignForm({ contractorId: '', remarks: '' }); };
  const submitAssign = async () => {
    if (!assignForm.contractorId) { showToast('Contractor ID is required', true); return; }
    setAssigning(true);
    try {
      await consumerApi.assignContractor(assignRow.id, Number(assignForm.contractorId), assignForm.remarks || '');
      showToast(`Consumer ${assignRow.consumerNo} assigned to contractor`);
      setAssignRow(null);
      loadData();
    } catch (ex) { showToast(ex?.message || 'Assign failed', true); }
    setAssigning(false);
  };

  const columns = [
    { key: 'consumerNo', label: 'Consumer No.' },
    { key: 'consumerName', label: 'Consumer Name' },
    { key: 'consumerMobileNo', label: 'Mobile' },
    { key: 'zone', label: 'Zone' },
    { key: 'division', label: 'Division' },
    { key: 'substation', label: 'Substation' },
    { key: 'district', label: 'District' },
    { key: 'assignmentStatus', label: 'Assignment', render: v => v ? (
      <span style={{ fontSize: 9, fontWeight: 600, color: ASSIGNMENT_COLORS[v] || '#64748b', background: `${ASSIGNMENT_COLORS[v] || '#64748b'}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span>
    ) : '—' },
    { key: 'assignedContractorName', label: 'Contractor', render: v => v || '—' },
    { key: 'createdAt', label: 'Created At', render: fmtDateTime },
  ];

  return (
    <>
      <ImportBar importing={importing} onImportClick={handleImportClick} onImportFile={handleImportFile} fileRef={fileRef}
        templateHref="/templates/wfm-utility-consumer-upload-template.xlsx"
        columns="consumerNo, zone, zoneCode, circleWise, circleCode, division, divisionCode, subdivision, subdivisionCode, substation, substationCode, dtFeeder, dtFeederCode, dtName, dtCode, consumerName, consumerResponse, consumerRelativeName, identityType, aadharNo, consumerMobileNo, consumerAddress, correctConsumerAddress, district"
        loading={loading} onRefresh={loadData} error={error} />

      <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
        <input style={{ ...inp, width: 130 }} placeholder="Zone" value={filters.zone} onChange={e => setFilters(f => ({ ...f, zone: e.target.value }))} />
        <input style={{ ...inp, width: 150 }} placeholder="Division" value={filters.division} onChange={e => setFilters(f => ({ ...f, division: e.target.value }))} />
        <input style={{ ...inp, width: 150 }} placeholder="Substation" value={filters.substation} onChange={e => setFilters(f => ({ ...f, substation: e.target.value }))} />
        <select style={inp} value={filters.assignmentStatus} onChange={e => setFilters(f => ({ ...f, assignmentStatus: e.target.value }))}>
          <option value="">All Assignment Status</option>
          {ASSIGNMENT_STATUSES.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>

      <ImportResultBanner result={importResult} onDismiss={() => setImportResult(null)} />

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['consumerNo', 'consumerName', 'consumerMobileNo', 'aadharNo']}
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          accentColor="#0d9488"
          extraActions={row => (
            <>
              <button className="btn-sm" onClick={() => setAttachRow(row)}
                style={{ padding: '3px 8px', fontSize: 11, color: '#1a6bff', borderColor: '#bfdbfe' }} title="Attachments">
                <i className="ti ti-paperclip" />
              </button>
              <button className="btn-sm" onClick={() => openAssign(row)}
                style={{ padding: '3px 8px', fontSize: 11, color: '#7c3aed', borderColor: '#ddd6fe' }} title="Assign to Contractor">
                <i className="ti ti-user-check" style={{ marginRight: 3 }} />Assign
              </button>
            </>
          )}
        />
      </div>

      {modal && (
        <WfmModal title={editRow ? 'Edit Consumer' : 'Add Consumer'} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={640}>
          <Row2>
            <Field label="Consumer No." required><TextInput value={form.consumerNo || ''} onChange={v => setForm(f => ({ ...f, consumerNo: v }))} /></Field>
            <Field label="Consumer Name"><TextInput value={form.consumerName || ''} onChange={v => setForm(f => ({ ...f, consumerName: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Consumer Relative Name"><TextInput value={form.consumerRelativeName || ''} onChange={v => setForm(f => ({ ...f, consumerRelativeName: v }))} /></Field>
            <Field label="Consumer Mobile No."><TextInput value={form.consumerMobileNo || ''} onChange={v => setForm(f => ({ ...f, consumerMobileNo: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Identity Type"><TextInput value={form.identityType || ''} onChange={v => setForm(f => ({ ...f, identityType: v }))} placeholder="AADHAR" /></Field>
            <Field label="Aadhar No."><TextInput value={form.aadharNo || ''} onChange={v => setForm(f => ({ ...f, aadharNo: v }))} /></Field>
          </Row2>
          <Field label="Consumer Response"><TextInput value={form.consumerResponse || ''} onChange={v => setForm(f => ({ ...f, consumerResponse: v }))} /></Field>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Hierarchy</div>
          <Row2>
            <Field label="Zone"><TextInput value={form.zone || ''} onChange={v => setForm(f => ({ ...f, zone: v }))} /></Field>
            <Field label="Zone Code"><TextInput value={form.zoneCode || ''} onChange={v => setForm(f => ({ ...f, zoneCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Circle"><TextInput value={form.circleWise || ''} onChange={v => setForm(f => ({ ...f, circleWise: v }))} /></Field>
            <Field label="Circle Code"><TextInput value={form.circleCode || ''} onChange={v => setForm(f => ({ ...f, circleCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Division"><TextInput value={form.division || ''} onChange={v => setForm(f => ({ ...f, division: v }))} /></Field>
            <Field label="Division Code"><TextInput value={form.divisionCode || ''} onChange={v => setForm(f => ({ ...f, divisionCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Subdivision"><TextInput value={form.subdivision || ''} onChange={v => setForm(f => ({ ...f, subdivision: v }))} /></Field>
            <Field label="Subdivision Code"><TextInput value={form.subdivisionCode || ''} onChange={v => setForm(f => ({ ...f, subdivisionCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Substation"><TextInput value={form.substation || ''} onChange={v => setForm(f => ({ ...f, substation: v }))} /></Field>
            <Field label="Substation Code"><TextInput value={form.substationCode || ''} onChange={v => setForm(f => ({ ...f, substationCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="DT / Feeder"><TextInput value={form.dtFeeder || ''} onChange={v => setForm(f => ({ ...f, dtFeeder: v }))} /></Field>
            <Field label="DT / Feeder Code"><TextInput value={form.dtFeederCode || ''} onChange={v => setForm(f => ({ ...f, dtFeederCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="DT Name"><TextInput value={form.dtName || ''} onChange={v => setForm(f => ({ ...f, dtName: v }))} /></Field>
            <Field label="DT Code"><TextInput value={form.dtCode || ''} onChange={v => setForm(f => ({ ...f, dtCode: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Address</div>
          <Field label="Consumer Address"><TextInput value={form.consumerAddress || ''} onChange={v => setForm(f => ({ ...f, consumerAddress: v }))} /></Field>
          <Field label="Correct Consumer Address"><TextInput value={form.correctConsumerAddress || ''} onChange={v => setForm(f => ({ ...f, correctConsumerAddress: v }))} /></Field>
          <Field label="District"><TextInput value={form.district || ''} onChange={v => setForm(f => ({ ...f, district: v }))} /></Field>
        </WfmModal>
      )}

      {assignRow && (
        <WfmModal title={`Assign Consumer ${assignRow.consumerNo} to Contractor`} onClose={() => setAssignRow(null)} onSave={submitAssign} saving={assigning} width={400}>
          <Field label="Contractor Org ID" required>
            <TextInput type="number" value={assignForm.contractorId} onChange={v => setAssignForm(f => ({ ...f, contractorId: v }))} />
          </Field>
          <Field label="Remarks"><TextInput value={assignForm.remarks} onChange={v => setAssignForm(f => ({ ...f, remarks: v }))} /></Field>
        </WfmModal>
      )}

      {attachRow && (
        <MediaManager entityType="UTILITY_CONSUMER_DATA" entityId={attachRow.id}
          title={`Consumer ${attachRow.consumerNo} — Attachments`}
          documentTypeOptions={['IDENTITY_PROOF', 'ADDRESS_PROOF', 'SITE_PHOTO', 'OTHER']}
          onClose={() => setAttachRow(null)} />
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Feeder Consumer Data
// ═══════════════════════════════════════════════════════════════════════════

function FeederConsumerDataTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [modal, setModal] = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<any>(undefined);

  const [attachRow, setAttachRow] = useState<any>(null);

  const [toast, toastErr, showToast] = useToast();

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await feederConsumerApi.query({ size: 500, sortBy: 'feederConsumerId', direction: 'desc' });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load feeder consumer data.'); setRows([]); }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => { setEditRow(null); setForm({}); setModal(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ ...row }); setModal(true); };

  const numOrNull = (v) => (v === '' || v === undefined || v === null) ? null : Number(v);

  const handleSave = async () => {
    const payload = {
      ...form,
      latitude: numOrNull(form.latitude), longitude: numOrNull(form.longitude),
      divisionId: numOrNull(form.divisionId), subdivisionId: numOrNull(form.subdivisionId),
      feedingSubstationId: numOrNull(form.feedingSubstationId), meterId: numOrNull(form.meterId),
      urbanConsumers: numOrNull(form.urbanConsumers) ?? 0, ruralConsumers: numOrNull(form.ruralConsumers) ?? 0,
      industrialConsumers: numOrNull(form.industrialConsumers) ?? 0, agriculturalConsumers: numOrNull(form.agriculturalConsumers) ?? 0,
      priorityConsumers: numOrNull(form.priorityConsumers) ?? 0,
    };
    if (editRow) payload.id = editRow.id;
    setSaving(true);
    try {
      if (editRow) await feederConsumerApi.update(payload);
      else await feederConsumerApi.create(payload);
      setModal(false);
      showToast(`Record ${editRow ? 'updated' : 'created'} successfully`);
      loadData();
    } catch (ex) { showToast(ex?.message || 'Save failed', true); }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    try { await feederConsumerApi.remove(row.id); showToast('Record deleted'); loadData(); }
    catch (ex) { showToast(ex?.message || 'Delete failed', true); }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => feederConsumerApi.remove(r.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    showToast(failed ? `${rowsToDelete.length - failed} deleted, ${failed} failed` : `${rowsToDelete.length} deleted`, !!failed);
    loadData();
  };

  const handleImportClick = () => fileRef.current?.click();
  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setImporting(true); setImportResult(null);
    try {
      const res = await feederConsumerApi.importFile(file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished');
      loadData();
    } catch (ex) { showToast(ex?.message || 'Import failed', true); }
    setImporting(false);
  };

  const columns = [
    { key: 'feedingSubstationName', label: 'Feeding Substation' },
    { key: 'circleName', label: 'Circle' },
    { key: 'divisionName', label: 'Division' },
    { key: 'districtName', label: 'District' },
    { key: 'urbanConsumers', label: 'Urban' },
    { key: 'ruralConsumers', label: 'Rural' },
    { key: 'industrialConsumers', label: 'Industrial' },
    { key: 'agriculturalConsumers', label: 'Agricultural' },
    { key: 'priorityConsumers', label: 'Priority' },
    { key: 'meterNo', label: 'Meter No.' },
    { key: 'createdAt', label: 'Created At', render: fmtDateTime },
  ];

  return (
    <>
      <ImportBar importing={importing} onImportClick={handleImportClick} onImportFile={handleImportFile} fileRef={fileRef}
        templateHref="/templates/wfm-utility-feeder-consumer-upload-template.xlsx"
        columns="districtName, blockName, latitude, longitude, circleName, divisionName, divisionId, subdivisionName, subdivisionId, feedingSubstationName, feedingSubstationId, urbanConsumers, ruralConsumers, industrialConsumers, agriculturalConsumers, priorityConsumers, remarks, meterId, meterNo, meterType"
        loading={loading} onRefresh={loadData} error={error} />

      <ImportResultBanner result={importResult} onDismiss={() => setImportResult(null)} />

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['feedingSubstationName', 'circleName', 'districtName', 'meterNo']}
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          accentColor="#1a6bff"
          extraActions={row => (
            <button className="btn-sm" onClick={() => setAttachRow(row)}
              style={{ padding: '3px 8px', fontSize: 11, color: '#1a6bff', borderColor: '#bfdbfe' }} title="Attachments">
              <i className="ti ti-paperclip" />
            </button>
          )}
        />
      </div>

      {modal && (
        <WfmModal title={editRow ? 'Edit Feeder Consumer Record' : 'Add Feeder Consumer Record'} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={640}>
          <Row2>
            <Field label="District Name"><TextInput value={form.districtName || ''} onChange={v => setForm(f => ({ ...f, districtName: v }))} /></Field>
            <Field label="Block Name"><TextInput value={form.blockName || ''} onChange={v => setForm(f => ({ ...f, blockName: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Latitude"><TextInput type="number" value={form.latitude ?? ''} onChange={v => setForm(f => ({ ...f, latitude: v }))} /></Field>
            <Field label="Longitude"><TextInput type="number" value={form.longitude ?? ''} onChange={v => setForm(f => ({ ...f, longitude: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Circle Name"><TextInput value={form.circleName || ''} onChange={v => setForm(f => ({ ...f, circleName: v }))} /></Field>
            <div />
          </Row2>
          <Row2>
            <Field label="Division Name"><TextInput value={form.divisionName || ''} onChange={v => setForm(f => ({ ...f, divisionName: v }))} /></Field>
            <Field label="Division ID"><TextInput type="number" value={form.divisionId ?? ''} onChange={v => setForm(f => ({ ...f, divisionId: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Subdivision Name"><TextInput value={form.subdivisionName || ''} onChange={v => setForm(f => ({ ...f, subdivisionName: v }))} /></Field>
            <Field label="Subdivision ID"><TextInput type="number" value={form.subdivisionId ?? ''} onChange={v => setForm(f => ({ ...f, subdivisionId: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Feeding Substation Name"><TextInput value={form.feedingSubstationName || ''} onChange={v => setForm(f => ({ ...f, feedingSubstationName: v }))} /></Field>
            <Field label="Feeding Substation ID"><TextInput type="number" value={form.feedingSubstationId ?? ''} onChange={v => setForm(f => ({ ...f, feedingSubstationId: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Consumer Mix</div>
          <Row2>
            <Field label="Urban Consumers"><TextInput type="number" value={form.urbanConsumers ?? ''} onChange={v => setForm(f => ({ ...f, urbanConsumers: v }))} /></Field>
            <Field label="Rural Consumers"><TextInput type="number" value={form.ruralConsumers ?? ''} onChange={v => setForm(f => ({ ...f, ruralConsumers: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Industrial Consumers"><TextInput type="number" value={form.industrialConsumers ?? ''} onChange={v => setForm(f => ({ ...f, industrialConsumers: v }))} /></Field>
            <Field label="Agricultural Consumers"><TextInput type="number" value={form.agriculturalConsumers ?? ''} onChange={v => setForm(f => ({ ...f, agriculturalConsumers: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Priority Consumers"><TextInput type="number" value={form.priorityConsumers ?? ''} onChange={v => setForm(f => ({ ...f, priorityConsumers: v }))} /></Field>
            <div />
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Meter</div>
          <Row2>
            <Field label="Meter ID"><TextInput type="number" value={form.meterId ?? ''} onChange={v => setForm(f => ({ ...f, meterId: v }))} /></Field>
            <Field label="Meter No."><TextInput value={form.meterNo || ''} onChange={v => setForm(f => ({ ...f, meterNo: v }))} /></Field>
          </Row2>
          <Field label="Meter Type"><TextInput value={form.meterType || ''} onChange={v => setForm(f => ({ ...f, meterType: v }))} /></Field>
          <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
        </WfmModal>
      )}

      {attachRow && (
        <MediaManager entityType="UTILITY_FEEDER_CONSUMER_DATA" entityId={attachRow.id}
          title={`Feeder Consumer Record — Attachments`}
          documentTypeOptions={['SITE_PHOTO', 'SURVEY_DOCUMENT', 'OTHER']}
          onClose={() => setAttachRow(null)} />
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — DT Consumer Data (1:1 technical survey keyed by consumerId)
// ═══════════════════════════════════════════════════════════════════════════

function DtConsumerDataTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [modal, setModal] = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<any>(undefined);

  const [attachRow, setAttachRow] = useState<any>(null);

  const [toast, toastErr, showToast] = useToast();

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await dtConsumerApi.query({ size: 500, sortBy: 'consumerId', direction: 'desc' });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load DT consumer survey data.'); setRows([]); }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => { setEditRow(null); setForm({}); setModal(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ ...row }); setModal(true); };

  const handleSave = async () => {
    if (!form.consumerId) { showToast('Consumer ID is required — the consumer record must already exist', true); return; }
    const payload = { ...form, consumerId: Number(form.consumerId), noOfLtctAvailable: form.noOfLtctAvailable ? Number(form.noOfLtctAvailable) : null, noOfLugs: form.noOfLugs ? Number(form.noOfLugs) : null };
    setSaving(true);
    try {
      if (editRow) await dtConsumerApi.update(payload);
      else await dtConsumerApi.create(payload);
      setModal(false);
      showToast(`Survey ${editRow ? 'updated' : 'created'} successfully`);
      loadData();
    } catch (ex) { showToast(ex?.message || 'Save failed', true); }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    try { await dtConsumerApi.remove(row.consumerId); showToast('Survey deleted'); loadData(); }
    catch (ex) { showToast(ex?.message || 'Delete failed', true); }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => dtConsumerApi.remove(r.consumerId)));
    const failed = results.filter(r => r.status === 'rejected').length;
    showToast(failed ? `${rowsToDelete.length - failed} deleted, ${failed} failed` : `${rowsToDelete.length} deleted`, !!failed);
    loadData();
  };

  const handleImportClick = () => fileRef.current?.click();
  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setImporting(true); setImportResult(null);
    try {
      const res = await dtConsumerApi.importFile(file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished');
      loadData();
    } catch (ex) { showToast(ex?.message || 'Import failed', true); }
    setImporting(false);
  };

  const columns = [
    { key: 'consumerId', label: 'Consumer ID' },
    { key: 'meterAvailable', label: 'Meter Available' },
    { key: 'meterManufacturer', label: 'Manufacturer' },
    { key: 'meterType', label: 'Meter Type' },
    { key: 'meterWorking', label: 'Working?' },
    { key: 'gprsSignalStrengthAirtel', label: 'GPRS (Airtel)' },
    { key: 'gprsSignalStrengthJio', label: 'GPRS (Jio)' },
    { key: 'createdAt', label: 'Created At', render: fmtDateTime },
  ];

  return (
    <>
      <ImportBar importing={importing} onImportClick={handleImportClick} onImportFile={handleImportFile} fileRef={fileRef}
        templateHref="/templates/wfm-utility-dt-consumer-upload-template.xlsx"
        columns="consumerId (required), meterAvailable, meterManufacturer, meterRating, meterType, meterWorking, meterBoxAvailable, ttbAvailable, ltctAvailable, noOfLtctAvailable, ltctMake, ltctRating, ltctType, ltctMeterFittedInSmc, ltPowerCableAvailable, cableSize, ltPowerCableType, ltPowerCableRating, ltPowerCableTerminatingAt, existingLtCableSuitable, aluminiumCableLugsRequired, lugSize, noOfLugs, gprsSignalStrengthAirtel, gprsSignalStrengthJio, remarks"
        loading={loading} onRefresh={loadData} error={error} />

      <div style={{ fontSize: 10, color: 'var(--text3)', marginBottom: 8 }}>
        <i className="ti ti-info-circle" style={{ marginRight: 4 }} />
        Each survey is a 1:1 technical extension of an existing Consumer Data record — create the consumer first, then add its DT survey here using the same Consumer ID.
      </div>

      <ImportResultBanner result={importResult} onDismiss={() => setImportResult(null)} />

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['meterManufacturer', 'meterType']}
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          accentColor="#7c3aed"
          extraActions={row => (
            <button className="btn-sm" onClick={() => setAttachRow(row)}
              style={{ padding: '3px 8px', fontSize: 11, color: '#7c3aed', borderColor: '#ddd6fe' }} title="Attachments">
              <i className="ti ti-paperclip" />
            </button>
          )}
        />
      </div>

      {modal && (
        <WfmModal title={editRow ? `Edit DT Survey (Consumer ${editRow.consumerId})` : 'Add DT Survey'} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={640}>
          <Field label="Consumer ID" required>
            <TextInput type="number" value={form.consumerId ?? ''} onChange={v => setForm(f => ({ ...f, consumerId: v }))}
              placeholder="Existing consumer's ID" />
            {!!editRow && <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 3 }}>Not editable once created.</div>}
          </Field>

          <Row2>
            <Field label="Meter Available"><TextInput value={form.meterAvailable || ''} onChange={v => setForm(f => ({ ...f, meterAvailable: v }))} placeholder="YES / NO" /></Field>
            <Field label="Meter Working"><TextInput value={form.meterWorking || ''} onChange={v => setForm(f => ({ ...f, meterWorking: v }))} placeholder="YES / NO" /></Field>
          </Row2>
          <Row2>
            <Field label="Meter Manufacturer"><TextInput value={form.meterManufacturer || ''} onChange={v => setForm(f => ({ ...f, meterManufacturer: v }))} /></Field>
            <Field label="Meter Rating"><TextInput value={form.meterRating || ''} onChange={v => setForm(f => ({ ...f, meterRating: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Meter Type"><TextInput value={form.meterType || ''} onChange={v => setForm(f => ({ ...f, meterType: v }))} /></Field>
            <Field label="Meter Box Available"><TextInput value={form.meterBoxAvailable || ''} onChange={v => setForm(f => ({ ...f, meterBoxAvailable: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>TTB / LTCT</div>
          <Row2>
            <Field label="TTB Available"><TextInput value={form.ttbAvailable || ''} onChange={v => setForm(f => ({ ...f, ttbAvailable: v }))} /></Field>
            <Field label="LTCT Available"><TextInput value={form.ltctAvailable || ''} onChange={v => setForm(f => ({ ...f, ltctAvailable: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="No. of LTCT Available"><TextInput type="number" value={form.noOfLtctAvailable ?? ''} onChange={v => setForm(f => ({ ...f, noOfLtctAvailable: v }))} /></Field>
            <Field label="LTCT Make"><TextInput value={form.ltctMake || ''} onChange={v => setForm(f => ({ ...f, ltctMake: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="LTCT Rating"><TextInput value={form.ltctRating || ''} onChange={v => setForm(f => ({ ...f, ltctRating: v }))} /></Field>
            <Field label="LTCT Type"><TextInput value={form.ltctType || ''} onChange={v => setForm(f => ({ ...f, ltctType: v }))} /></Field>
          </Row2>
          <Field label="LTCT Meter Fitted in SMC"><TextInput value={form.ltctMeterFittedInSmc || ''} onChange={v => setForm(f => ({ ...f, ltctMeterFittedInSmc: v }))} /></Field>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>LT Power Cable</div>
          <Row2>
            <Field label="LT Power Cable Available"><TextInput value={form.ltPowerCableAvailable || ''} onChange={v => setForm(f => ({ ...f, ltPowerCableAvailable: v }))} /></Field>
            <Field label="Cable Size"><TextInput value={form.cableSize || ''} onChange={v => setForm(f => ({ ...f, cableSize: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="LT Power Cable Type"><TextInput value={form.ltPowerCableType || ''} onChange={v => setForm(f => ({ ...f, ltPowerCableType: v }))} /></Field>
            <Field label="LT Power Cable Rating"><TextInput value={form.ltPowerCableRating || ''} onChange={v => setForm(f => ({ ...f, ltPowerCableRating: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Terminating At"><TextInput value={form.ltPowerCableTerminatingAt || ''} onChange={v => setForm(f => ({ ...f, ltPowerCableTerminatingAt: v }))} /></Field>
            <Field label="Existing LT Cable Suitable"><TextInput value={form.existingLtCableSuitable || ''} onChange={v => setForm(f => ({ ...f, existingLtCableSuitable: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Aluminium Cable Lugs Required"><TextInput value={form.aluminiumCableLugsRequired || ''} onChange={v => setForm(f => ({ ...f, aluminiumCableLugsRequired: v }))} /></Field>
            <Field label="Lug Size"><TextInput value={form.lugSize || ''} onChange={v => setForm(f => ({ ...f, lugSize: v }))} /></Field>
          </Row2>
          <Field label="No. of Lugs"><TextInput type="number" value={form.noOfLugs ?? ''} onChange={v => setForm(f => ({ ...f, noOfLugs: v }))} /></Field>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>GPRS Signal</div>
          <Row2>
            <Field label="Signal Strength (Airtel)"><TextInput value={form.gprsSignalStrengthAirtel || ''} onChange={v => setForm(f => ({ ...f, gprsSignalStrengthAirtel: v }))} /></Field>
            <Field label="Signal Strength (Jio)"><TextInput value={form.gprsSignalStrengthJio || ''} onChange={v => setForm(f => ({ ...f, gprsSignalStrengthJio: v }))} /></Field>
          </Row2>
          <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
        </WfmModal>
      )}

      {attachRow && (
        <MediaManager entityType="UTILITY_DT_CONSUMER_DATA" entityId={attachRow.consumerId}
          title={`DT Survey (Consumer ${attachRow.consumerId}) — Attachments`}
          documentTypeOptions={['DT_PHOTO', 'CABLE_PHOTO', 'OTHER']}
          onClose={() => setAttachRow(null)} />
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Consumer Survey
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Audit Logs (Utility Consumer / Feeder-Consumer / DT-Consumer Data
// modules only — survey audit logs moved to SurveyDataPage.js's own Audit
// Logs tab). Default date range = today.
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Audit Logs (Utility Consumer / Feeder-Consumer / DT-Consumer Data
// modules only — survey audit logs live in Survey Data's own Audit Logs tab.
// Thin wrapper around the shared AuditLogPanel — see components/AuditLogPanel.js.
// ═══════════════════════════════════════════════════════════════════════════

const UTILITY_MODULE_OPTIONS = [
  { value: 'UTILITY_CONSUMER', label: 'Consumer Data' },
  { value: 'UTILITY_FEEDER_CONSUMER', label: 'Feeder Consumer Data' },
  { value: 'UTILITY_DT_CONSUMER', label: 'DT Consumer Data' },
];
const UTILITY_MODULES = UTILITY_MODULE_OPTIONS.map(o => o.value);
const UTILITY_ACTIONS = ['CREATE', 'UPDATE', 'DELETE'];

function UtilityAuditLogsTab() {
  return <AuditLogPanel fixedModules={UTILITY_MODULES} moduleOptions={UTILITY_MODULE_OPTIONS} actionOptions={UTILITY_ACTIONS} />;
}

// ═══════════════════════════════════════════════════════════════════════════
// Main page — tab switcher
// ═══════════════════════════════════════════════════════════════════════════

export default function UtilityDataPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const initialTab = TABS.some(t => t.key === section) ? section : 'consumer';
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (section && TABS.some(t => t.key === section) && section !== activeTab) setActiveTab(section);
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeTab = (key) => { setActiveTab(key); navigate(`/wfm/utility-data/${key}`); };

  return (
    <>
      <div className="page-header">
        <h2>Utility Data</h2>
        <p>Consumer, feeder-consumer, and DT-level utility data, plus the related audit trail</p>
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        {TABS.map(t => (
          <button key={t.key} onClick={() => changeTab(t.key)}
            style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              border: `1.5px solid ${activeTab === t.key ? '#0d9488' : 'var(--border)'}`,
              background: activeTab === t.key ? '#0d9488' : '#fff',
              color: activeTab === t.key ? '#fff' : 'var(--text2)', transition: 'all .15s' }}>
            <i className={`ti ${t.icon}`} style={{ fontSize: 13 }} />{t.label}
          </button>
        ))}
      </div>

      {activeTab === 'consumer'         && <ConsumerDataTab />}
      {activeTab === 'feeder-consumer'  && <FeederConsumerDataTab />}
      {activeTab === 'dt-consumer'      && <DtConsumerDataTab />}
      {activeTab === 'audit-logs'       && <UtilityAuditLogsTab />}

      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </>
  );
}
