import React, { useState, useEffect, useCallback } from 'react';
import WfmDataTable from '../../components/WfmDataTable';
import WfmModal, { Field, TextInput, SelectInput, Row2 } from '../../components/WfmModal';
import orgApi from '../../api/orgApi';
import AuditLogPanel from '../../components/AuditLogPanel';
import { authApi } from '../../../../shared/utils/api';

// ═══════════════════════════════════════════════════════════════════════════════
// USER MANAGEMENT
//
// 'contractors', 'stores', and 'manufacturers' are now backed LIVE by
// wfm-service's WfmOrgController (POST /api/wfm/org/**, orgType = CONTRACTOR /
// STORE / MANUFACTURER respectively) — these are exactly the orgs later
// referenced by Production Meter (mfgId/storeId/contractorId) and Utility
// Consumer contractor-assignment. Create/update/delete is ADMIN/SUPER_ADMIN-
// only on the backend; a non-admin caller gets a 403.
//
// When creating a NEW org from this page, the form additionally offers to
// provision that org's login through the platform's own auth-service
// (authApi.createUser — the same call the Admin app's User Management page
// uses), so the manufacturer/contractor/store can actually sign in as
// `username`. This looks up a role whose roleCode matches the org type
// (MANUFACTURER / CONTRACTOR / STORE) via authApi.getRoles(); if no such
// role exists yet in this tenant, the org is still created, but the login
// step is skipped with a warning toast (create the role first, then edit the
// org to retry — see handleCreateLogin below).
//
// 'sub-contractors' remains local mock data — wfm-service does not (yet)
// expose a sub-contractor API, so per instructions nothing there was touched.
// ═══════════════════════════════════════════════════════════════════════════════

const mkSubContractors = () => Array.from({ length: 35 }, (_, i) => ({
  id: i + 1,
  code: `SC-${String(i + 1).padStart(3, '0')}`,
  name: ['SC Tech Solutions', 'Field Works', 'Rapid Install', 'Smart Electric', 'Quick Deploy'][i % 5] + ` #${i + 1}`,
  contractor: ['CTR-001', 'CTR-002', 'CTR-003', 'CTR-004', 'CTR-005'][i % 5],
  contact: `Contact ${i + 1}`,
  mobile: `97${String(10000000 + i).substring(1)}`,
  active: true,
}));

// ── Org (contractor/store/manufacturer) table columns — shared shape ───────
const orgColumns = [
  { key: 'orgCode', label: 'Code' },
  { key: 'orgName', label: 'Name' },
  { key: 'username', label: 'Login Username', render: v => v || '—' },
  { key: 'contactPersonName', label: 'Contact Person', render: v => v || '—' },
  { key: 'mobileNo', label: 'Mobile', render: v => v || '—' },
  { key: 'email', label: 'Email', render: v => v || '—' },
  { key: 'gstNo', label: 'GST No.', render: v => v || '—' },
  { key: 'isActive', label: 'Status', render: v => <span className={`pill ${v ? 'pill-green' : 'pill-red'}`} style={{ fontSize: 9 }}>{v ? 'Active' : 'Inactive'}</span> },
];
const orgSearchFields = ['orgCode', 'orgName', 'username', 'mobileNo', 'email'];

