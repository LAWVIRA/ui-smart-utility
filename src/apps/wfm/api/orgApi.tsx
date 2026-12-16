// ════════════════════════════════════════════════════════════════════════════
// orgApi.js — thin client for the WFM Organisation API
//
// Backend: wfm-service, com.utility.wfm.controller.WfmOrgController
// Base path (via API Gateway): /api/wfm/org
//
//   POST /api/wfm/org          -> create   (ADMIN / SUPER_ADMIN only)
//   POST /api/wfm/org/get      -> read one   (body: { id })
//   POST /api/wfm/org/query    -> paginated list/search
//                                  (body: { search, orgType, page, size, sortBy, direction })
//   POST /api/wfm/org/update   -> update     (body carries id)
//   POST /api/wfm/org/delete   -> soft delete (body: { id })
//   POST /api/wfm/org/import   -> bulk import from CSV/XLSX (multipart file)
//
// orgType is one of MANUFACTURER, CONTRACTOR, STORE and is immutable once a
// record is created — a manufacturer can never be turned into a contractor.
//
// tenantCode / createdBy are NEVER sent by the client — stamped server-side
// from the gateway-injected X-Tenant-Code / X-User-Id headers, same as every
// other WFM entity.
// ════════════════════════════════════════════════════════════════════════════
import { api } from '../../../shared/utils/api';

const BASE = '/api/wfm/org';

export const ORG_TYPES = ['MANUFACTURER', 'CONTRACTOR', 'STORE'];

/** List/search orgs (paginated, filterable). Leave orgType null/undefined for all types. */
function query({ search = '', orgType = null, page = 1, size = 500, sortBy = 'orgId', direction = 'asc' }: { search?: any; orgType?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${BASE}/query`, { search, orgType, page, size, sortBy, direction });
}

/** Fetch a single org by id. */
function getById(id) {
  return api.post(`${BASE}/get`, { id });
}

/** Create a new manufacturer / contractor / store org. */
function create(payload) {
  return api.post(BASE, payload);
}

/** Update an existing org. `payload` must include `id`. orgType is ignored (immutable). */
function update(payload) {
  return api.post(`${BASE}/update`, payload);
}

/** Soft-delete an org by id. */
function remove(id) {
  return api.post(`${BASE}/delete`, { id });
}

/** Bulk-import orgs from an uploaded CSV/XLSX file. File must include an `orgType` column per row. */
function importFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  return api.upload(`${BASE}/import`, formData);
}

export const orgApi = { query, getById, create, update, remove, importFile };
export default orgApi;
