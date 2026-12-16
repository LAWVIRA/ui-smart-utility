import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router';
import WfmDataTable from '../../components/WfmDataTable';
import WfmModal, { Field, TextInput, SelectInput } from '../../components/WfmModal';
import productionMeterApi from '../../api/productionMeterApi';
import orgApi from '../../api/orgApi';
import useWfmRole from '../../utils/useWfmRole';

// ═══════════════════════════════════════════════════════════════════════════════
// INVENTORY (formerly "Meter Management") — backed live by wfm-service's
// ProductionMeterController. Two tabs:
//
//   Issue Meter — lists ONLY meters with meterStatus = IN_STORE (meters a
//     store has already accepted and can now hand out). Admin/store selects
//     one or many meters via checkbox, picks a contractor from a username
//     dropdown, and assigns them all in one call
//     (POST /assign-contractor-bulk). The contractor dropdown only ever
//     lists CONTRACTOR-type orgs IN THE CALLER'S OWN TENANT — the backend
//     enforces this by resolving contractorUsername through a tenant +
//     org_type scoped lookup, so a username from another tenant simply
//     isn't found, not silently rejected after the fact.
//
//   Store — lists ONLY meters with meterStatus = PENDING (added by a
//     manufacturer, not yet accepted into any store). Store user Accepts
//     (-> IN_STORE) or Rejects (-> REJECTED, reason required) each one.
//
// Everywhere an org shows up in this page it's by USERNAME (falls back to
// org name if no login username is set), never a raw numeric id — matches
// the rest of the app now.
// ═══════════════════════════════════════════════════════════════════════════════

const TABS = [
  { key: 'issue', label: 'Issue Meter', icon: 'ti-truck-delivery' },
  { key: 'store', label: 'Store',       icon: 'ti-building-warehouse' },
];

const inp: React.CSSProperties = { padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, outline: 'none', background: '#fff' };
const fmtDateTime = (v) => v ? String(v).replace('T', ' ').substring(0, 19) : '—';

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

const useToast = () => {
  const [toast, setToast] = useState('');
  const [err,   setErr]   = useState(false);
  const show = (m, isErr = false) => { setToast(m); setErr(isErr); setTimeout(() => setToast(''), 3500); };
  return [toast, err, show] as const;
};

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Issue Meter (IN_STORE meters, bulk-assign to a contractor)
// ═══════════════════════════════════════════════════════════════════════════

