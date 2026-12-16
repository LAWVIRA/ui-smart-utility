import React, { useState, useEffect, useCallback, useRef } from 'react';
import mediaApi from '../api/mediaApi';
import MediaThumb from './MediaThumb';

// ═══════════════════════════════════════════════════════════════════════════
// MediaManager — full attachment manager for one entity. Lists existing
// attachments (thumbnails, click to view/download), lets the user upload a
// new one (pick a document type + file) and delete existing ones.
//
// Use this for entities with a generic, open-ended set of attachments —
// Production Meter, Utility Consumer/Feeder-Consumer/DT-Consumer Data. For
// DT Survey / DTC Survey, the backend expects specific named photo fields on
// create/update instead (see surveyApi.js's dtCreate/dtUpdate/dtcCreate/
// dtcUpdate) — use the dedicated photo pickers in those forms, not this
// generic manager, though this component can still be dropped in alongside
// them if you want to allow extra ad-hoc attachments on a survey too.
//
// Props:
//   entityType, entityId  — required, e.g. "PRODUCTION_METER", 42
//   title                 — modal header, e.g. "Meter MT-000123 — Attachments"
//   documentTypeOptions    — optional string[] to constrain the picker to a
//                            fixed set (e.g. ['METER_PHOTO','SEAL_PHOTO']);
//                            omit for a free-text input
//   onClose
// ═══════════════════════════════════════════════════════════════════════════

function Toast({ msg, error }: { msg?: any; error?: any }) {
  if (!msg) return null;
  return (
    <div style={{
      position: 'fixed', bottom: 20, right: 20, zIndex: 2200,
      background: error ? '#dc2626' : '#1e293b', color: '#fff',
      padding: '10px 18px', borderRadius: 8, fontSize: 12, fontWeight: 600,
      maxWidth: 380, boxShadow: '0 6px 18px rgba(0,0,0,.18)',
    }}>
      <i className={`ti ${error ? 'ti-alert-triangle' : 'ti-check'}`} style={{ marginRight: 6 }} />{msg}
    </div>
  );
}

export default function MediaManager({ entityType, entityId, title, documentTypeOptions, onClose }: { entityType?: any; entityId?: any; title?: any; documentTypeOptions?: any; onClose?: any }) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [toastErr, setToastErr] = useState(false);

  const [docType, setDocType] = useState(documentTypeOptions?.[0] || '');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<any>(undefined);

  const [confirmDelete, setConfirmDelete] = useState<any>(null);

  const showToast = (m, isErr = false) => { setToast(m); setToastErr(isErr); setTimeout(() => setToast(''), 3000); };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await mediaApi.list(entityType, entityId);
      setItems(res?.data || []);
    } catch (ex) {
      setError(ex?.message || 'Failed to load attachments');
      setItems([]);
    }
    setLoading(false);
  }, [entityType, entityId]);

  useEffect(() => { load(); }, [load]);

  const handleUploadClick = () => fileRef.current?.click();

  const handleFileChosen = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!docType || !docType.trim()) { showToast('Document type is required', true); return; }
    setUploading(true);
    try {
      await mediaApi.upload(entityType, entityId, docType.trim(), description.trim() || undefined, file);
      showToast('File uploaded');
      setDescription('');
      load();
    } catch (ex) {
      showToast(ex?.message || 'Upload failed', true);
    }
    setUploading(false);
  };

  const handleDelete = async (media) => {
    try {
      await mediaApi.remove(media.id);
      showToast('Attachment deleted');
      setConfirmDelete(null);
      load();
    } catch (ex) {
      showToast(ex?.message || 'Delete failed', true);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 2000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
    }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="card" style={{ width: 560, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>{title || 'Attachments'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'var(--text3)', fontSize: 18 }}>
            <i className="ti ti-x" />
          </button>
        </div>

        {/* Upload row */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center', padding: '10px 12px', background: '#f8fafc', borderRadius: 8 }}>
          <input ref={fileRef} type="file" style={{ display: 'none' }} onChange={handleFileChosen}
            accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" />
          {documentTypeOptions?.length ? (
            <select value={docType} onChange={e => setDocType(e.target.value)}
              style={{ padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, minWidth: 160 }}>
              {documentTypeOptions.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            <input placeholder="Document type (e.g. METER_PHOTO)" value={docType} onChange={e => setDocType(e.target.value)}
              style={{ padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, minWidth: 170 }} />
          )}
          <input placeholder="Description (optional)" value={description} onChange={e => setDescription(e.target.value)}
            style={{ padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, flex: 1, minWidth: 140 }} />
          <button className="btn-sm btn-primary" onClick={handleUploadClick} disabled={uploading}
            style={{ fontWeight: 600 }}>
            {uploading
              ? <><i className="ti ti-loader-2" style={{ marginRight: 4, animation: 'spin .8s linear infinite' }} />Uploading…</>
              : <><i className="ti ti-upload" style={{ marginRight: 4 }} />Upload</>}
          </button>
        </div>

        {error && <div style={{ fontSize: 12, color: '#dc2626', marginBottom: 10 }}><i className="ti ti-alert-triangle" style={{ marginRight: 4 }} />{error}</div>}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text3)' }}>
            <i className="ti ti-loader-2" style={{ fontSize: 20, animation: 'spin .8s linear infinite' }} />
          </div>
        ) : items.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text3)', fontSize: 12 }}>No attachments yet</div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {items.map(m => (
              <MediaThumb key={m.id} media={m} size={64} onDelete={(media) => setConfirmDelete(media)} />
            ))}
          </div>
        )}

        {confirmDelete && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 2300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="card" style={{ width: 340, padding: '1.25rem' }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Delete attachment?</div>
              <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 16 }}>
                {confirmDelete.originalFileName || confirmDelete.fileName} — this cannot be undone.
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn-sm" onClick={() => setConfirmDelete(null)}>Cancel</button>
                <button className="btn-sm" onClick={() => handleDelete(confirmDelete)}
                  style={{ background: '#dc2626', color: '#fff', border: 'none', fontWeight: 600 }}>Delete</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <Toast msg={toast} error={toastErr} />
      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </div>
  );
}
