import React, { useState } from 'react';
import WfmDataTable from '../../components/WfmDataTable';
import WfmModal, { Field, TextInput, SelectInput, Row2 } from '../../components/WfmModal';

// ── SHARED HELPERS ────────────────────────────────────────────────────────────
const STATUS_COLORS = { SUBMITTED: '#1a6bff', APPROVED: '#16a34a', REJECTED: '#dc2626', DRAFT: '#94a3b8' };

function Toast({ msg }: { msg?: any }) {
  return msg ? (
    <div style={{ position: 'fixed', bottom: 20, right: 20, background: '#1e293b', color: '#fff', padding: '10px 18px', borderRadius: 8, fontSize: 12, fontWeight: 600, zIndex: 2000 }}>
      <i className="ti ti-check" style={{ marginRight: 6 }} />{msg}
    </div>
  ) : null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SURVEY PAGE
// ═══════════════════════════════════════════════════════════════════════════════
const SURVEY_TYPE_META = {
  consumer: { label: 'Consumer Survey', color: '#1a6bff', icon: 'ti-user' },
  feeder:   { label: 'Feeder Survey',   color: '#0d9488', icon: 'ti-bolt' },
  dt:       { label: 'DT Survey',       color: '#7c3aed', icon: 'ti-transformer' },
  dtc:      { label: 'DTC Survey',      color: '#d97706', icon: 'ti-circuit-board' },
  htc:      { label: 'HTC Survey',      color: '#dc2626', icon: 'ti-plug' },
};

const mkSurveys = (type) => Array.from({ length: 50 }, (_, i) => ({
  id: i + 1,
  surveyNo:    `SV-${type.toUpperCase().substring(0, 2)}${String(1000 + i)}`,
  surveyType:  type.toUpperCase(),
  consumerNo:  type === 'consumer' ? `CON-${String(10000 + i)}` : `ASSET-${1000 + i}`,
  name:        ['Ramesh Kumar', 'Sita Devi', 'Ajay Sharma', 'Priya Singh', 'Mohan Lal'][i % 5],
  subdivision: `Subdivision ${(i % 5) + 1}`,
  contractor:  ['Rajesh Infra', 'M/S Sharma', 'Green Tech'][i % 3],
  surveyedBy:  ['Field Agent A', 'Field Agent B', 'Field Agent C'][i % 3],
  surveyDate:  `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
  meterStatus: ['OK', 'FAULTY', 'MISSING', 'TAMPERED'][i % 4],
  status:      ['SUBMITTED', 'APPROVED', 'REJECTED'][i % 3],
}));

export function SurveyPage({ surveyType = 'consumer' }: { surveyType?: any }) {
  const meta = SURVEY_TYPE_META[surveyType];
  const [data,    setData]    = useState<any>(() => mkSurveys(surveyType));
  const [modal,   setModal]   = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form,    setForm]    = useState<any>({});
  const [saving,  setSaving]  = useState(false);
  const [toast,   setToast]   = useState('');

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(''), 3000); };
  const openAdd   = () => { setEditRow(null); setForm({ status: 'SUBMITTED', surveyType: surveyType.toUpperCase() }); setModal(true); };
  const openEdit  = (row) => { setEditRow(row); setForm({ ...row }); setModal(true); };
  const handleSave = () => {
    setSaving(true);
    setTimeout(() => {
      setData(d => {
        const list = [...d];
        if (editRow) { const idx = list.findIndex(r => r.id === editRow.id); if (idx >= 0) list[idx] = { ...editRow, ...form }; }
        else list.unshift({ ...form, id: Date.now(), surveyNo: `SV-${Date.now().toString().slice(-6)}` });
        return list;
      });
      setSaving(false); setModal(false); showToast('Survey saved');
    }, 600);
  };
  const handleDelete     = (row) => { setData(d => d.filter(r => r.id !== row.id)); showToast('Deleted'); };
  const handleBulkDelete = (rows) => { const ids = new Set(rows.map(r => r.id)); setData(d => d.filter(r => !ids.has(r.id))); showToast(`${rows.length} deleted`); };

  return (
    <>
      <div className="page-header">
        <h2><i className={`ti ${meta.icon}`} style={{ color: meta.color, marginRight: 8 }} />{meta.label}</h2>
        <p>Field survey records — submit, edit and review survey data</p>
      </div>
      <div className="card">
        <WfmDataTable
          columns={[
            { key: 'surveyNo',    label: 'Survey No.' },
            { key: 'consumerNo',  label: surveyType === 'consumer' ? 'Consumer No.' : 'Asset Code' },
            { key: 'name',        label: 'Name/Asset' },
            { key: 'subdivision', label: 'Subdivision' },
            { key: 'contractor',  label: 'Contractor' },
            { key: 'surveyedBy',  label: 'Surveyed By' },
            { key: 'surveyDate',  label: 'Survey Date' },
            { key: 'meterStatus', label: 'Meter Status', render: v => {
              const c = { OK: '#16a34a', FAULTY: '#dc2626', MISSING: '#d97706', TAMPERED: '#7c3aed' }[v] || '#94a3b8';
              return <span style={{ fontSize: 9, fontWeight: 600, color: c, background: `${c}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span>;
            }},
            { key: 'status', label: 'Status', render: v => (
              <span style={{ fontSize: 9, fontWeight: 600, color: STATUS_COLORS[v], background: `${STATUS_COLORS[v]}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span>
            )},
          ]}
          data={data}
          searchFields={['surveyNo', 'consumerNo', 'name', 'contractor']}
          onAdd={openAdd} onEdit={openEdit} onDelete={handleDelete} onBulkDelete={handleBulkDelete}
          accentColor={meta.color}
          rowColor={row => STATUS_COLORS[row.status]}
        />
      </div>
      {modal && (
        <WfmModal title={editRow ? 'Edit Survey' : 'New Survey'} onClose={() => setModal(false)} onSave={handleSave} saving={saving}>
          <Row2>
            <Field label={surveyType === 'consumer' ? 'Consumer No.' : 'Asset Code'}>
              <TextInput value={form.consumerNo || ''} onChange={v => setForm(f => ({ ...f, consumerNo: v }))} />
            </Field>
            <Field label="Name/Asset">
              <TextInput value={form.name || ''} onChange={v => setForm(f => ({ ...f, name: v }))} />
            </Field>
          </Row2>
          <Row2>
            <Field label="Subdivision"><SelectInput value={form.subdivision || ''} onChange={v => setForm(f => ({ ...f, subdivision: v }))} options={['Subdivision 1', 'Subdivision 2', 'Subdivision 3']} /></Field>
            <Field label="Contractor"><SelectInput value={form.contractor || ''} onChange={v => setForm(f => ({ ...f, contractor: v }))} options={['Rajesh Infra', 'M/S Sharma', 'Green Tech']} /></Field>
          </Row2>
          <Row2>
            <Field label="Surveyed By"><TextInput value={form.surveyedBy || ''} onChange={v => setForm(f => ({ ...f, surveyedBy: v }))} /></Field>
            <Field label="Survey Date"><TextInput type="date" value={form.surveyDate || ''} onChange={v => setForm(f => ({ ...f, surveyDate: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Meter Status"><SelectInput value={form.meterStatus || ''} onChange={v => setForm(f => ({ ...f, meterStatus: v }))} options={['OK', 'FAULTY', 'MISSING', 'TAMPERED']} /></Field>
            <Field label="Existing Meter Serial"><TextInput value={form.existingMeter || ''} onChange={v => setForm(f => ({ ...f, existingMeter: v }))} /></Field>
          </Row2>
          <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
        </WfmModal>
      )}
      <Toast msg={toast} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// METER MANAGEMENT
// (Master Data now lives in ../master-data/MasterDataPage.js, wired to the real
//  wfm-service Hierarchy API instead of mock data.)
// ═══════════════════════════════════════════════════════════════════════════════
const mkIssues = () => Array.from({ length: 40 }, (_, i) => ({
  id: i + 1,
  issueNo:    `IS-${String(1000 + i).padStart(6, '0')}`,
  serial:     `MTR-${String(89200 + i).padStart(6, '0')}`,
  fromStore:  ['Central Depot', 'North Zone Store', 'South Zone Store'][i % 3],
  contractor: ['Rajesh Infra', 'M/S Sharma', 'Green Tech'][i % 3],
  issuedTo:   `Field Agent ${(i % 5) + 1}`,
  issuedAt:   `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
  purpose:    ['NEW_INSTALLATION', 'REPLACEMENT', 'FAULTY_RETURN'][i % 3],
  status:     ['ISSUED', 'INSTALLED', 'RETURNED'][i % 3],
}));

const mkIncoming = () => Array.from({ length: 30 }, (_, i) => ({
  id: i + 1,
  receiptNo:   `RC-${String(2000 + i).padStart(6, '0')}`,
  serial:      `MTR-${String(79200 + i).padStart(6, '0')}`,
  toStore:     ['Central Depot', 'North Zone Store'][i % 2],
  manufacturer:['Genus Power', 'HPL Electric', 'L&T Meters'][i % 3],
  poNumber:    `PO-${String(500 + i)}`,
  invoiceNo:   `INV-${String(600 + i)}`,
  receivedAt:  `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
  condition:   ['GOOD', 'DAMAGED', 'UNDER_INSPECTION'][i % 3],
}));

export function MeterManagePage({ section = 'issue' }: { section?: any }) {
  const [issueData,    setIssueData]    = useState(mkIssues);
  const [incomingData, setIncomingData] = useState(mkIncoming);
  const [activeTab,    setActiveTab]    = useState(section);
  const [modal,        setModal]        = useState(false);
  const [editRow,      setEditRow]      = useState<any>(null);
  const [form,         setForm]         = useState<any>({});
  const [saving,       setSaving]       = useState(false);
  const [toast,        setToast]        = useState('');

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(''), 3000); };
  const ISSUE_STATUS   = { ISSUED: '#d97706', INSTALLED: '#16a34a', RETURNED: '#94a3b8', CANCELLED: '#dc2626' };
  const INCOMING_COND  = { GOOD: '#16a34a', DAMAGED: '#dc2626', UNDER_INSPECTION: '#d97706' };

  const openAdd  = () => { setEditRow(null); setForm({}); setModal(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ ...row }); setModal(true); };
  const handleSave = () => {
    setSaving(true);
    setTimeout(() => {
      if (activeTab === 'issue') {
        setIssueData(d => {
          const list = [...d];
          if (editRow) { const idx = list.findIndex(r => r.id === editRow.id); if (idx >= 0) list[idx] = { ...editRow, ...form }; }
          else list.unshift({ ...form, id: Date.now(), issueNo: `IS-${Date.now().toString().slice(-6)}`, status: 'ISSUED' });
          return list;
        });
      } else {
        setIncomingData(d => {
          const list = [...d];
          if (editRow) { const idx = list.findIndex(r => r.id === editRow.id); if (idx >= 0) list[idx] = { ...editRow, ...form }; }
          else list.unshift({ ...form, id: Date.now(), receiptNo: `RC-${Date.now().toString().slice(-6)}`, condition: 'GOOD' });
          return list;
        });
      }
      setSaving(false); setModal(false); showToast('Saved');
    }, 600);
  };

  return (
    <>
      <div className="page-header"><h2>Meter Management</h2><p>Issue meters from store and record incoming meter stock</p></div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {[['issue', 'ti-arrow-bar-right', 'Issue Meter', '#1a6bff'], ['incoming', 'ti-arrow-bar-left', 'Incoming Meter', '#0d9488']].map(([k, icon, label, color]) => (
          <button key={k} onClick={() => setActiveTab(k)}
            style={{ padding: '7px 16px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              border: `1.5px solid ${activeTab === k ? color : 'var(--border)'}`,
              background: activeTab === k ? color : '#fff', color: activeTab === k ? '#fff' : 'var(--text2)', transition: 'all .15s' }}>
            <i className={`ti ${icon}`} />{label}
          </button>
        ))}
      </div>

      {activeTab === 'issue' ? (
        <div className="card">
          <WfmDataTable
            columns={[
              { key: 'issueNo',    label: 'Issue No.' },
              { key: 'serial',     label: 'Meter Serial' },
              { key: 'fromStore',  label: 'From Store' },
              { key: 'contractor', label: 'Contractor' },
              { key: 'issuedTo',   label: 'Issued To' },
              { key: 'issuedAt',   label: 'Issued At' },
              { key: 'purpose',    label: 'Purpose', render: v => <span className="pill pill-blue" style={{ fontSize: 9 }}>{v}</span> },
              { key: 'status',     label: 'Status', render: v => <span style={{ fontSize: 9, fontWeight: 600, color: ISSUE_STATUS[v], background: `${ISSUE_STATUS[v]}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span> },
            ]}
            data={issueData}
            searchFields={['issueNo', 'serial', 'contractor', 'issuedTo']}
            onAdd={openAdd} onEdit={openEdit}
            onDelete={row => { setIssueData(d => d.filter(r => r.id !== row.id)); showToast('Deleted'); }}
            onBulkDelete={rows => { const ids = new Set(rows.map(r => r.id)); setIssueData(d => d.filter(r => !ids.has(r.id))); }}
            accentColor="#1a6bff"
            rowColor={row => ISSUE_STATUS[row.status]}
          />
        </div>
      ) : (
        <div className="card">
          <WfmDataTable
            columns={[
              { key: 'receiptNo',    label: 'Receipt No.' },
              { key: 'serial',       label: 'Meter Serial' },
              { key: 'toStore',      label: 'To Store' },
              { key: 'manufacturer', label: 'Manufacturer' },
              { key: 'poNumber',     label: 'PO No.' },
              { key: 'invoiceNo',    label: 'Invoice No.' },
              { key: 'receivedAt',   label: 'Received At' },
              { key: 'condition',    label: 'Condition', render: v => <span style={{ fontSize: 9, fontWeight: 600, color: INCOMING_COND[v], background: `${INCOMING_COND[v]}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span> },
            ]}
            data={incomingData}
            searchFields={['receiptNo', 'serial', 'manufacturer', 'poNumber']}
            onAdd={openAdd} onEdit={openEdit}
            onDelete={row => { setIncomingData(d => d.filter(r => r.id !== row.id)); showToast('Deleted'); }}
            onBulkDelete={rows => { const ids = new Set(rows.map(r => r.id)); setIncomingData(d => d.filter(r => !ids.has(r.id))); }}
            accentColor="#0d9488"
            rowColor={row => INCOMING_COND[row.condition]}
          />
        </div>
      )}

      {modal && (
        <WfmModal title={editRow ? 'Edit Record' : `New ${activeTab === 'issue' ? 'Issue' : 'Incoming'}`} onClose={() => setModal(false)} onSave={handleSave} saving={saving}>
          {activeTab === 'issue' ? (
            <>
              <Row2>
                <Field label="Meter Serial" required><TextInput value={form.serial || ''} onChange={v => setForm(f => ({ ...f, serial: v }))} /></Field>
                <Field label="From Store"><SelectInput value={form.fromStore || ''} onChange={v => setForm(f => ({ ...f, fromStore: v }))} options={['Central Depot', 'North Zone Store', 'South Zone Store']} /></Field>
              </Row2>
              <Row2>
                <Field label="Contractor"><SelectInput value={form.contractor || ''} onChange={v => setForm(f => ({ ...f, contractor: v }))} options={['Rajesh Infra', 'M/S Sharma', 'Green Tech']} /></Field>
                <Field label="Issued To"><TextInput value={form.issuedTo || ''} onChange={v => setForm(f => ({ ...f, issuedTo: v }))} /></Field>
              </Row2>
              <Row2>
                <Field label="Purpose"><SelectInput value={form.purpose || ''} onChange={v => setForm(f => ({ ...f, purpose: v }))} options={['NEW_INSTALLATION', 'REPLACEMENT', 'FAULTY_RETURN']} /></Field>
                <Field label="Status"><SelectInput value={form.status || 'ISSUED'} onChange={v => setForm(f => ({ ...f, status: v }))} options={['ISSUED', 'INSTALLED', 'RETURNED', 'CANCELLED']} /></Field>
              </Row2>
            </>
          ) : (
            <>
              <Row2>
                <Field label="Meter Serial" required><TextInput value={form.serial || ''} onChange={v => setForm(f => ({ ...f, serial: v }))} /></Field>
                <Field label="To Store"><SelectInput value={form.toStore || ''} onChange={v => setForm(f => ({ ...f, toStore: v }))} options={['Central Depot', 'North Zone Store']} /></Field>
              </Row2>
              <Row2>
                <Field label="Manufacturer"><SelectInput value={form.manufacturer || ''} onChange={v => setForm(f => ({ ...f, manufacturer: v }))} options={['Genus Power', 'HPL Electric', 'L&T Meters']} /></Field>
                <Field label="PO Number"><TextInput value={form.poNumber || ''} onChange={v => setForm(f => ({ ...f, poNumber: v }))} /></Field>
              </Row2>
              <Row2>
                <Field label="Invoice Number"><TextInput value={form.invoiceNo || ''} onChange={v => setForm(f => ({ ...f, invoiceNo: v }))} /></Field>
                <Field label="Condition"><SelectInput value={form.condition || 'GOOD'} onChange={v => setForm(f => ({ ...f, condition: v }))} options={['GOOD', 'DAMAGED', 'UNDER_INSPECTION']} /></Field>
              </Row2>
            </>
          )}
          <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
        </WfmModal>
      )}
      <Toast msg={toast} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// REPORT DOWNLOAD
// ═══════════════════════════════════════════════════════════════════════════════
const REPORT_OPTIONS = [
  { key: 'new-consumer',   label: 'New Consumer Meter Report',  icon: 'ti-user-plus',      color: '#1a6bff', count: 18720 },
  { key: 'new-feeder',     label: 'New Feeder Meter Report',    icon: 'ti-bolt',            color: '#0d9488', count: 3410  },
  { key: 'new-dt',         label: 'New DT Meter Report',        icon: 'ti-transformer',     color: '#7c3aed', count: 5820  },
  { key: 'new-dtc',        label: 'New DTC Meter Report',       icon: 'ti-circuit-board',   color: '#d97706', count: 4210  },
  { key: 'new-htc',        label: 'New HTC Meter Report',       icon: 'ti-plug',            color: '#dc2626', count: 1740  },
  { key: 'consumer-survey',label: 'Consumer Survey Report',     icon: 'ti-clipboard-list',  color: '#1a6bff', count: 12340 },
  { key: 'feeder-survey',  label: 'Feeder Survey Report',       icon: 'ti-clipboard-check', color: '#0d9488', count: 2310  },
  { key: 'dt-survey',      label: 'DT Survey Report',           icon: 'ti-clipboard-data',  color: '#7c3aed', count: 3820  },
  { key: 'dtc-survey',     label: 'DTC Survey Report',          icon: 'ti-clipboard-text',  color: '#d97706', count: 3040  },
  { key: 'htc-survey',     label: 'HTC Survey Report',          icon: 'ti-clipboard-copy',  color: '#dc2626', count: 1120  },
  { key: 'full-report',    label: 'Full Meter Report',          icon: 'ti-report-analytics', color: '#475569', count: 33900 },
  { key: 'approval-report',label: 'Approval Report',            icon: 'ti-circle-check',    color: '#16a34a', count: 14820 },
  { key: 'rejection-report',label: 'Rejection Report',          icon: 'ti-circle-x',        color: '#dc2626', count: 1420  },
];

export function ReportDownload() {
  const [selected,   setSelected]   = useState('');
  const [fromDate,   setFromDate]   = useState('');
  const [toDate,     setToDate]     = useState('');
  const [format,     setFormat]     = useState('xlsx');
  const [downloading,setDownloading]= useState(false);
  const [done,       setDone]       = useState('');
  const inp = { padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none', background: '#fff' };

  const handleDownload = () => {
    if (!selected) return;
    setDownloading(true);
    setTimeout(() => {
      setDownloading(false);
      const rpt = REPORT_OPTIONS.find(r => r.key === selected);
      setDone(`✓ ${rpt.label} (${rpt.count.toLocaleString()} records) downloaded as ${format.toUpperCase()}`);
      setTimeout(() => setDone(''), 5000);
    }, 1800);
  };

  return (
    <>
      <div className="page-header"><h2><i className="ti ti-download" style={{ color: '#1a6bff', marginRight: 8 }} />Report Download</h2><p>Select a report type and date range to download</p></div>

      {/* Report selector grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: 10, marginBottom: 16 }}>
        {REPORT_OPTIONS.map(r => (
          <button key={r.key} onClick={() => setSelected(r.key)}
            style={{ textAlign: 'left', padding: '12px 14px', borderRadius: 10, cursor: 'pointer', border: `2px solid ${selected === r.key ? r.color : 'var(--border)'}`, background: selected === r.key ? `${r.color}08` : '#fff', transition: 'all .15s' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: `${r.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, color: r.color, flexShrink: 0 }}>
                <i className={`ti ${r.icon}`} />
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: selected === r.key ? r.color : 'var(--text)', marginBottom: 2 }}>{r.label}</div>
                <div style={{ fontSize: 10, color: 'var(--text3)' }}>{r.count.toLocaleString()} records</div>
              </div>
            </div>
            {selected === r.key && <div style={{ width: 6, height: 6, borderRadius: '50%', background: r.color, marginTop: 6 }} />}
          </button>
        ))}
      </div>

      {/* Download options */}
      <div className="card" style={{ maxWidth: 560 }}>
        <h3 style={{ marginBottom: 12 }}>Download Options</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>From Date</label>
            <input type="date" style={{ ...inp, width: '100%' }} value={fromDate} onChange={e => setFromDate(e.target.value)} />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>To Date</label>
            <input type="date" style={{ ...inp, width: '100%' }} value={toDate} onChange={e => setToDate(e.target.value)} />
          </div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>Format</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {['xlsx', 'csv', 'pdf'].map(f => (
              <button key={f} onClick={() => setFormat(f)}
                style={{ padding: '6px 16px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  border: `1.5px solid ${format === f ? '#1a6bff' : 'var(--border)'}`,
                  background: format === f ? '#1a6bff' : '#fff', color: format === f ? '#fff' : 'var(--text2)' }}>
                {f.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <button className="btn-sm btn-primary" onClick={handleDownload} disabled={!selected || downloading}
          style={{ padding: '8px 24px', fontWeight: 700, fontSize: 13 }}>
          {downloading
            ? <><i className="ti ti-loader-2" style={{ marginRight: 5, animation: 'spin .8s linear infinite' }} />Preparing Download…</>
            : <><i className="ti ti-download" style={{ marginRight: 5 }} />Download Report</>}
        </button>
        {done && <div style={{ marginTop: 10, fontSize: 12, color: '#16a34a', fontWeight: 600 }}>{done}</div>}
        {!selected && <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text3)' }}>Select a report type above to enable download</div>}
      </div>
      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </>
  );
}