// ── Sub-section config ────────────────────────────────────────────────────────
const SECTIONS = [
  {
    key: 'contractors', label: 'Contractor List', icon: 'ti-briefcase', color: '#1a6bff',
    apiBacked: true, orgType: 'CONTRACTOR',
    columns: orgColumns, searchFields: orgSearchFields, FormBody: OrgForm,
  },
  {
    key: 'sub-contractors', label: 'Sub-Contractor List', icon: 'ti-user-check', color: '#7c3aed',
    getData: mkSubContractors,
    columns: [
      { key: 'code',        label: 'Code' },
      { key: 'name',        label: 'Name' },
      { key: 'contractor',  label: 'Contractor' },
      { key: 'contact',     label: 'Contact' },
      { key: 'mobile',      label: 'Mobile' },
    ],
    searchFields: ['code', 'name', 'contractor'],
    FormBody: SubContractorForm,
  },
  {
    key: 'stores', label: 'Store List', icon: 'ti-building-warehouse', color: '#0d9488',
    apiBacked: true, orgType: 'STORE',
    columns: orgColumns, searchFields: orgSearchFields, FormBody: OrgForm,
  },
  {
    key: 'manufacturers', label: 'Production (Manufacturers)', icon: 'ti-building-factory-2', color: '#dc2626',
    apiBacked: true, orgType: 'MANUFACTURER',
    columns: orgColumns, searchFields: orgSearchFields, FormBody: OrgForm,
  },
  {
    key: 'audit-logs', label: 'Audit Logs', icon: 'ti-history', color: '#64748b',
    isAuditLog: true,
  },
];

// ── Form bodies ────────────────────────────────────────────────────────────────

