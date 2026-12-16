// ════════════════════════════════════════════════════════════════════════════
// mediaApi.js — thin client for the WFM Media (attachments) API
//
// Backend: wfm-service, com.utility.wfm.controller.MediaController
// Base path (via API Gateway): /api/wfm/media
//
//   POST /api/wfm/media/upload   -> create   (multipart: entityType, entityId, documentType, description, file)
//   POST /api/wfm/media/get      -> read one metadata   (body: { id })
//   POST /api/wfm/media/list     -> flat list for one entity (body: { entityType, entityId })
//   POST /api/wfm/media/query    -> paginated/searchable/filterable list
//   POST /api/wfm/media/update   -> update metadata, optionally replace file (multipart, id required)
//   POST /api/wfm/media/delete   -> soft delete (body: { id })
//   POST /api/wfm/media/download -> streams the raw file bytes back (body: { id })
//
// entityType is a tag the backend recognises for scope/ownership checks:
//   PRODUCTION_METER, UTILITY_CONSUMER_DATA, UTILITY_FEEDER_CONSUMER_DATA,
//   UTILITY_DT_CONSUMER_DATA, DT_SURVEY, DTC_SURVEY, MANUFACTURER,
//   CONTRACTOR, STORE.
//
// IMPORTANT — viewing a file inline (image/PDF preview): the download
// endpoint requires the same Bearer auth as everything else, so a plain
// `<img src="/api/wfm/media/download">` won't work (browsers don't attach
// Authorization headers to <img>/<iframe> src requests). fetchBlobUrl()
// below does an authenticated fetch and hands back an object URL you can
// point <img>/<iframe> at instead. Always call
// `URL.revokeObjectURL(url)` when the viewer closes/unmounts to avoid
// leaking memory.
// ════════════════════════════════════════════════════════════════════════════
import { api, TokenStore } from '../../../shared/utils/api';

const BASE = '/api/wfm/media';

// Mirrors shared/utils/api.js's own BASE_URL fallback — duplicated here
// (rather than imported) because api.js doesn't export it, and this is the
// one place that needs a raw (non-JSON) fetch for binary content.
const RAW_BASE_URL = import.meta.env.REACT_APP_API_URL || 'http://10.48.136.130:6402';
// const RAW_BASE_URL = import.meta.env.REACT_APP_API_URL || 'http://localhost:8080';

/** Upload a new attachment. documentType examples: METER_PHOTO, KYC_DOCUMENT, GST_CERTIFICATE, etc — your own convention. */
function upload(entityType, entityId, documentType, description, file) {
  const fd = new FormData();
  fd.append('entityType', entityType);
  fd.append('entityId', entityId);
  fd.append('documentType', documentType);
  if (description) fd.append('description', description);
  fd.append('file', file);
  return api.upload(`${BASE}/upload`, fd);
}

/** Fetch one attachment's metadata (not the bytes) by id. */
function getById(id) {
  return api.post(`${BASE}/get`, { id });
}

/** Flat, unpaginated list of every attachment for one entity — the common case (e.g. "show this meter's photos"). */
function list(entityType, entityId) {
  return api.post(`${BASE}/list`, { entityType, entityId });
}

/** Paginated/searchable/filterable browse. Admin-only for unscoped browsing — org-scoped callers must pass both entityType and entityId. */
function query({ search = '', entityType = null, entityId = null, documentType = null, page = 1, size = 50, sortBy = 'mediaId', direction = 'desc' }: { search?: any; entityType?: any; entityId?: any; documentType?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${BASE}/query`, { search, entityType, entityId, documentType, page, size, sortBy, direction });
}

/** Update metadata and/or replace the stored file. Pass `file` to replace; omit to only change documentType/description. entityType/entityId are immutable. */
function update(id, { documentType, description, file }: { documentType?: any; description?: any; file?: any } = {}) {
  const fd = new FormData();
  fd.append('id', id);
  if (documentType !== undefined && documentType !== null) fd.append('documentType', documentType);
  if (description !== undefined && description !== null) fd.append('description', description);
  if (file) fd.append('file', file);
  return api.upload(`${BASE}/update`, fd);
}

/** Soft-delete an attachment by id. */
function remove(id) {
  return api.post(`${BASE}/delete`, { id });
}

/**
 * Authenticated fetch of the raw file bytes, returned as a blob object URL
 * suitable for <img src>/<iframe src>/window.open. Throws if the request
 * fails (401 included — this does NOT run the access-token refresh flow
 * request() has, so if the token just expired, retry after a normal
 * api.* call has refreshed it, or catch and prompt re-login).
 */
async function fetchBlobUrl(id) {
  const token = TokenStore.getAccess();
  const res = await fetch(`${RAW_BASE_URL}${BASE}/download`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ id }),
  });
  if (!res.ok) {
    throw new Error(res.status === 401
      ? 'Session expired — please refresh the page and try again.'
      : `Failed to load file (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export const mediaApi = { upload, getById, list, query, update, remove, fetchBlobUrl };
export default mediaApi;
