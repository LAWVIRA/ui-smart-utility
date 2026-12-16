import React, { useEffect, useState } from 'react';
import mediaApi from '../api/mediaApi';

// ═══════════════════════════════════════════════════════════════════════════
// MediaViewerModal — inline viewer for a single attachment (image, PDF, or
// any other document). Fetches the file as an authenticated blob (see
// mediaApi.fetchBlobUrl) and renders:
//   image/*           -> <img>, zoomable via browser's native pinch/scroll
//   application/pdf    -> <iframe> (renders using the browser's built-in PDF viewer)
//   everything else     -> a file icon + Download button (blob download, no re-fetch)
//
// Props: media (MediaResponse: {id, originalFileName, mimeType, fileSize, documentType, description}), onClose
// ═══════════════════════════════════════════════════════════════════════════

function fmtSize(bytes) {
  if (bytes == null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MediaViewerModal({ media, onClose }: { media?: any; onClose?: any }) {
  const [blobUrl, setBlobUrl] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let revoke = null;
    let cancelled = false;
    setLoading(true);
    setError('');
    mediaApi.fetchBlobUrl(media.id)
      .then(url => {
        if (cancelled) { URL.revokeObjectURL(url); return; }
        revoke = url;
        setBlobUrl(url);
      })
      .catch(ex => !cancelled && setError(ex?.message || 'Failed to load file'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [media.id]);

  const isImage = (media.mimeType || '').startsWith('image/');
  const isPdf = media.mimeType === 'application/pdf';

  const handleDownload = () => {
    if (!blobUrl) return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = media.originalFileName || media.fileName || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)', zIndex: 2100,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem',
    }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="card" style={{ width: isImage || isPdf ? 'min(900px, 100%)' : 420, maxHeight: '92vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {media.originalFileName || media.fileName}
            </div>
            <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 2 }}>
              {media.documentType}{media.fileSize != null ? ` · ${fmtSize(media.fileSize)}` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0, marginLeft: 12 }}>
            <button className="btn-sm" onClick={handleDownload} disabled={!blobUrl} title="Download">
              <i className="ti ti-download" />
            </button>
            <button className="btn-sm" onClick={onClose} title="Close">
              <i className="ti ti-x" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflow: 'auto', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 200 }}>
          {loading && (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text3)' }}>
              <i className="ti ti-loader-2" style={{ fontSize: 24, animation: 'spin .8s linear infinite' }} />
              <div style={{ marginTop: 8, fontSize: 12 }}>Loading…</div>
            </div>
          )}
          {!loading && error && (
            <div style={{ padding: '3rem', textAlign: 'center', color: '#dc2626' }}>
              <i className="ti ti-alert-triangle" style={{ fontSize: 24 }} />
              <div style={{ marginTop: 8, fontSize: 12 }}>{error}</div>
            </div>
          )}
          {!loading && !error && blobUrl && isImage && (
            <img src={blobUrl} alt={media.originalFileName || 'attachment'} style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain' }} />
          )}
          {!loading && !error && blobUrl && isPdf && (
            <iframe src={blobUrl} title={media.originalFileName || 'document'} style={{ width: '100%', height: '75vh', border: 'none' }} />
          )}
          {!loading && !error && blobUrl && !isImage && !isPdf && (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text3)' }}>
              <i className="ti ti-file" style={{ fontSize: 40 }} />
              <div style={{ marginTop: 10, fontSize: 12 }}>No inline preview for this file type.</div>
              <button className="btn-sm btn-primary" style={{ marginTop: 10 }} onClick={handleDownload}>
                <i className="ti ti-download" style={{ marginRight: 4 }} />Download to view
              </button>
            </div>
          )}
        </div>

        {media.description && (
          <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', fontSize: 11, color: 'var(--text2)' }}>
            {media.description}
          </div>
        )}
      </div>
      <style>{`@keyframes spin { to { transform:rotate(360deg); } }`}</style>
    </div>
  );
}