function IssueMeterTab() {
  const role = useWfmRole();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  // "which store's meters" — admin-only filter (see item 6); a STORE-role
  // caller is already self-scoped server-side to their own store regardless
  // of this filter, so there's nothing useful for them to pick here.
  const [storeOptions, setStoreOptions] = useState<any[]>([]);
  const [storeFilter, setStoreFilter] = useState('');

  const [contractorOptions, setContractorOptions] = useState<any[]>([]);
  const [selectedRows, setSelectedRows] = useState<any[]>([]);

  const [assignModal, setAssignModal] = useState(false);
  const [contractorUsername, setContractorUsername] = useState('');
  const [remarks, setRemarks] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assignResult, setAssignResult] = useState<any>(null);

  const [toast, toastErr, showToast] = useToast();

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await productionMeterApi.query({
        meterStatus: 'IN_STORE', search,
        storeId: role.isAdmin && storeFilter ? Number(storeFilter) : null,
        size: 500, sortBy: 'meterId', direction: 'desc',
      });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load in-store meters.'); setRows([]); }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, storeFilter, role.isAdmin]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    orgApi.query({ orgType: 'CONTRACTOR', size: 500 }).then(res => setContractorOptions(res?.data || [])).catch(() => {});
    if (role.isAdmin) {
      orgApi.query({ orgType: 'STORE', size: 500 }).then(res => setStoreOptions(res?.data || [])).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role.isAdmin]);

  const openAssign = () => {
    if (selectedRows.length === 0) { showToast('Select at least one meter first', true); return; }
    setContractorUsername(''); setRemarks(''); setAssignResult(null);
    setAssignModal(true);
  };

  const submitAssign = async () => {
    if (!contractorUsername) { showToast('Select a contractor', true); return; }
    setAssigning(true);
    try {
      const res = await productionMeterApi.assignContractorBulk(
        selectedRows.map(r => r.id), contractorUsername, remarks || ''
      );
      const result = res?.data;
      setAssignResult(result);
      if (result?.failureCount) {
        showToast(`${result.successCount} assigned, ${result.failureCount} failed`, true);
      } else {
        showToast(`${result?.successCount ?? selectedRows.length} meter(s) assigned to contractor`);
        setAssignModal(false);
      }
      setSelectedRows([]);
      load();
    } catch (ex) {
      showToast(ex?.message || 'Assignment failed', true);
    }
    setAssigning(false);
  };

  const columns = [
    { key: 'meterNo', label: 'Meter No.' },
    { key: 'meterType', label: 'Type', render: v => v ? <span className="pill pill-blue" style={{ fontSize: 9 }}>{v}</span> : '—' },
    { key: 'mfgUsername', label: 'Manufacturer', render: (v, row) => v || row.mfgId || '—' },
    { key: 'storeUsername', label: 'Store', render: (v, row) => v || row.storeId || '—' },
    { key: 'msisdn', label: 'MSISDN' },
    { key: 'iccid', label: 'ICCID' },
    { key: 'storeReceivedAt', label: 'Received Into Store', render: fmtDateTime },
  ];

  return (
    <>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <input style={{ ...inp, width: 220 }} placeholder="Search meter no. / MSISDN / ICCID…" value={search} onChange={e => setSearch(e.target.value)} />
        {role.isAdmin && (
          <select style={{ ...inp, width: 200 }} value={storeFilter} onChange={e => setStoreFilter(e.target.value)}>
            <option value="">All Stores</option>
            {storeOptions.map(o => <option key={o.id} value={o.id}>{o.orgName}{o.username ? ` (${o.username})` : ''}</option>)}
          </select>
        )}
        <button className="btn-sm" onClick={load} disabled={loading} title="Refresh">
          <i className="ti ti-refresh" style={{ animation: loading ? 'spin .8s linear infinite' : 'none' }} />
        </button>
        <button className="btn-sm btn-primary" onClick={openAssign} disabled={selectedRows.length === 0}
          style={{ fontWeight: 600, marginLeft: 'auto' }}>
          <i className="ti ti-user-check" style={{ marginRight: 4 }} />
          Assign to Contractor {selectedRows.length > 0 ? `(${selectedRows.length})` : ''}
        </button>
        {error && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}><i className="ti ti-alert-triangle" style={{ marginRight: 4 }} />{error}</span>}
      </div>

      <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 8 }}>
        <i className="ti ti-info-circle" style={{ marginRight: 4 }} />
        Only meters currently IN_STORE are shown here — accept a PENDING meter first from the Store tab.
      </div>

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['meterNo', 'msisdn', 'iccid']}
          accentColor="#1a6bff"
          onSelectionChange={setSelectedRows}
        />
      </div>

      {assignModal && (
        <WfmModal title={`Assign ${selectedRows.length} Meter(s) to Contractor`} onClose={() => setAssignModal(false)}
          onSave={submitAssign} saving={assigning} width={460}>
          <Field label="Contractor" required>
            <SelectInput value={contractorUsername} onChange={setContractorUsername}
              options={contractorOptions.filter(o => o.username).map(o => ({ value: o.username, label: `${o.orgName} (${o.username})` }))}
              placeholder="Select a contractor…" />
          </Field>
          <Field label="Remarks">
            <TextInput value={remarks} onChange={setRemarks} />
          </Field>
          {assignResult && (
            <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 6, background: assignResult.failureCount ? '#fef2f2' : '#f0fdf4', border: `1px solid ${assignResult.failureCount ? '#fecaca' : '#bbf7d0'}`, fontSize: 11 }}>
              <b>{assignResult.successCount}</b> of <b>{assignResult.totalRows}</b> meters assigned.
              {assignResult.failureCount > 0 && (
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, maxHeight: 100, overflowY: 'auto' }}>
                  {assignResult.errors?.map((e, i) => <li key={i}>Meter #{e.row}: {e.message}</li>)}
                </ul>
              )}
            </div>
          )}
        </WfmModal>
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB — Store (PENDING meters, Accept / Reject)
// ═══════════════════════════════════════════════════════════════════════════

