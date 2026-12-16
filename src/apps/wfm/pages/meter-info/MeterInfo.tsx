import React, { useState } from 'react';
import WfmDataTable from '../../components/WfmDataTable';
import WfmModal, { Field, TextInput, SelectInput, Row2 } from '../../components/WfmModal';

const TYPE_CONFIG = {
  consumer: { label: 'New Consumer Meter', color: '#1a6bff', icon: 'ti-user-plus',     installationType: 'NEW_CONSUMER' },
  feeder:   { label: 'New Feeder Meter',   color: '#0d9488', icon: 'ti-bolt',           installationType: 'NEW_FEEDER'   },
  dt:       { label: 'New DT Meter',       color: '#7c3aed', icon: 'ti-transformer',    installationType: 'NEW_DT'       },
  dtc:      { label: 'New DTC Meter',      color: '#d97706', icon: 'ti-circuit-board',  installationType: 'NEW_DTC'      },
  htc:      { label: 'New HTC Meter',      color: '#dc2626', icon: 'ti-plug',           installationType: 'NEW_HTC'      },
};

const mkInstallations = (type) => Array.from({ length: 40 }, (_, i) => ({
  id: i + 1,
  serial:       `MTR-${String(89200 + i).padStart(6, '0')}`,
  consumerNo:   type === 'consumer' ? `CON-${String(10000 + i).padStart(6, '0')}` : undefined,
  consumerName: type === 'consumer' ? ['Ramesh Kumar', 'Sita Devi', 'Ajay Sharma', 'Priya Singh', 'Mohan Lal'][i % 5] : undefined,
  assetCode:    type !== 'consumer' ? `ASSET-${String(1000 + i).padStart(4, '0')}` : undefined,
  zone:         `Zone ${(i % 2) + 1}`,
  subdivision:  `Subdivision ${(i % 5) + 1}`,
  contractor:   ['Rajesh Infra', 'M/S Sharma', 'Green Tech'][i % 3],
  installDate:  `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
  approvalStatus: ['PENDING', 'APPROVED', 'REJECTED'][i % 3],
  pushedToHes:  i % 5 === 0,
  hesDeviceId:  i % 5 === 0 ? `HES-DEV-${1000 + i}` : null,
}));

const STATUS_COLORS = { PENDING: '#d97706', APPROVED: '#16a34a', REJECTED: '#dc2626' };

export default function MeterInfo({ meterType = 'consumer' }: { meterType?: any }) {
  const cfg = TYPE_CONFIG[meterType];
  const [data,    setData]    = useState<any>(() => mkInstallations(meterType));
  const [modal,   setModal]   = useState(false);
  const [editRow, setEditRow] = useState<any>(null);
  const [form,    setForm]    = useState<any>({});
  const [saving,  setSaving]  = useState(false);
  const [toast,   setToast]   = useState('');

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const openAdd  = () => { setEditRow(null); setForm({}); setModal(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ ...row }); setModal(true); };
  const handleSave = () => {
    setSaving(true);
    setTimeout(() => {
      setData(d => {
        const list = [...d];
        if (editRow) {
          const idx = list.findIndex(r => r.id === editRow.id);
          if (idx >= 0) list[idx] = { ...editRow, ...form };
        } else {
          list.unshift({ ...form, id: Date.now(), approvalStatus: 'PENDING', pushedToHes: false });
        }
        return list;
      });
      setSaving(false); setModal(false);
      showToast(editRow ? 'Updated successfully' : 'Installation recorded');
    }, 600);
  };
  const handleDelete     = (row) => { setData(d => d.filter(r => r.id !== row.id)); showToast('Deleted'); };
  const handleBulkDelete = (rows) => { const ids = new Set(rows.map(r => r.id)); setData(d => d.filter(r => !ids.has(r.id))); showToast(`${rows.length} records deleted`); };

  const pushToHes = (row, bulk = false) => {
    setData(d => d.map(r => (!bulk ? r.id === row.id : row.some(rr => rr.id === r.id)) && r.approvalStatus === 'APPROVED'
      ? { ...r, pushedToHes: true, hesDeviceId: `HES-DEV-${r.id}` } : r));
    showToast(bulk ? `${row.length} meters pushed to HES` : 'Pushed to HES');
  };

  const summary = {
    total:    data.length,
    pending:  data.filter(r => r.approvalStatus === 'PENDING').length,
    approved: data.filter(r => r.approvalStatus === 'APPROVED').length,
    rejected: data.filter(r => r.approvalStatus === 'REJECTED').length,
    pushed:   data.filter(r => r.pushedToHes).length,
  };

  return (
    <>
      <div className="page-header">
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <i className={`ti ${cfg.icon}`} style={{ color: cfg.color }} />
          {cfg.label}
        </h2>
        <p>Meter installation records with approval workflow and HES push</p>
      </div>

      {/* KPI */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 8, marginBottom: 12 }}>
        {[
          ['Total',    summary.total,    cfg.color,  'ti-device-analytics'],
          ['Pending',  summary.pending,  '#d97706',  'ti-clock'],
          ['Approved', summary.approved, '#16a34a',  'ti-circle-check'],
          ['Rejected', summary.rejected, '#dc2626',  'ti-circle-x'],
          ['HES Pushed',summary.pushed,  '#7c3aed',  'ti-send'],
        ].map(([l, v, c, icon]) => (
          <div key={l} className="card" style={{ borderBottom: `3px solid ${c}`, padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 28, height: 28, borderRadius: 6, background: `${c}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, color: c }}>
                <i className={`ti ${icon}`} />
              </div>
              <div><div style={{ fontSize: 9, color: 'var(--text3)' }}>{l}</div><div style={{ fontSize: 15, fontWeight: 800, color: c }}>{v}</div></div>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <WfmDataTable
          columns={[
            { key: 'serial',        label: 'Meter Serial' },
            ...(meterType === 'consumer' ? [
              { key: 'consumerNo',   label: 'Consumer No.' },
              { key: 'consumerName', label: 'Consumer Name' },
            ] : [
              { key: 'assetCode',    label: 'Asset Code' },
            ]),
            { key: 'zone',          label: 'Zone' },
            { key: 'subdivision',   label: 'Subdivision' },
            { key: 'contractor',    label: 'Contractor' },
            { key: 'installDate',   label: 'Install Date' },
            { key: 'approvalStatus', label: 'Status', render: v => (
              <span style={{ fontSize: 9, fontWeight: 600, color: STATUS_COLORS[v], background: `${STATUS_COLORS[v]}18`, padding: '2px 7px', borderRadius: 4 }}>{v}</span>
            )},
            { key: 'pushedToHes',   label: 'HES', render: v => v
              ? <span className="pill pill-green" style={{ fontSize: 9 }}>Pushed</span>
              : <span className="pill" style={{ fontSize: 9 }}>—</span>
            },
          ]}
          data={data}
          searchFields={['serial', 'consumerNo', 'consumerName', 'assetCode', 'contractor']}
          onAdd={openAdd}
          onEdit={openEdit}
          onDelete={handleDelete}
          onBulkDelete={handleBulkDelete}
          rowColor={row => STATUS_COLORS[row.approvalStatus]}
          accentColor={cfg.color}
          extraActions={row => (
            !row.pushedToHes && row.approvalStatus === 'APPROVED' && (
              <button className="btn-sm" onClick={() => pushToHes(row)}
                style={{ padding: '3px 8px', fontSize: 11, background: '#7c3aed', color: '#fff', border: 'none', fontWeight: 600 }}>
                <i className="ti ti-send" style={{ marginRight: 3 }} />Push HES
              </button>
            )
          )}
        />
      </div>

      {/* Add/Edit modal */}
      {modal && (
        <WfmModal title={editRow ? `Edit ${cfg.label}` : `Add ${cfg.label}`} onClose={() => setModal(false)} onSave={handleSave} saving={saving} width={560}>
          <Row2>
            <Field label="Meter Serial" required><TextInput value={form.serial || ''} onChange={v => setForm(f => ({ ...f, serial: v }))} /></Field>
            <Field label="Contractor"><SelectInput value={form.contractor || ''} onChange={v => setForm(f => ({ ...f, contractor: v }))} options={['Rajesh Infra', 'M/S Sharma', 'Green Tech']} /></Field>
          </Row2>
          {meterType === 'consumer' && (
            <>
              <Row2>
                <Field label="Consumer No."><TextInput value={form.consumerNo || ''} onChange={v => setForm(f => ({ ...f, consumerNo: v }))} /></Field>
                <Field label="Consumer Name"><TextInput value={form.consumerName || ''} onChange={v => setForm(f => ({ ...f, consumerName: v }))} /></Field>
              </Row2>
              <Field label="Consumer Address"><TextInput value={form.address || ''} onChange={v => setForm(f => ({ ...f, address: v }))} /></Field>
            </>
          )}
          {meterType !== 'consumer' && (
            <Row2>
              <Field label="Asset Code"><TextInput value={form.assetCode || ''} onChange={v => setForm(f => ({ ...f, assetCode: v }))} /></Field>
              <Field label="Capacity (KVA)"><TextInput type="number" value={form.capacity || ''} onChange={v => setForm(f => ({ ...f, capacity: v }))} /></Field>
            </Row2>
          )}
          <Row2>
            <Field label="Zone"><SelectInput value={form.zone || ''} onChange={v => setForm(f => ({ ...f, zone: v }))} options={['Zone 1', 'Zone 2']} /></Field>
            <Field label="Subdivision"><SelectInput value={form.subdivision || ''} onChange={v => setForm(f => ({ ...f, subdivision: v }))} options={['Subdivision 1', 'Subdivision 2', 'Subdivision 3']} /></Field>
          </Row2>
          <Row2>
            <Field label="Install Date"><TextInput type="date" value={form.installDate || ''} onChange={v => setForm(f => ({ ...f, installDate: v }))} /></Field>
            <Field label="Old Meter Serial"><TextInput value={form.oldMeterSerial || ''} onChange={v => setForm(f => ({ ...f, oldMeterSerial: v }))} /></Field>
          </Row2>
          <Row2>
            <Field label="Old Reading"><TextInput type="number" value={form.oldReading || ''} onChange={v => setForm(f => ({ ...f, oldReading: v }))} /></Field>
            <Field label="New Reading"><TextInput type="number" value={form.newReading || ''} onChange={v => setForm(f => ({ ...f, newReading: v }))} /></Field>
          </Row2>
          <Field label="Remarks"><TextInput value={form.remarks || ''} onChange={v => setForm(f => ({ ...f, remarks: v }))} /></Field>
        </WfmModal>
      )}

      {/* Toast */}
      {toast && (
        <div style={{ position: 'fixed', bottom: 20, right: 20, background: '#1e293b', color: '#fff', padding: '10px 18px', borderRadius: 8, fontSize: 12, fontWeight: 600, zIndex: 2000, boxShadow: '0 4px 16px rgba(0,0,0,.2)' }}>
          <i className="ti ti-check" style={{ marginRight: 6 }} />{toast}
        </div>
      )}
    </>
  );
}
