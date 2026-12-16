import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router';
import WfmDataTable from '../../components/WfmDataTable';
import WfmModal, { Field, TextInput, Row2 } from '../../components/WfmModal';
import MediaThumb from '../../components/MediaThumb';
import AuditLogPanel from '../../components/AuditLogPanel';
import { consumerSurveyApi, feederSurveyApi, dtSurveyApi, dtcSurveyApi } from '../../api/surveyApi';

// ═══════════════════════════════════════════════════════════════════════════════
// SURVEY DATA — its own top-level left-sidebar section, backed live by wfm-service:
//
//   Consumer Survey   ConsumerSurveyController   /api/wfm/surveys/consumer/**   (+ /approve, /reject)
//   Feeder Survey     FeederSurveyController      /api/wfm/surveys/feeder/**      (+ /approve, /reject)
//   DT Survey          DtSurveyController          /api/wfm/surveys/dt/**           (multipart, photos, + /approve, /reject)
//   DTC Survey          DtcSurveyController         /api/wfm/surveys/dtc/**          (multipart, photos, + /approve, /reject)
//   HTC Survey           — NOT YET AVAILABLE. No backend controller exists (no
//                         htc_survey DDL has been provided). Shown as an honest
//                         placeholder tab, not fake/mock data.
//   Audit Logs             AuditLogController          /api/wfm/audit-logs/query, filtered to the SURVEY
//                         module, default date range = today
//
// Previously these 5 tabs lived inside Utility Data — moved out into their own
// section. Utility Data now only covers Consumer/Feeder-Consumer/DT-Consumer
// Data — see pages/utility-data/UtilityDataPage.js.
//
// DT Survey / DTC Survey have DEDICATED photo pickers in their Add/Edit forms
// (not a generic attachment manager), because the backend requires those
// specific legacy photo fields as named multipart parts on create/update —
// see surveyApi.js's dtCreate/dtUpdate/dtcCreate/dtcUpdate.
// ═══════════════════════════════════════════════════════════════════════════════