function StoreTab() {
  const role = useWfmRole();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [storeOptions, setStoreOptions] = useState<any[]>([]);

  const [acceptRow, setAcceptRow] = useState<any>(null);
  const [acceptStoreUsername, setAcceptStoreUsername] = useState('');
  const [acceptRemarks, setAcceptRemarks] = useState('');
  const [rejectRow, setRejectRow] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  const [toast, toastErr, showToast] = useToast();

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await productionMeterApi.query({ meterStatus: 'PENDING', search, size: 500, sortBy: 'meterId', direction: 'desc' });
      setRows(res?.data || []);
    } catch (ex) { setError(ex?.message || 'Failed to load pending meters.'); setRows([]); }
    setLoading(false);
  }, [search]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    // Only an admin needs to pick which store — a STORE-role caller is
    // self-scoped server-side to their own org regardless of what's sent,
    // so there's nothing for them to choose here.
    if (role.isAdmin) {
      orgApi.query({ orgType: 'STORE', size: 500 }).then(res => setStoreOptions(res?.data || [])).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role.isAdmin]);

  const openAccept = (row) => { setAcceptRow(row); setAcceptStoreUsername(''); setAcceptRemarks(''); };

  const submitAccept = async () => {
    // Accepting sets production_meter.store_id — an admin caller isn't
    // self-scoped to any one store, so without picking one here the backend
    // has nothing to resolve and the accept fails (this was the actual bug
    // behind "dropdown data not showing" — there was no way for an admin to
    // supply the required store at all).
    if (role.isAdmin && !acceptStoreUsername) { showToast('Select which store is accepting this meter', true); return; }
    setBusy(true);
    try {
      await productionMeterApi.storeAccept(acceptRow.id, {
        storeUsername: role.isAdmin ? acceptStoreUsername : null,
        remarks: acceptRemarks || '',
      });
      showToast(`Meter ${acceptRow.meterNo} accepted into store`);
      setAcceptRow(null);
      load();
    } catch (ex) { showToast(ex?.message || 'Accept failed', true); }
    setBusy(false);
  };

  const submitReject = async () => {
    if (!rejectReason.trim()) { showToast('Rejection reason is required', true); return; }
    setBusy(true);
    try {
      await productionMeterApi.reject(rejectRow.id, rejectReason.trim());
      showToast(`Meter ${rejectRow.meterNo} rejected`);
      setRejectRow(null);
      load();
    } catch (ex) { showToast(ex?.message || 'Reject failed', true); }
    setBusy(false);
  };

  const columns = [
    { key: 'meterNo', label: 'Meter No.' },
    { key: 'meterType', label: 'Type', render: v => v ? <span className="pill pill-blue" style={{ fontSize: 9 }}>{v}</span> : '—' },
    { key: 'mfgUsername', label: 'Manufacturer', render: (v, row) => v || row.mfgId || '—' },
    { key: 'msisdn', label: 'MSISDN' },
    { key: 'iccid', label: 'ICCID' },
    { key: 'createdAt', label: 'Added On', render: fmtDateTime },
  ];

  return (
    <>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <input style={{ ...inp, width: 220 }} placeholder="Search meter no. / MSISDN / ICCID…" value={search} onChange={e => setSearch(e.target.value)} />
        <button className="btn-sm" onClick={load} disabled={loading} title="Refresh">
          <i className="ti ti-refresh" style={{ animation: loading ? 'spin .8s linear infinite' : 'none' }} />
        </button>
        {error && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}><i className="ti ti-alert-triangle" style={{ marginRight: 4 }} />{error}</span>}
      </div>

      <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 8 }}>
        <i className="ti ti-info-circle" style={{ marginRight: 4 }} />
        Meters added by a manufacturer, waiting for your store to accept or reject them.
      </div>

      <div className="card">
        <WfmDataTable
          columns={columns}
          data={rows}
          searchFields={['meterNo', 'msisdn', 'iccid']}
          accentColor="#0d9488"
          extraActions={row => (
            <>
              <button className="btn-sm" onClick={() => openAccept(row)}
                style={{ padding: '3px 8px', fontSize: 11, color: '#16a34a', borderColor: '#bbf7d0' }} title="Accept">
                <i className="ti ti-check" style={{ marginRight: 3 }} />Accept
              </button>
              <button className="btn-sm" onClick={() => { setRejectRow(row); setRejectReason(''); }}
                style={{ padding: '3px 8px', fontSize: 11, color: '#dc2626', borderColor: '#fecaca' }} title="Reject">
                <i className="ti ti-x" style={{ marginRight: 3 }} />Reject
              </button>
            </>
          )}
        />
      </div>

      {acceptRow && (
        <WfmModal title={`Accept Meter ${acceptRow.meterNo}`} onClose={() => setAcceptRow(null)} onSave={submitAccept} saving={busy} width={400}>
          {role.isAdmin && (
            <Field label="Accepting Store" required>
              <SelectInput value={acceptStoreUsername} onChange={setAcceptStoreUsername}
                options={storeOptions.filter(o => o.username).map(o => ({ value: o.username, label: `${o.orgName} (${o.username})` }))}
                placeholder="Select which store is accepting this meter…" />
            </Field>
          )}
          <Field label="Remarks">
            <TextInput value={acceptRemarks} onChange={setAcceptRemarks} />
          </Field>
        </WfmModal>
      )}

      {rejectRow && (
        <WfmModal title={`Reject Meter ${rejectRow.meterNo}`} onClose={() => setRejectRow(null)} onSave={submitReject} saving={busy} width={400}>
          <Field label="Rejection Reason" required>
            <TextInput value={rejectReason} onChange={setRejectReason} placeholder="Why is this meter being rejected?" />
          </Field>
        </WfmModal>
      )}

      <Toast msg={toast} error={toastErr} />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main page — tab switcher
