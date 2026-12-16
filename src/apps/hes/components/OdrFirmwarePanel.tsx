import React, { useEffect, useState } from 'react';
import { firmwareApi, sendCommand } from '../services/odrService';

const MAKERS = ['JNE', 'OAK', 'MTP', 'HEXING', 'JPM', 'INISH', 'RMI', 'ALLIED', 'LNT', 'LAN', 'EPPELTONE', 'FLASH', 'HPL', 'HPLS', 'HPLT', 'HPL1A', 'MSE1', 'MSE'];
const TYPES = ['Single Phase', 'Three Phase', 'CT Meter', 'HT Meter'];
const COLS = ['fileName', 'uploadDatetime', 'imageIdentifier', 'status', 'version', 'manufacturer', 'deviceType'];
const EMPTY = { manufacturer: '', deviceType: '', version: '', status: '', imageIdentifier: '' };
const ctl: React.CSSProperties = { padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none' };

export default function OdrFirmwarePanel({ meters, notify }: { meters: string[]; notify: (ok: boolean, msg: string) => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<typeof EMPTY | null>(null); // open modal
  const [edit, setEdit] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => firmwareApi.list().then(setRows).catch((e) => notify(false, `Failed to load firmware: ${e.message}`));
  useEffect(() => { load(); }, []); // eslint-disable-line

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await action(); notify(true, done); setForm(null); setPicked([]); await load(); }
    catch (e: any) { notify(false, e.message); }
    finally { setBusy(false); }
  };

  const pickFile = (f?: File) => {
    const bad = f && (!/\.r?bin$/i.test(f.name) ? 'Only .bin and .rbin files are allowed.' : f.size > 5 * 1024 * 1024 ? 'File size exceeds 5MB.' : '');
    if (bad) notify(false, bad);
    setFile(bad ? null : f ?? null);
  };

  const save = () => {
    if (!form) return;
    const { imageIdentifier, ...meta } = form;
    if (edit) return run(() => firmwareApi.update(form), 'Firmware updated.');
    if (!file || !meta.manufacturer || !meta.deviceType) return notify(false, 'Select a file, manufacturer and device type.');
    run(() => firmwareApi.upload(file, meta), 'Firmware uploaded.');
  };

  const shown = rows.filter((r) => !search || COLS.some((c) => String(r[c] ?? '').toLowerCase().includes(search.toLowerCase())));
  const exportCsv = () => {
    const csv = [COLS, ...shown.map((r) => COLS.map((c) => r[c] ?? ''))].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'firmware.csv';
    a.click();
  };

  const select = (label: string, key: 'manufacturer' | 'deviceType' | 'status', options: string[]) => (
    <select aria-label={label} style={ctl} value={form![key]} onChange={(e) => setForm({ ...form!, [key]: e.target.value })}>
      <option value="">{label}</option>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <div style={{ marginBottom: '1rem' }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <button className="btn-sm btn-primary" onClick={() => { setEdit(false); setFile(null); setForm(EMPTY); }}><i className="ti ti-plus"></i> Add Firmware</button>
        <input placeholder="Search firmware" style={{ ...ctl, flex: 1 }} value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn-sm" onClick={exportCsv} disabled={!shown.length}><i className="ti ti-download"></i> CSV Export</button>
        <button className="btn-sm btn-primary" disabled={busy || !picked.length || !meters.length}
          onClick={() => run(() => sendCommand('/firmware/multi/config/add', { configVals: picked, devices: meters }), 'Firmware upgrade triggered.')}>
          <i className="ti ti-cloud-upload"></i> Firmware Upgrade
        </button>
      </div>

      <div style={{ overflow: 'auto', maxHeight: 220 }}>
        <table className="odr-table">
          <thead><tr><th></th>{COLS.map((c) => <th key={c}>{c}</th>)}<th>Actions</th></tr></thead>
          <tbody>
            {shown.map((r, i) => {
              const id = r.imageIdentifier || r.fileName;
              return (
                <tr key={id || i}>
                  <td><input type="checkbox" aria-label={`Select ${id}`} checked={picked.includes(id)} onChange={() => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} /></td>
                  {COLS.map((c) => <td key={c}>{r[c] || '—'}</td>)}
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn-sm" onClick={() => { setEdit(true); setForm({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k] || ''])) }); }}>Edit</button>{' '}
                    <button className="btn-sm" disabled={busy} style={{ color: 'var(--danger)' }}
                      onClick={() => window.confirm('Are you sure you want to delete this firmware?') && run(() => firmwareApi.remove(r.fileName || id), 'Firmware deleted.')}>Delete</button>
                  </td>
                </tr>
              );
            })}
            {!shown.length && <tr><td colSpan={COLS.length + 2}>No firmware found.</td></tr>}
          </tbody>
        </table>
      </div>

      {form && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div role="dialog" aria-label="Firmware" className="card" style={{ width: 380, maxWidth: '95%', padding: '1rem', background: '#fff', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>{edit ? 'Update' : 'Add'} Firmware</h3>
            {select('Select Manufacturer', 'manufacturer', MAKERS)}
            {select('Select Meter Type', 'deviceType', TYPES)}
            <input aria-label="Firmware version" placeholder="Firmware Version" style={ctl} value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
            {select('Select Status', 'status', ['Active', 'Inactive'])}
            {!edit && <input type="file" accept=".rbin,.bin" style={ctl} onChange={(e) => pickFile(e.target.files?.[0])} />}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn-sm" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn-sm btn-primary" disabled={busy} onClick={save}>{edit ? 'Update' : 'Add'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
