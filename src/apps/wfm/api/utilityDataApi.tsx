// ════════════════════════════════════════════════════════════════════════════
// utilityDataApi.js — thin client for the WFM Utility Data APIs
//
// Backend: wfm-service —
//   com.utility.wfm.controller.UtilityConsumerDataController        /api/wfm/utility/consumer
//   com.utility.wfm.controller.UtilityFeederConsumerDataController  /api/wfm/utility/feeder-consumer
//   com.utility.wfm.controller.UtilityDtConsumerDataController      /api/wfm/utility/dt-consumer
//
// All three follow the same POST-only shape as every other WFM resource:
//   POST /{resource}          -> create
//   POST /{resource}/get      -> read one   (body: { id })
//   POST /{resource}/query    -> paginated list/search
//   POST /{resource}/update   -> update     (body carries id)
//   POST /{resource}/delete   -> soft delete (body: { id })
//   POST /{resource}/import   -> bulk import from CSV/XLSX (multipart file)
//
// Utility Consumer Data additionally has a contractor-assignment workflow:
//   POST /api/wfm/utility/consumer/assign-contractor  (body: { id, contractorId, remarks })
//
// NOTE on DT Consumer Data: it is a 1:1 technical-survey EXTENSION of a
// Utility Consumer Data row, keyed by consumerId (no separate surrogate id).
// `id` in get/delete requests IS the consumerId; `update` reads consumerId
// from the request body itself (see UtilityDtConsumerDataController).
// ════════════════════════════════════════════════════════════════════════════
import { api } from '../../../shared/utils/api';

// ── Utility Consumer Data ───────────────────────────────────────────────────
const CONSUMER_BASE = '/api/wfm/utility/consumer';

function consumerQuery({ search = '', zone = null, division = null, substation = null, assignmentStatus = null, page = 1, size = 500, sortBy = 'consumerId', direction = 'asc' }: { search?: any; zone?: any; division?: any; substation?: any; assignmentStatus?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${CONSUMER_BASE}/query`, { search, zone, division, substation, assignmentStatus, page, size, sortBy, direction });
}
function consumerGetById(id) { return api.post(`${CONSUMER_BASE}/get`, { id }); }
function consumerCreate(payload) { return api.post(CONSUMER_BASE, payload); }
function consumerUpdate(payload) { return api.post(`${CONSUMER_BASE}/update`, payload); }
function consumerRemove(id) { return api.post(`${CONSUMER_BASE}/delete`, { id }); }
function consumerImportFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  return api.upload(`${CONSUMER_BASE}/import`, formData);
}
/** Assign a consumer to a field contractor. */
function consumerAssignContractor(id, contractorId, remarks = '') {
  return api.post(`${CONSUMER_BASE}/assign-contractor`, { id, contractorId, remarks });
}

// ── Utility Feeder Consumer Data ────────────────────────────────────────────
const FEEDER_BASE = '/api/wfm/utility/feeder-consumer';

function feederQuery({ search = '', divisionId = null, subdivisionId = null, feedingSubstationId = null, page = 1, size = 500, sortBy = 'feederConsumerId', direction = 'asc' }: { search?: any; divisionId?: any; subdivisionId?: any; feedingSubstationId?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${FEEDER_BASE}/query`, { search, divisionId, subdivisionId, feedingSubstationId, page, size, sortBy, direction });
}
function feederGetById(id) { return api.post(`${FEEDER_BASE}/get`, { id }); }
function feederCreate(payload) { return api.post(FEEDER_BASE, payload); }
function feederUpdate(payload) { return api.post(`${FEEDER_BASE}/update`, payload); }
function feederRemove(id) { return api.post(`${FEEDER_BASE}/delete`, { id }); }
function feederImportFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  return api.upload(`${FEEDER_BASE}/import`, formData);
}

// ── Utility DT Consumer Data (1:1 survey extension, keyed by consumerId) ───
const DT_BASE = '/api/wfm/utility/dt-consumer';

function dtQuery({ search = '', meterAvailable = null, meterWorking = null, page = 1, size = 500, sortBy = 'consumerId', direction = 'asc' }: { search?: any; meterAvailable?: any; meterWorking?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${DT_BASE}/query`, { search, meterAvailable, meterWorking, page, size, sortBy, direction });
}
/** id here is the consumerId. */
function dtGetById(id) { return api.post(`${DT_BASE}/get`, { id }); }
function dtCreate(payload) { return api.post(DT_BASE, payload); }
/** payload must include consumerId — the controller reads it from the body, not a path/id param. */
function dtUpdate(payload) { return api.post(`${DT_BASE}/update`, payload); }
/** id here is the consumerId. */
function dtRemove(id) { return api.post(`${DT_BASE}/delete`, { id }); }
function dtImportFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  return api.upload(`${DT_BASE}/import`, formData);
}

export const consumerApi = {
  query: consumerQuery, getById: consumerGetById, create: consumerCreate,
  update: consumerUpdate, remove: consumerRemove, importFile: consumerImportFile,
  assignContractor: consumerAssignContractor,
};

export const feederConsumerApi = {
  query: feederQuery, getById: feederGetById, create: feederCreate,
  update: feederUpdate, remove: feederRemove, importFile: feederImportFile,
};

export const dtConsumerApi = {
  query: dtQuery, getById: dtGetById, create: dtCreate,
  update: dtUpdate, remove: dtRemove, importFile: dtImportFile,
};

const utilityDataApi = { consumerApi, feederConsumerApi, dtConsumerApi };
export default utilityDataApi;
