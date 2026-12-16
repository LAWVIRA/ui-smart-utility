import React, { useState } from 'react';
import WfmDataTable from '../../components/WfmDataTable';

const TYPE_META = {
  consumer: { label: 'Consumer Meter',  color: '#1a6bff' },
  feeder:   { label: 'Feeder Meter',    color: '#0d9488' },
  dt:       { label: 'DT Meter',        color: '#7c3aed' },
  dtc:      { label: 'DTC Meter',       color: '#d97706' },
  htc:      { label: 'HTC Meter',       color: '#dc2626' },
};

const mkReportData = (status) => Array.from({ length: 60 }, (_, i) => ({
  id: i + 1,
  serial:         `MTR-${String(89200 + i).padStart(6, '0')}`,
  meterType:      ['CONSUMER', 'FEEDER', 'DT', 'DTC', 'HTC'][i % 5],
  consumerNo:     `CON-${String(10000 + i)}`,
  consumerName:   ['Ramesh Kumar', 'Sita Devi', 'Ajay Sharma', 'Priya Singh', 'Mohan Lal'][i % 5],
  contractor:     ['Rajesh Infra', 'M/S Sharma', 'Green Tech'][i % 3],
  subdivision:    `Subdivision ${(i % 5) + 1}`,
  installDate:    `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
  approvalStatus: status,
  approvedBy:     status === 'APPROVED' ? ['Admin', 'Supervisor', 'Manager'][i % 3] : undefined,
  approvedAt:     status === 'APPROVED' ? `2024-0${(i % 9) + 1}-${String((i % 28) + 1).padStart(2, '0')}` : undefined,
  rejectedBy:     status === 'REJECTED' ? ['Admin', 'Supervisor'][i % 2] : undefined,
  rejectedAt:     status === 'REJECTED' ? `2024-0${(i % 9) + 1}-${String((i % 28) + 1).padStart(2, '0')}` : undefined,
  rejectionReason:status === 'REJECTED' ? ['Wrong meter type', 'Missing documents', 'Photo not clear', 'Serial mismatch'][i % 4] : undefined,
}));

// ── APPROVAL REPORT ───────────────────────────────────────────────────────────
export function ApprovalReport({ meterType = 'consumer' }: { meterType?: any }) {
  const meta = TYPE_META[meterType];
  const [data, setData] = useState<any>(() => mkReportData('APPROVED').filter(r => r.meterType === meterType.toUpperCase()));
  const [toast, setToast] = useState('');

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(''), 3000); };

  const reject = (row) => {
    setData(d => d.filter(r => r.id !== row.id));
    showToast('Moved to Rejected Report');
  };

  return (
    <>
      <div className="page-header">
        <h2><i className="ti ti-circle-check" style={{ color: '#16a34a', marginRight: 8 }} />Approval Report — {meta.label}</h2>
        <p>Approved meter installations — verify and re-approve or reject</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 12 }}>
        {[['Total Approved', data.length, '#16a34a'], ['This Month', Math.floor(data.length * 0.3), '#1a6bff'], ['Today', Math.floor(data.length * 0.05), '#0d9488']].map(([l, v, c]) => (
          <div key={l} className="card" style={{ borderLeft: `3px solid ${c}`, padding: '10px 14px' }}>
            <div style={{ fontSize: 10, color: 'var(--text3)' }}>{l}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: c }}>{v}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <WfmDataTable
          columns={[
            { key: 'serial',         label: 'Meter Serial' },
            { key: 'consumerNo',     label: 'Consumer No.' },
            { key: 'consumerName',   label: 'Name' },
            { key: 'contractor',     label: 'Contractor' },
            { key: 'subdivision',    label: 'Subdivision' },
            { key: 'installDate',    label: 'Install Date' },
            { key: 'approvedBy',     label: 'Approved By' },
            { key: 'approvedAt',     label: 'Approved At' },
            { key: 'approvalStatus', label: 'Status', render: () => <span className="pill pill-green" style={{ fontSize: 9 }}>APPROVED</span> },
          ]}
          data={data}
          searchFields={['serial', 'consumerNo', 'consumerName', 'contractor']}
          accentColor="#16a34a"
          onEdit={() => {}}
          onDelete={null}
          extraActions={row => (
            <button className="btn-sm" onClick={() => reject(row)}
              style={{ padding: '3px 8px', fontSize: 10, color: '#dc2626', borderColor: '#fecaca' }}>
              <i className="ti ti-circle-x" style={{ marginRight: 3 }} />Reject
            </button>
          )}
        />
      </div>
      {toast && <Toast msg={toast} />}
    </>
  );
}

// ── REJECTION REPORT ──────────────────────────────────────────────────────────
export function RejectionReport({ meterType = 'consumer' }: { meterType?: any }) {
  const meta = TYPE_META[meterType];
  const [data, setData] = useState<any>(() => mkReportData('REJECTED').filter(r => r.meterType === meterType.toUpperCase()));
  const [toast, setToast] = useState('');

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(''), 3000); };

  const reApprove = (row) => {
    setData(d => d.map(r => r.id === row.id ? { ...r, approvalStatus: 'APPROVED', approvedBy: 'Admin', approvedAt: new Date().toISOString().slice(0, 10) } : r));
    showToast('Re-approved and moved to Approval Report');
  };

  return (
    <>
      <div className="page-header">
        <h2><i className="ti ti-circle-x" style={{ color: '#dc2626', marginRight: 8 }} />Rejection Report — {meta.label}</h2>
        <p>Rejected meter installations — re-approve or confirm rejection</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 12 }}>
        {[['Total Rejected', data.length, '#dc2626'], ['This Month', Math.floor(data.length * 0.3), '#d97706'], ['Re-approved', data.filter(r => r.approvalStatus === 'APPROVED').length, '#16a34a']].map(([l, v, c]) => (
          <div key={l} className="card" style={{ borderLeft: `3px solid ${c}`, padding: '10px 14px' }}>
            <div style={{ fontSize: 10, color: 'var(--text3)' }}>{l}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: c }}>{v}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <WfmDataTable
          columns={[
            { key: 'serial',          label: 'Meter Serial' },
            { key: 'consumerNo',      label: 'Consumer No.' },
            { key: 'consumerName',    label: 'Name' },
            { key: 'contractor',      label: 'Contractor' },
            { key: 'subdivision',     label: 'Subdivision' },
            { key: 'installDate',     label: 'Install Date' },
            { key: 'rejectedBy',      label: 'Rejected By' },
            { key: 'rejectedAt',      label: 'Rejected At' },
            { key: 'rejectionReason', label: 'Reason', render: v => <span style={{ fontSize: 10, color: '#dc2626' }}>{v}</span> },
            { key: 'approvalStatus',  label: 'Status', render: v => <span className={`pill ${v === 'APPROVED' ? 'pill-green' : 'pill-red'}`} style={{ fontSize: 9 }}>{v}</span> },
          ]}
          data={data}
          searchFields={['serial', 'consumerNo', 'consumerName', 'rejectionReason']}
          accentColor="#dc2626"
          onEdit={() => {}}
          onDelete={null}
          rowColor={row => row.approvalStatus === 'APPROVED' ? '#16a34a' : '#dc2626'}
          extraActions={row => row.approvalStatus !== 'APPROVED' && (
            <button className="btn-sm" onClick={() => reApprove(row)}
              style={{ padding: '3px 8px', fontSize: 10, background: '#16a34a', color: '#fff', border: 'none', fontWeight: 600 }}>
              <i className="ti ti-circle-check" style={{ marginRight: 3 }} />Re-Approve
            </button>
          )}
        />
      </div>
      {toast && <Toast msg={toast} />}
    </>
  );
}

// ── FULL METER REPORT ─────────────────────────────────────────────────────────
export function FullMeterReport() {
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter,   setTypeFilter]   = useState('');
  const [data] = useState<any>(() => Array.from({ length: 200 }, (_, i) => ({
    id: i + 1,
    serial:         `MTR-${String(89200 + i).padStart(6, '0')}`,
    meterType:      ['CONSUMER', 'FEEDER', 'DT', 'DTC', 'HTC'][i % 5],
    consumerNo:     `CON-${String(10000 + i)}`,
    consumerName:   ['Ramesh Kumar', 'Sita Devi', 'Ajay Sharma', 'Priya Singh', 'Mohan Lal'][i % 5],
    contractor:     ['Rajesh Infra', 'M/S Sharma', 'Green Tech'][i % 3],
    subdivision:    `Subdivision ${(i % 5) + 1}`,
    installDate:    `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
    approvalStatus: ['PENDING', 'APPROVED', 'REJECTED'][i % 3],
    pushedToHes:    i % 5 === 0,
  })));

  const STATUS_COLORS = { PENDING: '#d97706', APPROVED: '#16a34a', REJECTED: '#dc2626' };
  const filtered = data.filter(r => (!statusFilter || r.approvalStatus === statusFilter) && (!typeFilter || r.meterType === typeFilter));
  const inp = { padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none', background: '#fff' };

  return (
    <>
      <div className="page-header">
        <h2><i className="ti ti-report-analytics" style={{ color: '#1a6bff', marginRight: 8 }} />Full Meter Report</h2>
        <p>Complete view of all meter installations across all types and statuses</p>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <select style={inp} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          {['PENDING', 'APPROVED', 'REJECTED'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select style={inp} value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
          <option value="">All Types</option>
          {['CONSUMER', 'FEEDER', 'DT', 'DTC', 'HTC'].map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <button className="btn-sm" style={{ marginLeft: 'auto', background: '#1a6bff', color: '#fff', border: 'none', fontWeight: 600 }}>
          <i className="ti ti-download" style={{ marginRight: 4 }} />Export Excel
        </button>
      </div>

      <div className="card">
        <WfmDataTable
          columns={[
            { key: 'serial',         label: 'Meter Serial' },
            { key: 'meterType',      label: 'Type', render: v => <span className="pill pill-blue" style={{ fontSize: 9 }}>{v}</span> },
            { key: 'consumerNo',     label: 'Consumer No.' },
            { key: 'consumerName',   label: 'Name' },
            { key: 'contractor',     label: 'Contractor' },
            { key: 'subdivision',    label: 'Subdivision' },
            { key: 'installDate',    label: 'Install Date' },
            { key: 'approvalStatus', label: 'Status', render: v => <span style={{ fontSize: 9, fontWeight: 600, color: STATUS_COLORS[v], background: `${STATUS_COLORS[v]}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span> },
            { key: 'pushedToHes',    label: 'HES', render: v => <span className={`pill ${v ? 'pill-green' : ''}`} style={{ fontSize: 9 }}>{v ? 'Pushed' : '—'}</span> },
          ]}
          data={filtered}
          searchFields={['serial', 'consumerNo', 'consumerName', 'contractor']}
          accentColor="#1a6bff"
        />
      </div>
    </>
  );
}

function Toast({ msg }: { msg?: any }) {
  return (
    <div style={{ position: 'fixed', bottom: 20, right: 20, background: '#1e293b', color: '#fff', padding: '10px 18px', borderRadius: 8, fontSize: 12, fontWeight: 600, zIndex: 2000, boxShadow: '0 4px 16px rgba(0,0,0,.2)' }}>
      <i className="ti ti-check" style={{ marginRight: 6 }} />{msg}
    </div>
  );
}