const TABS = [
  { key: 'consumer-survey',  label: 'Consumer Survey',       icon: 'ti-clipboard-check' },
  { key: 'feeder-survey',    label: 'Feeder Survey',         icon: 'ti-clipboard-check' },
  { key: 'dt-survey',        label: 'DT Survey',             icon: 'ti-clipboard-check' },
  { key: 'dtc-survey',       label: 'DTC Survey',            icon: 'ti-clipboard-check' },
  { key: 'htc-survey',       label: 'HTC Survey',            icon: 'ti-clipboard-x' },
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

const SURVEY_STATUS_COLORS = { PENDING: '#d97706', APPROVED: '#16a34a', REJECTED: '#dc2626' };

function StatusPill({ v }: { v?: any }): any {
  if (!v) return '—';
  const c = SURVEY_STATUS_COLORS[v] || '#64748b';
  return <span style={{ fontSize: 9, fontWeight: 600, color: c, background: `${c}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span>;
}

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

/** Shared reject-reason modal — every survey's /reject requires a non-blank reason. */
function RejectModal({ title, onClose, onConfirm, busy }: { title?: any; onClose?: any; onConfirm?: any; busy?: any }) {
  const [reason, setReason] = useState('');
  return (
    <WfmModal title={title} onClose={onClose} onSave={() => reason.trim() && onConfirm(reason.trim())} saving={busy} width={420}>
      <Field label="Rejection Reason" required>
        <TextInput value={reason} onChange={setReason} placeholder="Why is this survey being rejected?" />
      </Field>
    </WfmModal>
  );
}

function ConsumerSurveyTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modal, setModal] = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<any>(undefined);

  const [rejectRow, setRejectRow] = useState<any>(null);
  const [busyId, setBusyId] = useState<any>(null);

  const [toast, toastErr, showToast] = useToast();

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await consumerSurveyApi.query({ surveyStatus: statusFilter || null, size: 500, sortBy: 'surveyId', direction: 'desc' });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load consumer surveys.'); setRows([]); }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => { setEditRow(null); setForm({}); setModal(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ ...row }); setModal(true); };

  const handleSave = async () => {
    if (!form.consumerId || !String(form.consumerId).trim()) { showToast('Consumer ID is required', true); return; }
    if (form.latitude === undefined || form.latitude === '' || form.longitude === undefined || form.longitude === '') {
      showToast('Latitude and Longitude are required', true); return;
    }
    const payload = { ...form, latitude: Number(form.latitude), longitude: Number(form.longitude) };
    if (editRow) payload.id = editRow.id;
    setSaving(true);
    try {
      if (editRow) await consumerSurveyApi.update(payload);
      else await consumerSurveyApi.create(payload);
      setModal(false);
      showToast(`Survey ${editRow ? 'updated' : 'submitted'} successfully`);
      loadData();
    } catch (ex) { showToast(ex?.message || 'Save failed', true); }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    try { await consumerSurveyApi.remove(row.id); showToast('Survey deleted'); loadData(); }
    catch (ex) { showToast(ex?.message || 'Delete failed', true); }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => consumerSurveyApi.remove(r.id)));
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
      const res = await consumerSurveyApi.importFile(file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished');
      loadData();
    } catch (ex) { showToast(ex?.message || 'Import failed', true); }
    setImporting(false);
  };

  const handleApprove = async (row) => {
    setBusyId(row.id);
    try { await consumerSurveyApi.approve(row.id); showToast(`Survey ${row.id} approved`); loadData(); }
    catch (ex) { showToast(ex?.message || 'Approve failed', true); }
    setBusyId(null);
  };
  const handleReject = async (reason) => {
    setBusyId(rejectRow.id);
    try { await consumerSurveyApi.reject(rejectRow.id, reason); showToast(`Survey ${rejectRow.id} rejected`); setRejectRow(null); loadData(); }
    catch (ex) { showToast(ex?.message || 'Reject failed', true); }
    setBusyId(null);
  };

  const columns = [
    { key: 'consumerId', label: 'Consumer ID' },
    { key: 'consumerName', label: 'Consumer Name', render: v => v || '—' },
    { key: 'consumerMobileNo', label: 'Mobile', render: v => v || '—' },
    { key: 'zoneName', label: 'Zone', render: v => v || '—' },
    { key: 'divisionName', label: 'Division', render: v => v || '—' },
    { key: 'surveyStatus', label: 'Status', render: v => <StatusPill v={v} /> },
    { key: 'surveyAgency', label: 'Agency', render: v => v || '—' },
    { key: 'createdAt', label: 'Submitted', render: fmtDateTime },
  ];

  return (
    <>
      <ImportBar importing={importing} onImportClick={handleImportClick} onImportFile={handleImportFile} fileRef={fileRef}
        templateHref="/templates/wfm-consumer-survey-upload-template.xlsx"
        columns="consumerId (required), newConsumerId, latitude (required), longitude (required), surveyDate, zoneName, circleName, divisionName, subdivisionName, substationName, substationCode, dtFeederName, dtFeederCode, dtName, dtCode, consumerName, consumerResponse, consumerRelativeName, identityType, aadhaarNo, consumerMobileNo, consumerAddress, correctConsumerAddress, districtName, surveyAgency, remarks"
        loading={loading} onRefresh={loadData} error={error} />

      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <select style={inp} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING">PENDING</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      <ImportResultBanner result={importResult} onDismiss={() => setImportResult(null)} />

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['consumerId', 'consumerName', 'consumerMobileNo']}
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          rowColor={row => SURVEY_STATUS_COLORS[row.surveyStatus]}
          accentColor="#0d9488"
          extraActions={row => row.surveyStatus === 'PENDING' && (
            <>
              <button className="btn-sm" onClick={() => handleApprove(row)} disabled={busyId === row.id}
                style={{ padding: '3px 8px', fontSize: 11, color: '#16a34a', borderColor: '#bbf7d0' }} title="Approve">
                <i className="ti ti-check" style={{ marginRight: 3 }} />Approve
              </button>
              <button className="btn-sm" onClick={() => setRejectRow(row)} disabled={busyId === row.id}
                style={{ padding: '3px 8px', fontSize: 11, color: '#dc2626', borderColor: '#fecaca' }} title="Reject">
                <i className="ti ti-x" style={{ marginRight: 3 }} />Reject
              </button>
            </>
          )}
        />
      </div>

      {modal && (
        <WfmModal title={editRow ? 'Edit Consumer Survey' : 'Submit Consumer Survey'} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={640}>
          <Row2>
            <Field label="Consumer ID" required><TextInput value={form.consumerId || ''} onChange={v => setForm(f => ({ ...f, consumerId: v }))} /></Field>
            <Field label="New Consumer ID"><TextInput value={form.newConsumerId || ''} onChange={v => setForm(f => ({ ...f, newConsumerId: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Latitude" required><TextInput type="number" value={form.latitude ?? ''} onChange={v => setForm(f => ({ ...f, latitude: v }))} /></Field>
            <Field label="Longitude" required><TextInput type="number" value={form.longitude ?? ''} onChange={v => setForm(f => ({ ...f, longitude: v }))} /></Field>
          </Row2>
          <Field label="Survey Date"><TextInput type="datetime-local" value={form.surveyDate || ''} onChange={v => setForm(f => ({ ...f, surveyDate: v }))} /></Field>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Consumer Details</div>
          <Row2>
            <Field label="Consumer Name"><TextInput value={form.consumerName || ''} onChange={v => setForm(f => ({ ...f, consumerName: v }))} /></Field>
            <Field label="Consumer Relative Name"><TextInput value={form.consumerRelativeName || ''} onChange={v => setForm(f => ({ ...f, consumerRelativeName: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Consumer Response"><TextInput value={form.consumerResponse || ''} onChange={v => setForm(f => ({ ...f, consumerResponse: v }))} /></Field>
            <Field label="Consumer Mobile No."><TextInput value={form.consumerMobileNo || ''} onChange={v => setForm(f => ({ ...f, consumerMobileNo: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Identity Type"><TextInput value={form.identityType || ''} onChange={v => setForm(f => ({ ...f, identityType: v }))} /></Field>
            <Field label="Aadhaar No."><TextInput value={form.aadhaarNo || ''} onChange={v => setForm(f => ({ ...f, aadhaarNo: v }))} /></Field>
          </Row2>
          <Field label="Consumer Address"><TextInput value={form.consumerAddress || ''} onChange={v => setForm(f => ({ ...f, consumerAddress: v }))} /></Field>
          <Field label="Correct Consumer Address"><TextInput value={form.correctConsumerAddress || ''} onChange={v => setForm(f => ({ ...f, correctConsumerAddress: v }))} /></Field>
          <Field label="District"><TextInput value={form.districtName || ''} onChange={v => setForm(f => ({ ...f, districtName: v }))} /></Field>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Hierarchy</div>
          <Row2>
            <Field label="Zone"><TextInput value={form.zoneName || ''} onChange={v => setForm(f => ({ ...f, zoneName: v }))} /></Field>
            <Field label="Circle"><TextInput value={form.circleName || ''} onChange={v => setForm(f => ({ ...f, circleName: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Division"><TextInput value={form.divisionName || ''} onChange={v => setForm(f => ({ ...f, divisionName: v }))} /></Field>
            <Field label="Subdivision"><TextInput value={form.subdivisionName || ''} onChange={v => setForm(f => ({ ...f, subdivisionName: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Substation"><TextInput value={form.substationName || ''} onChange={v => setForm(f => ({ ...f, substationName: v }))} /></Field>
            <Field label="Substation Code"><TextInput value={form.substationCode || ''} onChange={v => setForm(f => ({ ...f, substationCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="DT / Feeder Name"><TextInput value={form.dtFeederName || ''} onChange={v => setForm(f => ({ ...f, dtFeederName: v }))} /></Field>
            <Field label="DT / Feeder Code"><TextInput value={form.dtFeederCode || ''} onChange={v => setForm(f => ({ ...f, dtFeederCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="DT Name"><TextInput value={form.dtName || ''} onChange={v => setForm(f => ({ ...f, dtName: v }))} /></Field>
            <Field label="DT Code"><TextInput value={form.dtCode || ''} onChange={v => setForm(f => ({ ...f, dtCode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Survey Agency"><TextInput value={form.surveyAgency || ''} onChange={v => setForm(f => ({ ...f, surveyAgency: v }))} /></Field>
            <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
          </Row2>
        </WfmModal>
      )}

      {rejectRow && (
        <RejectModal title={`Reject Survey — Consumer ${rejectRow.consumerId}`} onClose={() => setRejectRow(null)} onConfirm={handleReject} busy={busyId === rejectRow.id} />
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Feeder Survey
// ═══════════════════════════════════════════════════════════════════════════

function FeederSurveyTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modal, setModal] = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<any>(undefined);

  const [rejectRow, setRejectRow] = useState<any>(null);
  const [busyId, setBusyId] = useState<any>(null);

  const [toast, toastErr, showToast] = useToast();

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await feederSurveyApi.query({ surveyStatus: statusFilter || null, size: 500, sortBy: 'feederSurveyId', direction: 'desc' });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load feeder surveys.'); setRows([]); }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => { setEditRow(null); setForm({}); setModal(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ ...row }); setModal(true); };

  const boolOrNull = (v) => v === '' || v === undefined ? null : v === 'true';
  const numOrNull = (v) => (v === '' || v === undefined || v === null) ? null : Number(v);

  const handleSave = async () => {
    const payload = {
      ...form,
      capacityMva: numOrNull(form.capacityMva), feederLengthKm: numOrNull(form.feederLengthKm),
      totalTransformationCapacityDt: numOrNull(form.totalTransformationCapacityDt),
      monitoredRtdas: boolOrNull(form.monitoredRtdas), meterAvailable: boolOrNull(form.meterAvailable), dtConnected: boolOrNull(form.dtConnected),
    };
    if (editRow) payload.id = editRow.id;
    setSaving(true);
    try {
      if (editRow) await feederSurveyApi.update(payload);
      else await feederSurveyApi.create(payload);
      setModal(false);
      showToast(`Survey ${editRow ? 'updated' : 'submitted'} successfully`);
      loadData();
    } catch (ex) { showToast(ex?.message || 'Save failed', true); }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    try { await feederSurveyApi.remove(row.id); showToast('Survey deleted'); loadData(); }
    catch (ex) { showToast(ex?.message || 'Delete failed', true); }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => feederSurveyApi.remove(r.id)));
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
      const res = await feederSurveyApi.importFile(file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished');
      loadData();
    } catch (ex) { showToast(ex?.message || 'Import failed', true); }
    setImporting(false);
  };

  const handleApprove = async (row) => {
    setBusyId(row.id);
    try { await feederSurveyApi.approve(row.id); showToast(`Survey ${row.id} approved`); loadData(); }
    catch (ex) { showToast(ex?.message || 'Approve failed', true); }
    setBusyId(null);
  };
  const handleReject = async (reason) => {
    setBusyId(rejectRow.id);
    try { await feederSurveyApi.reject(rejectRow.id, reason); showToast(`Survey ${rejectRow.id} rejected`); setRejectRow(null); loadData(); }
    catch (ex) { showToast(ex?.message || 'Reject failed', true); }
    setBusyId(null);
  };

  const columns = [
    { key: 'feederCode', label: 'Feeder Code' },
    { key: 'feederName', label: 'Feeder Name', render: v => v || '—' },
    { key: 'discomName', label: 'DISCOM', render: v => v || '—' },
    { key: 'voltageLevel', label: 'Voltage Level', render: v => v || '—' },
    { key: 'meterAvailable', label: 'Meter?', render: v => v == null ? '—' : (v ? 'Yes' : 'No') },
    { key: 'surveyStatus', label: 'Status', render: v => <StatusPill v={v} /> },
    { key: 'createdAt', label: 'Submitted', render: fmtDateTime },
  ];

  return (
    <>
      <ImportBar importing={importing} onImportClick={handleImportClick} onImportFile={handleImportFile} fileRef={fileRef}
        templateHref="/templates/wfm-feeder-survey-upload-template.xlsx"
        columns="feederCode, feederName, surveyDate, discomName, blockName, category, configuration, voltageRatio, capacityMva, feederLengthKm, voltageLevel, conductorType, originalCommissioningDate, incomingFeederName, monitoredRtdas, meterAvailable, meterSerialNo, meterInstallationDate, dtConnected, totalTransformationCapacityDt, jeMobileNo, eeMobileNo, agencyName, remarks"
        loading={loading} onRefresh={loadData} error={error} />

      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <select style={inp} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING">PENDING</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      <ImportResultBanner result={importResult} onDismiss={() => setImportResult(null)} />

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['feederCode', 'feederName', 'discomName']}
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          rowColor={row => SURVEY_STATUS_COLORS[row.surveyStatus]}
          accentColor="#1a6bff"
          extraActions={row => row.surveyStatus === 'PENDING' && (
            <>
              <button className="btn-sm" onClick={() => handleApprove(row)} disabled={busyId === row.id}
                style={{ padding: '3px 8px', fontSize: 11, color: '#16a34a', borderColor: '#bbf7d0' }} title="Approve">
                <i className="ti ti-check" style={{ marginRight: 3 }} />Approve
              </button>
              <button className="btn-sm" onClick={() => setRejectRow(row)} disabled={busyId === row.id}
                style={{ padding: '3px 8px', fontSize: 11, color: '#dc2626', borderColor: '#fecaca' }} title="Reject">
                <i className="ti ti-x" style={{ marginRight: 3 }} />Reject
              </button>
            </>
          )}
        />
      </div>

      {modal && (
        <WfmModal title={editRow ? 'Edit Feeder Survey' : 'Submit Feeder Survey'} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={640}>
          <Row2>
            <Field label="Feeder Code"><TextInput value={form.feederCode || ''} onChange={v => setForm(f => ({ ...f, feederCode: v }))} /></Field>
            <Field label="Feeder Name"><TextInput value={form.feederName || ''} onChange={v => setForm(f => ({ ...f, feederName: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Survey Date"><TextInput type="date" value={form.surveyDate || ''} onChange={v => setForm(f => ({ ...f, surveyDate: v }))} /></Field>
            <Field label="DISCOM Name"><TextInput value={form.discomName || ''} onChange={v => setForm(f => ({ ...f, discomName: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Block Name"><TextInput value={form.blockName || ''} onChange={v => setForm(f => ({ ...f, blockName: v }))} /></Field>
            <Field label="Category"><TextInput value={form.category || ''} onChange={v => setForm(f => ({ ...f, category: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Electrical Details</div>
          <Row2>
            <Field label="Configuration"><TextInput value={form.configuration || ''} onChange={v => setForm(f => ({ ...f, configuration: v }))} /></Field>
            <Field label="Voltage Ratio"><TextInput value={form.voltageRatio || ''} onChange={v => setForm(f => ({ ...f, voltageRatio: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Capacity (MVA)"><TextInput type="number" value={form.capacityMva ?? ''} onChange={v => setForm(f => ({ ...f, capacityMva: v }))} /></Field>
            <Field label="Feeder Length (km)"><TextInput type="number" value={form.feederLengthKm ?? ''} onChange={v => setForm(f => ({ ...f, feederLengthKm: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Voltage Level"><TextInput value={form.voltageLevel || ''} onChange={v => setForm(f => ({ ...f, voltageLevel: v }))} /></Field>
            <Field label="Conductor Type"><TextInput value={form.conductorType || ''} onChange={v => setForm(f => ({ ...f, conductorType: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Original Commissioning Date"><TextInput type="date" value={form.originalCommissioningDate || ''} onChange={v => setForm(f => ({ ...f, originalCommissioningDate: v }))} /></Field>
            <Field label="Incoming Feeder Name"><TextInput value={form.incomingFeederName || ''} onChange={v => setForm(f => ({ ...f, incomingFeederName: v }))} /></Field>
          </Row2>
          <Field label="Monitored by RTDAS?">
            <select style={{ ...inp, width: '100%' }} value={form.monitoredRtdas === undefined ? '' : String(form.monitoredRtdas)} onChange={e => setForm(f => ({ ...f, monitoredRtdas: e.target.value }))}>
              <option value="">—</option><option value="true">Yes</option><option value="false">No</option>
            </select>
          </Field>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Meter</div>
          <Row2>
            <Field label="Meter Available?">
              <select style={{ ...inp, width: '100%' }} value={form.meterAvailable === undefined ? '' : String(form.meterAvailable)} onChange={e => setForm(f => ({ ...f, meterAvailable: e.target.value }))}>
                <option value="">—</option><option value="true">Yes</option><option value="false">No</option>
              </select>
            </Field>
            <Field label="Meter Serial No."><TextInput value={form.meterSerialNo || ''} onChange={v => setForm(f => ({ ...f, meterSerialNo: v }))} /></Field>
          </Row2>
          <Field label="Meter Installation Date"><TextInput type="date" value={form.meterInstallationDate || ''} onChange={v => setForm(f => ({ ...f, meterInstallationDate: v }))} /></Field>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>DT</div>
          <Row2>
            <Field label="DT Connected?">
              <select style={{ ...inp, width: '100%' }} value={form.dtConnected === undefined ? '' : String(form.dtConnected)} onChange={e => setForm(f => ({ ...f, dtConnected: e.target.value }))}>
                <option value="">—</option><option value="true">Yes</option><option value="false">No</option>
              </select>
            </Field>
            <Field label="Total Transformation Capacity (DT)"><TextInput type="number" value={form.totalTransformationCapacityDt ?? ''} onChange={v => setForm(f => ({ ...f, totalTransformationCapacityDt: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Officers / Agency</div>
          <Row2>
            <Field label="JE Mobile No."><TextInput value={form.jeMobileNo || ''} onChange={v => setForm(f => ({ ...f, jeMobileNo: v }))} /></Field>
            <Field label="EE Mobile No."><TextInput value={form.eeMobileNo || ''} onChange={v => setForm(f => ({ ...f, eeMobileNo: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Agency Name"><TextInput value={form.agencyName || ''} onChange={v => setForm(f => ({ ...f, agencyName: v }))} /></Field>
            <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
          </Row2>
        </WfmModal>
      )}

      {rejectRow && (
        <RejectModal title={`Reject Survey — Feeder ${rejectRow.feederCode || rejectRow.id}`} onClose={() => setRejectRow(null)} onConfirm={handleReject} busy={busyId === rejectRow.id} />
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — DT Survey (multipart create/update — MeterSitePhoto / CTSitePhoto)
// ═══════════════════════════════════════════════════════════════════════════

function PhotoPicker({ label, file, onFile, existingMedia }: { label?: any; file?: any; onFile?: any; existingMedia?: any }) {
  const ref = useRef<any>(undefined);
  return (
    <div>
      <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>{label}</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {existingMedia && <MediaThumb media={existingMedia} size={48} />}
        <input ref={ref} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => onFile(e.target.files?.[0] || null)} />
        <button type="button" className="btn-sm" onClick={() => ref.current?.click()} style={{ fontSize: 11 }}>
          <i className="ti ti-camera" style={{ marginRight: 4 }} />{file ? file.name : (existingMedia ? 'Replace photo' : 'Choose photo')}
        </button>
      </div>
    </div>
  );
}

function DtSurveyTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modal, setModal] = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [photos, setPhotos] = useState<any>({});
  const [existingMedia, setExistingMedia] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<any>(undefined);

  const [rejectRow, setRejectRow] = useState<any>(null);
  const [busyId, setBusyId] = useState<any>(null);

  const [toast, toastErr, showToast] = useToast();

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await dtSurveyApi.query({ surveyStatus: statusFilter || null, size: 500, sortBy: 'dtSurveyId', direction: 'desc' });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load DT surveys.'); setRows([]); }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => { setEditRow(null); setForm({}); setPhotos({}); setExistingMedia([]); setModal(true); };
  const openEdit = async (row) => {
    setEditRow(row); setForm({ ...row }); setPhotos({});
    setExistingMedia([]);
    try {
      const res = await dtSurveyApi.getById(row.id);
      setExistingMedia(res?.data?.media || []);
    } catch { /* non-fatal — form still usable without existing-photo previews */ }
    setModal(true);
  };

  const findMedia = (docType) => existingMedia.find(m => m.documentType === docType);

  const handleSave = async () => {
    if (form.latitude === undefined || form.latitude === '' || form.longitude === undefined || form.longitude === '') {
      showToast('Latitude and Longitude are required', true); return;
    }
    const payload = { ...form, latitude: Number(form.latitude), longitude: Number(form.longitude) };
    if (editRow) payload.id = editRow.id;
    setSaving(true);
    try {
      if (editRow) await dtSurveyApi.update(payload, photos);
      else await dtSurveyApi.create(payload, photos);
      setModal(false);
      showToast(`Survey ${editRow ? 'updated' : 'submitted'} successfully`);
      loadData();
    } catch (ex) { showToast(ex?.message || 'Save failed', true); }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    try { await dtSurveyApi.remove(row.id); showToast('Survey deleted'); loadData(); }
    catch (ex) { showToast(ex?.message || 'Delete failed', true); }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => dtSurveyApi.remove(r.id)));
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
      const res = await dtSurveyApi.importFile(file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished (photos are not part of bulk import — attach individually)');
      loadData();
    } catch (ex) { showToast(ex?.message || 'Import failed', true); }
    setImporting(false);
  };

  const handleApprove = async (row) => {
    setBusyId(row.id);
    try { await dtSurveyApi.approve(row.id); showToast(`Survey ${row.id} approved`); loadData(); }
    catch (ex) { showToast(ex?.message || 'Approve failed', true); }
    setBusyId(null);
  };
  const handleReject = async (reason) => {
    setBusyId(rejectRow.id);
    try { await dtSurveyApi.reject(rejectRow.id, reason); showToast(`Survey ${rejectRow.id} rejected`); setRejectRow(null); loadData(); }
    catch (ex) { showToast(ex?.message || 'Reject failed', true); }
    setBusyId(null);
  };

  const columns = [
    { key: 'dtCode', label: 'DT Code' },
    { key: 'dtLocationName', label: 'Location', render: v => v || '—' },
    { key: 'dtType', label: 'DT Type', render: v => v || '—' },
    { key: 'consumerId', label: 'Consumer ID', render: v => v || '—' },
    { key: 'surveyStatus', label: 'Status', render: v => <StatusPill v={v} /> },
    { key: 'surveyAgencyName', label: 'Agency', render: v => v || '—' },
    { key: 'createdAt', label: 'Submitted', render: fmtDateTime },
  ];

  return (
    <>
      <ImportBar importing={importing} onImportClick={handleImportClick} onImportFile={handleImportFile} fileRef={fileRef}
        templateHref="/templates/wfm-dt-survey-upload-template.xlsx"
        columns="dtCode, dtLocationName, dtRatingKva, nameplateVisibility, dtMountingAt, dtAccessibility, dtType, meterSerialNo, latitude (required), longitude (required), surveyAgencyName, remark, additionalRemark, consumerId, newConsumerId — photos are not part of bulk import"
        loading={loading} onRefresh={loadData} error={error} />

      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <select style={inp} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING">PENDING</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      <ImportResultBanner result={importResult} onDismiss={() => setImportResult(null)} />

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['dtCode', 'dtLocationName', 'consumerId']}
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          rowColor={row => SURVEY_STATUS_COLORS[row.surveyStatus]}
          accentColor="#7c3aed"
          extraActions={row => row.surveyStatus === 'PENDING' && (
            <>
              <button className="btn-sm" onClick={() => handleApprove(row)} disabled={busyId === row.id}
                style={{ padding: '3px 8px', fontSize: 11, color: '#16a34a', borderColor: '#bbf7d0' }} title="Approve">
                <i className="ti ti-check" style={{ marginRight: 3 }} />Approve
              </button>
              <button className="btn-sm" onClick={() => setRejectRow(row)} disabled={busyId === row.id}
                style={{ padding: '3px 8px', fontSize: 11, color: '#dc2626', borderColor: '#fecaca' }} title="Reject">
                <i className="ti ti-x" style={{ marginRight: 3 }} />Reject
              </button>
            </>
          )}
        />
      </div>

      {modal && (
        <WfmModal title={editRow ? 'Edit DT Survey' : 'Submit DT Survey'} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={640}>
          <Row2>
            <Field label="DT Code"><TextInput value={form.dtCode || ''} onChange={v => setForm(f => ({ ...f, dtCode: v }))} /></Field>
            <Field label="DT Location Name"><TextInput value={form.dtLocationName || ''} onChange={v => setForm(f => ({ ...f, dtLocationName: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="DT Rating (kVA)"><TextInput type="number" value={form.dtRatingKva ?? ''} onChange={v => setForm(f => ({ ...f, dtRatingKva: v }))} /></Field>
            <Field label="DT Type"><TextInput value={form.dtType || ''} onChange={v => setForm(f => ({ ...f, dtType: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Nameplate Visibility"><TextInput value={form.nameplateVisibility || ''} onChange={v => setForm(f => ({ ...f, nameplateVisibility: v }))} /></Field>
            <Field label="Mounting At"><TextInput value={form.dtMountingAt || ''} onChange={v => setForm(f => ({ ...f, dtMountingAt: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Accessibility"><TextInput value={form.dtAccessibility || ''} onChange={v => setForm(f => ({ ...f, dtAccessibility: v }))} /></Field>
            <Field label="Meter Serial No."><TextInput value={form.meterSerialNo || ''} onChange={v => setForm(f => ({ ...f, meterSerialNo: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Latitude" required><TextInput type="number" value={form.latitude ?? ''} onChange={v => setForm(f => ({ ...f, latitude: v }))} /></Field>
            <Field label="Longitude" required><TextInput type="number" value={form.longitude ?? ''} onChange={v => setForm(f => ({ ...f, longitude: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Survey Agency Name"><TextInput value={form.surveyAgencyName || ''} onChange={v => setForm(f => ({ ...f, surveyAgencyName: v }))} /></Field>
            <div />
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Photos</div>
          <Row2>
            <PhotoPicker label="Meter Site Photo" file={photos.meterSitePhoto} existingMedia={findMedia('METER_SITE_PHOTO')}
              onFile={f => setPhotos(p => ({ ...p, meterSitePhoto: f }))} />
            <PhotoPicker label="CT Site Photo" file={photos.ctSitePhoto} existingMedia={findMedia('CT_SITE_PHOTO')}
              onFile={f => setPhotos(p => ({ ...p, ctSitePhoto: f }))} />
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Consumer Reference (optional)</div>
          <Row2>
            <Field label="Consumer ID"><TextInput value={form.consumerId || ''} onChange={v => setForm(f => ({ ...f, consumerId: v }))} /></Field>
            <Field label="New Consumer ID"><TextInput value={form.newConsumerId || ''} onChange={v => setForm(f => ({ ...f, newConsumerId: v }))} /></Field>
          </Row2>
          <Field label="Remark"><TextInput value={form.remark || ''} onChange={v => setForm(f => ({ ...f, remark: v }))} /></Field>
          <Field label="Additional Remark"><TextInput value={form.additionalRemark || ''} onChange={v => setForm(f => ({ ...f, additionalRemark: v }))} /></Field>
        </WfmModal>
      )}

      {rejectRow && (
        <RejectModal title={`Reject Survey — DT ${rejectRow.dtCode || rejectRow.id}`} onClose={() => setRejectRow(null)} onConfirm={handleReject} busy={busyId === rejectRow.id} />
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — DTC Survey (multipart create/update — MeterPhoto / KVAH / KWH reading photos)
// ═══════════════════════════════════════════════════════════════════════════

function DtcSurveyTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modal, setModal] = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [photos, setPhotos] = useState<any>({});
  const [existingMedia, setExistingMedia] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<any>(undefined);

  const [rejectRow, setRejectRow] = useState<any>(null);
  const [busyId, setBusyId] = useState<any>(null);

  const [toast, toastErr, showToast] = useToast();

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await dtcSurveyApi.query({ surveyStatus: statusFilter || null, size: 500, sortBy: 'dtcSurveyId', direction: 'desc' });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load DTC surveys.'); setRows([]); }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const openAdd = () => { setEditRow(null); setForm({}); setPhotos({}); setExistingMedia([]); setModal(true); };
  const openEdit = async (row) => {
    setEditRow(row); setForm({ ...row }); setPhotos({});
    setExistingMedia([]);
    try {
      const res = await dtcSurveyApi.getById(row.id);
      setExistingMedia(res?.data?.media || []);
    } catch { /* non-fatal */ }
    setModal(true);
  };

  const findMedia = (docType) => existingMedia.find(m => m.documentType === docType);
  const boolOrNull = (v) => v === '' || v === undefined ? null : v === 'true';
  const numOrNull = (v) => (v === '' || v === undefined || v === null) ? null : Number(v);
  const intOrNull = (v) => (v === '' || v === undefined || v === null) ? null : parseInt(v, 10);

  const handleSave = async () => {
    if (!form.consumerId || !String(form.consumerId).trim()) { showToast('Consumer ID is required', true); return; }
    const payload = {
      ...form,
      sanctionedLoad: numOrNull(form.sanctionedLoad), meterReading: numOrNull(form.meterReading),
      dtRatingKva: numOrNull(form.dtRatingKva),
      oldMeterReadingCumKvah: numOrNull(form.oldMeterReadingCumKvah), oldMeterReadingCumKwh: numOrNull(form.oldMeterReadingCumKwh),
      gprsSignalStrengthAirtel: intOrNull(form.gprsSignalStrengthAirtel), gprsSignalStrengthJio: intOrNull(form.gprsSignalStrengthJio),
      meteredConsumer: boolOrNull(form.meteredConsumer),
    };
    if (editRow) payload.id = editRow.id;
    setSaving(true);
    try {
      if (editRow) await dtcSurveyApi.update(payload, photos);
      else await dtcSurveyApi.create(payload, photos);
      setModal(false);
      showToast(`Survey ${editRow ? 'updated' : 'submitted'} successfully`);
      loadData();
    } catch (ex) { showToast(ex?.message || 'Save failed', true); }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    try { await dtcSurveyApi.remove(row.id); showToast('Survey deleted'); loadData(); }
    catch (ex) { showToast(ex?.message || 'Delete failed', true); }
  };

  const handleBulkDelete = async (rowsToDelete) => {
    const results = await Promise.allSettled(rowsToDelete.map(r => dtcSurveyApi.remove(r.id)));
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
      const res = await dtcSurveyApi.importFile(file);
      setImportResult(res?.data || null);
      showToast(res?.message || 'Import finished (photos are not part of bulk import — attach individually)');
      loadData();
    } catch (ex) { showToast(ex?.message || 'Import failed', true); }
    setImporting(false);
  };

  const handleApprove = async (row) => {
    setBusyId(row.id);
    try { await dtcSurveyApi.approve(row.id); showToast(`Survey ${row.id} approved`); loadData(); }
    catch (ex) { showToast(ex?.message || 'Approve failed', true); }
    setBusyId(null);
  };
  const handleReject = async (reason) => {
    setBusyId(rejectRow.id);
    try { await dtcSurveyApi.reject(rejectRow.id, reason); showToast(`Survey ${rejectRow.id} rejected`); setRejectRow(null); loadData(); }
    catch (ex) { showToast(ex?.message || 'Reject failed', true); }
    setBusyId(null);
  };

  const columns = [
    { key: 'consumerId', label: 'Consumer ID' },
    { key: 'meterNo', label: 'Meter No.', render: v => v || '—' },
    { key: 'meterMake', label: 'Meter Make', render: v => v || '—' },
    { key: 'connectionStatus', label: 'Connection', render: v => v || '—' },
    { key: 'tariffName', label: 'Tariff', render: v => v || '—' },
    { key: 'surveyStatus', label: 'Status', render: v => <StatusPill v={v} /> },
    { key: 'createdAt', label: 'Submitted', render: fmtDateTime },
  ];

  return (
    <>
      <ImportBar importing={importing} onImportClick={handleImportClick} onImportFile={handleImportFile} fileRef={fileRef}
        templateHref="/templates/wfm-dtc-survey-upload-template.xlsx"
        columns="consumerId (required), newConsumerId, tariffName, sanctionedLoad, meteredConsumer, connectionStatus, meterMake, meterNo, correctMeterNo, meterBoxStatus, meterStatus, meterSealStatus, meterType, meterLocation, meterReading, gprsSignalStrengthAirtel, gprsSignalStrengthJio, meterBoxSealNo, meterTerminalSealNo, meterMode, dtRatingKva, ctRatio, oldMeterReadingCumKvah, oldMeterReadingCumKwh, remarks — photos are not part of bulk import"
        loading={loading} onRefresh={loadData} error={error} />

      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <select style={inp} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING">PENDING</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      <ImportResultBanner result={importResult} onDismiss={() => setImportResult(null)} />

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['consumerId', 'meterNo', 'meterMake']}
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          rowColor={row => SURVEY_STATUS_COLORS[row.surveyStatus]}
          accentColor="#dc2626"
          extraActions={row => row.surveyStatus === 'PENDING' && (
            <>
              <button className="btn-sm" onClick={() => handleApprove(row)} disabled={busyId === row.id}
                style={{ padding: '3px 8px', fontSize: 11, color: '#16a34a', borderColor: '#bbf7d0' }} title="Approve">
                <i className="ti ti-check" style={{ marginRight: 3 }} />Approve
              </button>
              <button className="btn-sm" onClick={() => setRejectRow(row)} disabled={busyId === row.id}
                style={{ padding: '3px 8px', fontSize: 11, color: '#dc2626', borderColor: '#fecaca' }} title="Reject">
                <i className="ti ti-x" style={{ marginRight: 3 }} />Reject
              </button>
            </>
          )}
        />
      </div>

      {modal && (
        <WfmModal title={editRow ? 'Edit DTC Survey' : 'Submit DTC Survey'} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={640}>
          <Row2>
            <Field label="Consumer ID" required><TextInput value={form.consumerId || ''} onChange={v => setForm(f => ({ ...f, consumerId: v }))} /></Field>
            <Field label="New Consumer ID"><TextInput value={form.newConsumerId || ''} onChange={v => setForm(f => ({ ...f, newConsumerId: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Tariff Name"><TextInput value={form.tariffName || ''} onChange={v => setForm(f => ({ ...f, tariffName: v }))} /></Field>
            <Field label="Sanctioned Load"><TextInput type="number" value={form.sanctionedLoad ?? ''} onChange={v => setForm(f => ({ ...f, sanctionedLoad: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Metered Consumer?">
              <select style={{ ...inp, width: '100%' }} value={form.meteredConsumer === undefined ? '' : String(form.meteredConsumer)} onChange={e => setForm(f => ({ ...f, meteredConsumer: e.target.value }))}>
                <option value="">—</option><option value="true">Yes</option><option value="false">No</option>
              </select>
            </Field>
            <Field label="Connection Status"><TextInput value={form.connectionStatus || ''} onChange={v => setForm(f => ({ ...f, connectionStatus: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Meter Details</div>
          <Row2>
            <Field label="Meter Make"><TextInput value={form.meterMake || ''} onChange={v => setForm(f => ({ ...f, meterMake: v }))} /></Field>
            <Field label="Meter No."><TextInput value={form.meterNo || ''} onChange={v => setForm(f => ({ ...f, meterNo: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Correct Meter No."><TextInput value={form.correctMeterNo || ''} onChange={v => setForm(f => ({ ...f, correctMeterNo: v }))} /></Field>
            <Field label="Meter Type"><TextInput value={form.meterType || ''} onChange={v => setForm(f => ({ ...f, meterType: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Meter Box Status"><TextInput value={form.meterBoxStatus || ''} onChange={v => setForm(f => ({ ...f, meterBoxStatus: v }))} /></Field>
            <Field label="Meter Status"><TextInput value={form.meterStatus || ''} onChange={v => setForm(f => ({ ...f, meterStatus: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Meter Seal Status"><TextInput value={form.meterSealStatus || ''} onChange={v => setForm(f => ({ ...f, meterSealStatus: v }))} /></Field>
            <Field label="Meter Location"><TextInput value={form.meterLocation || ''} onChange={v => setForm(f => ({ ...f, meterLocation: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Meter Reading"><TextInput type="number" value={form.meterReading ?? ''} onChange={v => setForm(f => ({ ...f, meterReading: v }))} /></Field>
            <Field label="Meter Mode"><TextInput value={form.meterMode || ''} onChange={v => setForm(f => ({ ...f, meterMode: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Meter Box Seal No."><TextInput value={form.meterBoxSealNo || ''} onChange={v => setForm(f => ({ ...f, meterBoxSealNo: v }))} /></Field>
            <Field label="Meter Terminal Seal No."><TextInput value={form.meterTerminalSealNo || ''} onChange={v => setForm(f => ({ ...f, meterTerminalSealNo: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>GPRS Signal</div>
          <Row2>
            <Field label="Signal Strength (Airtel)"><TextInput type="number" value={form.gprsSignalStrengthAirtel ?? ''} onChange={v => setForm(f => ({ ...f, gprsSignalStrengthAirtel: v }))} /></Field>
            <Field label="Signal Strength (Jio)"><TextInput type="number" value={form.gprsSignalStrengthJio ?? ''} onChange={v => setForm(f => ({ ...f, gprsSignalStrengthJio: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>DT / Old Readings</div>
          <Row2>
            <Field label="DT Rating (kVA)"><TextInput type="number" value={form.dtRatingKva ?? ''} onChange={v => setForm(f => ({ ...f, dtRatingKva: v }))} /></Field>
            <Field label="CT Ratio"><TextInput value={form.ctRatio || ''} onChange={v => setForm(f => ({ ...f, ctRatio: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Old Reading (cum. kVAh)"><TextInput type="number" value={form.oldMeterReadingCumKvah ?? ''} onChange={v => setForm(f => ({ ...f, oldMeterReadingCumKvah: v }))} /></Field>
            <Field label="Old Reading (cum. kWh)"><TextInput type="number" value={form.oldMeterReadingCumKwh ?? ''} onChange={v => setForm(f => ({ ...f, oldMeterReadingCumKwh: v }))} /></Field>
          </Row2>

          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginTop: 4 }}>Photos</div>
          <Row2>
            <PhotoPicker label="Meter Photo" file={photos.meterPhoto} existingMedia={findMedia('METER_PHOTO')}
              onFile={f => setPhotos(p => ({ ...p, meterPhoto: f }))} />
            <PhotoPicker label="KVAh Reading Photo" file={photos.kvahPhoto} existingMedia={findMedia('METER_KVAH_READING_PHOTO')}
              onFile={f => setPhotos(p => ({ ...p, kvahPhoto: f }))} />
          </Row2>
          <PhotoPicker label="KWh Reading Photo" file={photos.kwhPhoto} existingMedia={findMedia('METER_KWH_READING_PHOTO')}
            onFile={f => setPhotos(p => ({ ...p, kwhPhoto: f }))} />

          <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
        </WfmModal>
      )}

      {rejectRow && (
        <RejectModal title={`Reject Survey — Consumer ${rejectRow.consumerId}`} onClose={() => setRejectRow(null)} onConfirm={handleReject} busy={busyId === rejectRow.id} />
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — HTC Survey (PLACEHOLDER — no backend yet)
//
// No htc_survey DDL / controller has been provided or built. This is
// intentionally NOT wired to fake data. Once the backend exists (same
// pattern as DT/DTC Survey — likely with photo fields per the legacy
// mapping: PhotoOfMeterOfCumKVAHUrl, PhotoWithMeterCumReadingKWHUrl,
// PhotoWithCumKVAHUrl, PhotoWithCumKWHUrl, PhotoWithKVRHUrl), this tab
// becomes a real CRUD + approve/reject tab identical to DtcSurveyTab above.
// ═══════════════════════════════════════════════════════════════════════════

function HtcSurveyTab() {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
      <i className="ti ti-clipboard-x" style={{ fontSize: 36, color: 'var(--text3)' }} />
      <h3 style={{ marginTop: 14, marginBottom: 6, fontSize: 15 }}>HTC Survey isn't available yet</h3>
      <p style={{ fontSize: 12, color: 'var(--text3)', maxWidth: 440, margin: '0 auto' }}>
        The backend for HTC Survey hasn't been built — there's no <code>htc_survey</code> table
        or API yet. This tab is a placeholder so the navigation matches Consumer / Feeder / DT / DTC,
        rather than showing fake data. Once the HTC Survey table and controller exist
        (same pattern as DT/DTC Survey), this becomes a full CRUD + approve/reject tab.
      </p>
    </div>
  );
}
// ═══════════════════════════════════════════════════════════════════════════
// TAB — Audit Logs (SURVEY module only — Consumer/Feeder/DT/DTC Survey audit
// trail. Utility Data's own audit tab covers the other 3 modules separately.)
// Default date range = today.
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Audit Logs (SURVEY module only). Thin wrapper around the shared
// AuditLogPanel — see components/AuditLogPanel.js.
// ═══════════════════════════════════════════════════════════════════════════

const SURVEY_ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT'];

function SurveyAuditLogsTab() {
  return <AuditLogPanel fixedModules={['SURVEY']} actionOptions={SURVEY_ACTIONS} />;
}

// ═══════════════════════════════════════════════════════════════════════════
// Main page — tab switcher
// ═══════════════════════════════════════════════════════════════════════════

export default function SurveyDataPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const initialTab = TABS.some(t => t.key === section) ? section : 'consumer-survey';
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (section && TABS.some(t => t.key === section) && section !== activeTab) setActiveTab(section);
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeTab = (key) => { setActiveTab(key); navigate(`/wfm/survey-data/${key}`); };

  return (
    <>
      <div className="page-header">
        <h2>Survey Data</h2>
        <p>Consumer, Feeder, DT, DTC and HTC field surveys, approvals, and their audit trail</p>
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

      {activeTab === 'consumer-survey'  && <ConsumerSurveyTab />}
      {activeTab === 'feeder-survey'    && <FeederSurveyTab />}
      {activeTab === 'dt-survey'        && <DtSurveyTab />}
      {activeTab === 'dtc-survey'       && <DtcSurveyTab />}
      {activeTab === 'htc-survey'       && <HtcSurveyTab />}
      {activeTab === 'audit-logs'       && <SurveyAuditLogsTab />}

      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </>
  );
}