// ═══════════════════════════════════════════════════════════════════════════

export default function InventoryPage() {
  const role = useWfmRole();
  const { section } = useParams();
  const navigate = useNavigate();
  const visibleTabs = TABS.filter(t => t.key !== 'issue' || role.canIssueMeter);
  const initialTab = visibleTabs.some(t => t.key === section) ? section : (role.canIssueMeter ? 'issue' : 'store');
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    // Redirects a non-admin who lands directly on /wfm/inventory/issue (typed
    // URL, stale bookmark, etc.) to Store instead — "only admin can issue
    // meter to contractor, not other" is enforced here, not just by hiding
    // the tab button.
    if (section === 'issue' && !role.canIssueMeter) { navigate('/wfm/inventory/store', { replace: true }); return; }
    if (section && visibleTabs.some(t => t.key === section) && section !== activeTab) setActiveTab(section);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, role.canIssueMeter]);

  const changeTab = (key) => { setActiveTab(key); navigate(`/wfm/inventory/${key}`); };

  return (
    <>
      <div className="page-header">
        <h2>Inventory</h2>
        <p>Issue in-store meters to contractors, and accept or reject incoming meters at the store</p>
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        {visibleTabs.map(t => (
          <button key={t.key} onClick={() => changeTab(t.key)}
            style={{ padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              border: `1.5px solid ${activeTab === t.key ? '#0d9488' : 'var(--border)'}`,
              background: activeTab === t.key ? '#0d9488' : '#fff',
              color: activeTab === t.key ? '#fff' : 'var(--text2)', transition: 'all .15s' }}>
            <i className={`ti ${t.icon}`} style={{ fontSize: 13 }} />{t.label}
          </button>
        ))}
      </div>

      {activeTab === 'issue' && role.canIssueMeter && <IssueMeterTab />}
      {activeTab === 'store' && <StoreTab />}

      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </>
  );
}