/** Shared form for CONTRACTOR / STORE / MANUFACTURER orgs (WfmOrgRequest fields + optional auth-service login). */
function OrgForm({ form, setForm, isEdit }: { form?: any; setForm?: any; isEdit?: any }) {
  return (
    <>
      <Row2>
        <Field label="Org Code"><TextInput value={form.orgCode || ''} onChange={v => setForm(f => ({ ...f, orgCode: v }))} placeholder="Auto-generated if left blank" /></Field>
        <Field label="Org Name" required><TextInput value={form.orgName || ''} onChange={v => setForm(f => ({ ...f, orgName: v }))} /></Field>
      </Row2>
      <Row2>
        <Field label="Mobile No."><TextInput value={form.mobileNo || ''} onChange={v => setForm(f => ({ ...f, mobileNo: v }))} /></Field>
        <Field label="Email"><TextInput type="email" value={form.email || ''} onChange={v => setForm(f => ({ ...f, email: v }))} /></Field>
      </Row2>
      <Row2>
        <Field label="GST Number"><TextInput value={form.gstNo || ''} onChange={v => setForm(f => ({ ...f, gstNo: v }))} /></Field>
        <Field label="PAN Number"><TextInput value={form.panNo || ''} onChange={v => setForm(f => ({ ...f, panNo: v }))} /></Field>
      </Row2>
      <Row2>
        <Field label="Contact Person Name"><TextInput value={form.contactPersonName || ''} onChange={v => setForm(f => ({ ...f, contactPersonName: v }))} /></Field>
        <Field label="Contact Person Mobile"><TextInput value={form.contactPersonMobile || ''} onChange={v => setForm(f => ({ ...f, contactPersonMobile: v }))} /></Field>
      </Row2>
      <Field label="Address"><TextInput value={form.address || ''} onChange={v => setForm(f => ({ ...f, address: v }))} placeholder="Full address" /></Field>
      <Row2>
        <Field label="City"><TextInput value={form.city || ''} onChange={v => setForm(f => ({ ...f, city: v }))} /></Field>
        <Field label="District"><TextInput value={form.district || ''} onChange={v => setForm(f => ({ ...f, district: v }))} /></Field>
      </Row2>
      <Row2>
        <Field label="State"><TextInput value={form.state || ''} onChange={v => setForm(f => ({ ...f, state: v }))} /></Field>
        <Field label="Pincode"><TextInput value={form.pincode || ''} onChange={v => setForm(f => ({ ...f, pincode: v }))} /></Field>
      </Row2>

      <div style={{ borderTop: '1px dashed var(--border)', margin: '4px 0' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" id="createLogin" checked={!!form.createLogin}
          onChange={e => setForm(f => ({ ...f, createLogin: e.target.checked }))}
          disabled={isEdit} style={{ cursor: isEdit ? 'not-allowed' : 'pointer' }} />
        <label htmlFor="createLogin" style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)' }}>
          {isEdit ? 'Login is provisioned once, at creation time' : 'Also create a login for this org via Auth Service'}
        </label>
      </div>
      {!isEdit && form.createLogin && (
        <>
          <Row2>
            <Field label="Login Username" required><TextInput value={form.username || ''} onChange={v => setForm(f => ({ ...f, username: v }))} /></Field>
            <Field label="Temporary Password" required><TextInput type="password" value={form.password || ''} onChange={v => setForm(f => ({ ...f, password: v }))} /></Field>
          </Row2>
          <div style={{ fontSize: 10, color: 'var(--text3)' }}>
            The user will be required to change this password on first login.
          </div>
        </>
      )}
    </>
  );
}

function SubContractorForm({ form, setForm }: { form?: any; setForm?: any }) {
  return (
    <>
      <Row2>
        <Field label="Code" required><TextInput value={form.code || ''} onChange={v => setForm(f => ({ ...f, code: v }))} /></Field>
        <Field label="Contractor" required>
          <SelectInput value={form.contractor || ''} onChange={v => setForm(f => ({ ...f, contractor: v }))}
            options={['CTR-001', 'CTR-002', 'CTR-003', 'CTR-004', 'CTR-005']} placeholder="Select Contractor" />
        </Field>
      </Row2>
      <Field label="Name" required><TextInput value={form.name || ''} onChange={v => setForm(f => ({ ...f, name: v }))} /></Field>
      <Row2>
        <Field label="Contact"><TextInput value={form.contact || ''} onChange={v => setForm(f => ({ ...f, contact: v }))} /></Field>
        <Field label="Mobile"><TextInput value={form.mobile || ''} onChange={v => setForm(f => ({ ...f, mobile: v }))} /></Field>
      </Row2>
    </>
  );
}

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

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function UserManagement({ defaultSection = 'contractors' }: { defaultSection?: any }) {
  const [activeSection, setActiveSection] = useState(defaultSection);
  const [modalOpen,     setModalOpen]     = useState(false);
  const [editRow,       setEditRow]       = useState<any>(null);
  const [form,          setForm]          = useState<any>({});
  const [saving,        setSaving]        = useState(false);
  const [loading,       setLoading]       = useState(false);
  const [toast,         setToast]         = useState('');
  const [toastErr,      setToastErr]      = useState(false);

  // Mock-backed sections keep their local state; API-backed and audit-log
  // sections are handled separately (audit-log has no getData/table at all).
  const [mockData, setMockData] = useState<any>(() =>
    SECTIONS.filter(s => !s.apiBacked && !s.isAuditLog).reduce((acc, s) => { acc[s.key] = s.getData(); return acc; }, {})
  );
  const [orgRows, setOrgRows] = useState<any[]>([]);

  const sec = SECTIONS.find(s => s.key === activeSection);
  const data = sec.apiBacked ? orgRows : (mockData[activeSection] || []);

  const showToast = (m, isErr = false) => { setToast(m); setToastErr(isErr); setTimeout(() => setToast(''), 3500); };

  const loadOrgs = useCallback(async () => {
    if (!sec.apiBacked || sec.isAuditLog) return;
    setLoading(true);
    try {
      const res = await orgApi.query({ orgType: sec.orgType, size: 500, sortBy: 'orgId', direction: 'desc' });
      setOrgRows(res?.data || []);
    } catch (ex) {
      showToast(ex?.message || `Failed to load ${sec.label.toLowerCase()}`, true);
      setOrgRows([]);
    }
    setLoading(false);
  }, [sec]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadOrgs(); }, [loadOrgs]);

  const openAdd  = () => { setEditRow(null); setForm(sec.apiBacked ? { createLogin: true } : {}); setModalOpen(true); };
  const openEdit = (row) => { setEditRow(row); setForm({ ...row }); setModalOpen(true); };

  /**
   * Provisions a login for a newly-created org via the platform's auth
   * service (authApi.createUser), matching the same payload shape used by
   * the Admin app's own User Management page: { username, fullName, email,
   * phone, password, roleIds, mustChangePassword }.
   *
   * Looks up a role whose roleCode contains the org type (MANUFACTURER /
   * CONTRACTOR / STORE) via authApi.getRoles(). If your tenant's roles use
   * different codes, adjust the `matchesOrgType` predicate below.
   */
  const handleCreateLogin = async (org, orgType, username, password) => {
    try {
      const rolesRes = await authApi.getRoles().catch(ex => { console.error('authApi.getRoles() failed:', ex); return null; });
      // Defensive against multiple possible response shapes — different
      // auth-service versions/paginated endpoints wrap the array differently.
      const roles = Array.isArray(rolesRes?.data) ? rolesRes.data
        : Array.isArray(rolesRes?.data?.content) ? rolesRes.data.content
        : Array.isArray(rolesRes?.data?.roles) ? rolesRes.data.roles
        : Array.isArray(rolesRes?.roles) ? rolesRes.roles
        : Array.isArray(rolesRes) ? rolesRes
        : [];
      if (roles.length === 0) {
        console.error('handleCreateLogin: no roles returned from authApi.getRoles() — raw response:', rolesRes);
      }
      const matchesOrgType = (r) => {
        const candidates = [r.roleCode, r.code, r.name, r.roleName].filter(Boolean).map(s => String(s).toUpperCase());
        return candidates.some(c => c.includes(orgType));
      };
      const role = roles.find(matchesOrgType);
      if (!role) {
        console.error(`handleCreateLogin: no role matching "${orgType}" found. Available roles:`, roles);
        showToast(`Org saved, but no "${orgType}" role exists yet in Auth Service — create that role, then re-open this org to add a login.`, true);
        return;
      }
      const userPayload = {
        username,
        fullName: org.contactPersonName || org.orgName,
        email: org.email || undefined,
        phone: org.mobileNo || undefined,
        password,
        roleIds: [role.id ?? role.roleId].filter(Boolean),
        mustChangePassword: true,
      };
      await authApi.createUser(userPayload);
      showToast(`${org.orgName}: org and login both created successfully`);
    } catch (ex) {
      console.error('handleCreateLogin failed:', ex, ex?.data);
      showToast(`Org saved, but login creation failed: ${ex?.message || 'unknown error'}`, true);
    }
  };

  const handleSave = async () => {
    if (!sec.apiBacked) {
      // ── mock sections (sub-contractors) — unchanged local behaviour ──
      setSaving(true);
      setTimeout(() => {
        setMockData(d => {
          const list = [...d[activeSection]];
          if (editRow) {
            const idx = list.findIndex(r => r.id === editRow.id);
            if (idx >= 0) list[idx] = { ...editRow, ...form };
          } else {
            list.unshift({ ...form, id: Date.now() });
          }
          return { ...d, [activeSection]: list };
        });
        setSaving(false); setModalOpen(false);
      }, 500);
      return;
    }

    // ── API-backed sections (contractors / stores / manufacturers) ──
    if (!form.orgName || !form.orgName.trim()) { showToast('Org Name is required', true); return; }
    if (!editRow && form.createLogin && (!form.username || !form.password)) {
      showToast('Login username and password are required to create a login', true);
      return;
    }

    const payload: any = {
      orgType: sec.orgType,
      orgCode: form.orgCode || null,
      orgName: form.orgName.trim(),
      username: form.username || null,
      mobileNo: form.mobileNo || null,
      email: form.email || null,
      address: form.address || null,
      city: form.city || null,
      district: form.district || null,
      state: form.state || null,
      pincode: form.pincode || null,
      gstNo: form.gstNo || null,
      panNo: form.panNo || null,
      contactPersonName: form.contactPersonName || null,
      contactPersonMobile: form.contactPersonMobile || null,
      contactPersonEmail: form.contactPersonEmail || null,
    };
    if (editRow) payload.id = editRow.id;

    setSaving(true);
    try {
      const res = editRow ? await orgApi.update(payload) : await orgApi.create(payload);
      const saved = res?.data;
      setModalOpen(false);
      showToast(`${sec.label.replace(' List', '').replace('Production (', '').replace(')', '')} ${editRow ? 'updated' : 'created'} successfully`);

      if (!editRow && form.createLogin && saved) {
        await handleCreateLogin(saved, sec.orgType, form.username, form.password);
      }
      loadOrgs();
    } catch (ex) {
      showToast(ex?.message || 'Save failed', true);
    }
    setSaving(false);
  };

  const handleDelete = async (row) => {
    if (!sec.apiBacked) {
      setMockData(d => ({ ...d, [activeSection]: d[activeSection].filter(r => r.id !== row.id) }));
      return;
    }
    try {
      await orgApi.remove(row.id);
      showToast('Deleted successfully');
      loadOrgs();
    } catch (ex) {
      showToast(ex?.message || 'Delete failed', true);
    }
  };

  const handleBulkDelete = async (rows) => {
    if (!sec.apiBacked) {
      const ids = new Set(rows.map(r => r.id));
      setMockData(d => ({ ...d, [activeSection]: d[activeSection].filter(r => !ids.has(r.id)) }));
      return;
    }
    const results = await Promise.allSettled(rows.map(r => orgApi.remove(r.id)));
    const failed = results.filter(r => r.status === 'rejected').length;
    showToast(failed ? `${rows.length - failed} deleted, ${failed} failed` : `${rows.length} deleted`, !!failed);
    loadOrgs();
  };

  return (
    <>
      <div className="page-header">
        <h2>User Management</h2>
        <p>Manage contractors, sub-contractors, stores and manufacturers</p>
      </div>

      {/* Section tabs */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        {SECTIONS.map(s => (
          <button key={s.key} onClick={() => setActiveSection(s.key)}
            style={{
              padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              border: `1.5px solid ${activeSection === s.key ? s.color : 'var(--border)'}`,
              background: activeSection === s.key ? s.color : '#fff',
              color: activeSection === s.key ? '#fff' : 'var(--text2)',
              transition: 'all .15s',
            }}>
            <i className={`ti ${s.icon}`} style={{ fontSize: 13 }} />{s.label}
          </button>
        ))}
      </div>

      {sec.isAuditLog ? (
        <AuditLogPanel fixedModules={['ORG']} actionOptions={['CREATE', 'UPDATE', 'DELETE']} />
      ) : (
      <>
      {/* Table */}
      <div className="card">
        {sec.apiBacked && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <button className="btn-sm" onClick={loadOrgs} disabled={loading} title="Refresh">
              <i className="ti ti-refresh" style={{ marginRight: 4, animation: loading ? 'spin .8s linear infinite' : 'none' }} />Refresh
            </button>
          </div>
        )}
        <WfmDataTable
          title={sec.label}
          columns={sec.columns}
          data={data}
          searchFields={sec.searchFields}
          onAdd={openAdd}
          onEdit={openEdit}
          onDelete={handleDelete}
          onBulkDelete={handleBulkDelete}
          accentColor={sec.color}
        />
      </div>

      {/* Modal */}
      {modalOpen && (
        <WfmModal
          title={editRow ? `Edit ${sec.label.replace(' List', '')}` : `Add ${sec.label.replace(' List', '')}`}
          onClose={() => setModalOpen(false)}
          onSave={handleSave}
          saving={saving}
        >
          <sec.FormBody form={form} setForm={setForm} isEdit={!!editRow} />
        </WfmModal>
      )}
      </>
      )}

      <Toast msg={toast} error={toastErr} />
      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </>
  );
}
