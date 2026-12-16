import React, { useEffect, useState } from 'react';
import mediaApi from '../api/mediaApi';
import MediaViewerModal from './MediaViewerModal';

// ═══════════════════════════════════════════════════════════════════════════
// MediaThumb — a single clickable attachment chip/thumbnail. Images fetch a
// real preview (authenticated blob); PDFs/other files show a type icon.
// Click opens MediaViewerModal for the full inline view + download.
//
// Props: media (MediaResponse), size (px, default 56), onDelete (optional -> shows a small delete button)
// ═══════════════════════════════════════════════════════════════════════════

const FILE_ICONS = {
  'application/pdf': 'ti-file-type-pdf',
  'application/msword': 'ti-file-type-doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'ti-file-type-doc',
  'application/vnd.ms-excel': 'ti-file-type-xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'ti-file-type-xls',
};

function iconFor(mimeType) {
  return FILE_ICONS[mimeType] || 'ti-file';
}

export default function MediaThumb({ media, size = 56, onDelete, label }: { media?: any; size?: any; onDelete?: any; label?: any }) {
  const [previewUrl, setPreviewUrl] = useState<any>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const isImage = (media.mimeType || '').startsWith('image/');

  useEffect(() => {
    if (!isImage) return;
    let revoke = null;
    let cancelled = false;
    mediaApi.fetchBlobUrl(media.id)
      .then(url => { if (cancelled) { URL.revokeObjectURL(url); return; } revoke = url; setPreviewUrl(url); })
      .catch(() => {});
    return () => { cancelled = true; if (revoke) URL.revokeObjectURL(revoke); };
  }, [media.id, isImage]);

  return (
    <>
      <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 4, width: size + 8 }}>
        <div
          onClick={() => setViewerOpen(true)}
          title={media.originalFileName || media.fileName}
          style={{
            width: size, height: size, borderRadius: 8, border: '1px solid var(--border)',
            background: '#f8fafc', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            overflow: 'hidden', position: 'relative',
          }}
        >
          {isImage && previewUrl ? (
            <img src={previewUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <i className={`ti ${iconFor(media.mimeType)}`} style={{ fontSize: size * 0.4, color: 'var(--text3)' }} />
          )}
          {onDelete && (
            <button
              onClick={e => { e.stopPropagation(); onDelete(media); }}
              title="Delete"
              style={{
                position: 'absolute', top: 2, right: 2, width: 16, height: 16, borderRadius: '50%',
                background: '#dc2626', color: '#fff', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, padding: 0,
              }}
            >
              <i className="ti ti-x" />
            </button>
          )}
        </div>
        <div style={{ fontSize: 9, color: 'var(--text3)', textAlign: 'center', maxWidth: size + 8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {label || media.documentType}
        </div>
      </div>
      {viewerOpen && <MediaViewerModal media={media} onClose={() => setViewerOpen(false)} />}
    </>
  );
}
