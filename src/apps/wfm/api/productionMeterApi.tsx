// ════════════════════════════════════════════════════════════════════════════
// productionMeterApi.js — thin client for the WFM Production Meter API
//
// Backend: wfm-service, com.utility.wfm.controller.ProductionMeterController
//          (delegates to ProductionMeterService)
// Base path (via API Gateway): /api/wfm/meters/production
//
//   POST /api/wfm/meters/production                 -> create (manufacturer)
//   POST /api/wfm/meters/production/get              -> read one   (body: { id })
//   POST /api/wfm/meters/production/query              -> paginated list/search
//                                                          (body: { search, mfgId, storeId,
//                                                          contractorId, meterStatus, meterType,
//                                                          page, size, sortBy, direction })
//   POST /api/wfm/meters/production/update              -> update     (body carries id)
//   POST /api/wfm/meters/production/delete               -> soft delete (body: { id })
//   POST /api/wfm/meters/production/import                -> bulk import from CSV/XLSX (multipart file)
//   POST /api/wfm/meters/production/store-accept            -> store accepts a PENDING meter -> IN_STORE
//   POST /api/wfm/meters/production/assign-contractor         -> store assigns an IN_STORE meter -> ASSIGNED
//
// FIELD NAMES — rewritten to match the current production_meter DDL exactly.
// The old client used mssidn/imsino/ipv6/simnw; the backend now uses
// msisdn/imsiNo/ipAddress/simNetwork. Don't reintroduce the old names.
//
// tenantCode, meterStatus (on create), and createdBy are NEVER sent by the
// client — tenantCode/createdBy are stamped server-side from the gateway
// headers, and every meter always starts at status PENDING; it only moves
// forward via storeAccept()/assignContractor() below.
//
// mfgId / storeId / contractorId — for MANUFACTURER / STORE / CONTRACTOR
// role users the backend forces these to the caller's own org id regardless
// of what's sent, so the UI never needs to know "which org am I" to stay
// correctly scoped; it only matters for an ADMIN acting on someone's behalf.
// ════════════════════════════════════════════════════════════════════════════
import { api } from '../../../shared/utils/api';

const BASE = '/api/wfm/meters/production';

export const METER_STATUSES = ['PENDING', 'IN_STORE', 'ASSIGNED'];

/** List/search production meters (paginated, filterable). */
function query({ search = '', mfgId = null, storeId = null, contractorId = null, meterStatus = null, meterType = null, page = 1, size = 500, sortBy = 'meterId', direction = 'desc' }: { search?: any; mfgId?: any; storeId?: any; contractorId?: any; meterStatus?: any; meterType?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${BASE}/query`, { search, mfgId, storeId, contractorId, meterStatus, meterType, page, size, sortBy, direction });
}

/** Fetch a single production meter by id. */
function getById(id) {
  return api.post(`${BASE}/get`, { id });
}

/** Create a new production meter (manufacturer). Starts at status PENDING. */
function create(payload) {
  return api.post(BASE, payload);
}

/** Update an existing production meter. `payload` must include `id`. Only allowed while still PENDING for a manufacturer caller. */
function update(payload) {
  return api.post(`${BASE}/update`, payload);
}

/** Soft-delete a production meter by id. */
function remove(id) {
  return api.post(`${BASE}/delete`, { id });
}

/** Bulk-import production meters from an uploaded CSV/XLSX file. */
function importFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  return api.upload(`${BASE}/import`, formData);
}

/** Store accepts a PENDING meter into inventory -> IN_STORE. Pass storeUsername (preferred) or storeId; both optional (forced server-side for STORE-role callers). */
function storeAccept(id, { storeUsername = null, storeId = null, remarks = '' }: { storeUsername?: any; storeId?: any; remarks?: any } = {}) {
  return api.post(`${BASE}/store-accept`, { id, storeUsername, storeId, remarks });
}

/** Store rejects a PENDING meter instead of accepting it. reason is required by the backend. */
function reject(id, reason, { storeUsername = null }: { storeUsername?: any } = {}) {
  return api.post(`${BASE}/reject`, { id, storeUsername, reason });
}

/** Store assigns an IN_STORE meter out to a contractor -> ASSIGNED. Pass contractorUsername (preferred) or contractorId. Only the owning store may do this. */
function assignContractor(id, { contractorUsername = null, contractorId = null, remarks = '' }: { contractorUsername?: any; contractorId?: any; remarks?: any } = {}) {
  return api.post(`${BASE}/assign-contractor`, { id, contractorUsername, contractorId, remarks });
}

/** Bulk-assigns one or many IN_STORE meters to a single contractor (by username) in one call. Returns a BulkImportResult ({ totalRows, successCount, failureCount, errors: [{row, message}] }). */
function assignContractorBulk(ids, contractorUsername, remarks = '') {
  return api.post(`${BASE}/assign-contractor-bulk`, { ids, contractorUsername, remarks });
}

export const productionMeterApi = {
  query, getById, create, update, remove, importFile,
  storeAccept, reject, assignContractor, assignContractorBulk,
};
export default productionMeterApi;
