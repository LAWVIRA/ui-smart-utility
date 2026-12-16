import React from 'react';

const inp: React.CSSProperties = {
  padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 6,
  fontSize: 12, outline: 'none', width: '100%', background: '#fff',
  fontFamily: 'Inter,sans-serif', boxSizing: 'border-box',
};

export default function WfmModal({ title, onClose, onSave, saving, children, width = 480 }: { title?: any; onClose?: any; onSave?: any; saving?: any; children?: any; width?: any }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)',
      zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1rem',
    }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="card" style={{ width, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>{title}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'var(--text3)', fontSize: 18 }}>
            <i className="ti ti-x" />
          </button>
        </div>

        {/* Body */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {children}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
          <button className="btn-sm" onClick={onClose}>Cancel</button>
          <button className="btn-sm btn-primary" onClick={onSave} disabled={saving}
            style={{ fontWeight: 600, minWidth: 80 }}>
            {saving ? <><i className="ti ti-loader-2" style={{ marginRight: 4, animation: 'spin .8s linear infinite' }} />Saving…</> : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Field helpers ──────────────────────────────────────────────────────────────
export function Field({ label, required, children }: { label?: any; required?: any; children?: any }) {
  return (
    <div>
      <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>
        {label}{required && <span style={{ color: '#dc2626', marginLeft: 3 }}>*</span>}
      </label>
      {children}
    </div>
  );
}

export function TextInput({ value, onChange, placeholder, required, type = 'text', autoComplete, name }: { value?: any; onChange?: any; placeholder?: any; required?: any; type?: any; autoComplete?: any; name?: any }) {
  return (
    <input style={inp} type={type} value={value} placeholder={placeholder}
      onChange={e => onChange(e.target.value)} required={required} autoComplete={autoComplete} name={name} />
  );
}

export function SelectInput({ value, onChange, options, placeholder = 'Select…' }: { value?: any; onChange?: any; options?: any; placeholder?: any }) {
  return (
    <select style={inp} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {options.map(o => (
        <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>
      ))}
    </select>
  );
}

export function Row2({ children }: { children?: any }) {
  return <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>{children}</div>;
}
