// ════════════════════════════════════════════════════════════════════════════
// surveyApi.js — thin clients for the WFM Survey APIs
//
// Backend: wfm-service —
//   com.utility.wfm.controller.ConsumerSurveyController  /api/wfm/surveys/consumer
//   com.utility.wfm.controller.FeederSurveyController    /api/wfm/surveys/feeder
//   com.utility.wfm.controller.DtSurveyController        /api/wfm/surveys/dt   (multipart create/update)
//   com.utility.wfm.controller.DtcSurveyController        /api/wfm/surveys/dtc  (multipart create/update)
//
// Consumer Survey and Feeder Survey are plain JSON, same shape as every
// other WFM resource (create/get/query/update/delete/approve/reject/import).
//
// DT Survey and DTC Survey have legacy-field photos that must travel as
// real files, so their create()/update() send multipart/form-data: a
// "data" part holding the JSON body, plus named file parts. See each
// function's doc below for exact part names and the media.document_type
// each one becomes on the backend.
//
// ⚠ HTC SURVEY: no backend controller exists for it yet (no DDL has been
// provided for htc_survey). There is intentionally no htcSurveyApi export
// here — don't wire an "HTC Survey" tab to real data until that's built;
// the UI shows a "not available yet" placeholder instead.
// ════════════════════════════════════════════════════════════════════════════
import { api } from '../../../shared/utils/api';

// ── Consumer Survey ─────────────────────────────────────────────────────────
const CONSUMER_BASE = '/api/wfm/surveys/consumer';

function consumerQuery({ search = '', contractorOrgId = null, subcontractorOrgId = null, surveyStatus = null, page = 1, size = 200, sortBy = 'surveyId', direction = 'desc' }: { search?: any; contractorOrgId?: any; subcontractorOrgId?: any; surveyStatus?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${CONSUMER_BASE}/query`, { search, contractorOrgId, subcontractorOrgId, surveyStatus, page, size, sortBy, direction });
}
function consumerGetById(id) { return api.post(`${CONSUMER_BASE}/get`, { id }); }
function consumerCreate(payload) { return api.post(CONSUMER_BASE, payload); }
function consumerUpdate(payload) { return api.post(`${CONSUMER_BASE}/update`, payload); }
function consumerRemove(id) { return api.post(`${CONSUMER_BASE}/delete`, { id }); }
function consumerApprove(id) { return api.post(`${CONSUMER_BASE}/approve`, { id }); }
function consumerReject(id, rejectionReason) { return api.post(`${CONSUMER_BASE}/reject`, { id, rejectionReason }); }
function consumerImportFile(file) {
  const fd = new FormData(); fd.append('file', file);
  return api.upload(`${CONSUMER_BASE}/import`, fd);
}

// ── Feeder Survey ────────────────────────────────────────────────────────────
const FEEDER_BASE = '/api/wfm/surveys/feeder';

function feederQuery({ search = '', contractorOrgId = null, subcontractorOrgId = null, surveyStatus = null, page = 1, size = 200, sortBy = 'feederSurveyId', direction = 'desc' }: { search?: any; contractorOrgId?: any; subcontractorOrgId?: any; surveyStatus?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${FEEDER_BASE}/query`, { search, contractorOrgId, subcontractorOrgId, surveyStatus, page, size, sortBy, direction });
}
function feederGetById(id) { return api.post(`${FEEDER_BASE}/get`, { id }); }
function feederCreate(payload) { return api.post(FEEDER_BASE, payload); }
function feederUpdate(payload) { return api.post(`${FEEDER_BASE}/update`, payload); }
function feederRemove(id) { return api.post(`${FEEDER_BASE}/delete`, { id }); }
function feederApprove(id) { return api.post(`${FEEDER_BASE}/approve`, { id }); }
function feederReject(id, rejectionReason) { return api.post(`${FEEDER_BASE}/reject`, { id, rejectionReason }); }
function feederImportFile(file) {
  const fd = new FormData(); fd.append('file', file);
  return api.upload(`${FEEDER_BASE}/import`, fd);
}

// ── DT Survey (multipart create/update — photo fields) ──────────────────────
const DT_BASE = '/api/wfm/surveys/dt';

function dtQuery({ search = '', contractorOrgId = null, subcontractorOrgId = null, surveyStatus = null, page = 1, size = 200, sortBy = 'dtSurveyId', direction = 'desc' }: { search?: any; contractorOrgId?: any; subcontractorOrgId?: any; surveyStatus?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${DT_BASE}/query`, { search, contractorOrgId, subcontractorOrgId, surveyStatus, page, size, sortBy, direction });
}
/** Response includes `media: []` — the currently-attached MeterSitePhoto/CTSitePhoto rows. */
function dtGetById(id) { return api.post(`${DT_BASE}/get`, { id }); }

/**
 * Create a DT survey. `photos` is optional: { meterSitePhoto?: File, ctSitePhoto?: File }.
 * meterSitePhoto -> media.document_type = METER_SITE_PHOTO
 * ctSitePhoto    -> media.document_type = CT_SITE_PHOTO
 */
function dtCreate(payload, photos: any = {}) {
  const fd = new FormData();
  fd.append('data', JSON.stringify(payload));
  if (photos.meterSitePhoto) fd.append('meterSitePhoto', photos.meterSitePhoto);
  if (photos.ctSitePhoto) fd.append('ctSitePhoto', photos.ctSitePhoto);
  return api.upload(DT_BASE, fd);
}
/** Update a DT survey. `payload` must include `id`. `photos` optional — a newly-supplied file replaces the previous active one for that document_type. */
function dtUpdate(payload, photos: any = {}) {
  const fd = new FormData();
  fd.append('data', JSON.stringify(payload));
  if (photos.meterSitePhoto) fd.append('meterSitePhoto', photos.meterSitePhoto);
  if (photos.ctSitePhoto) fd.append('ctSitePhoto', photos.ctSitePhoto);
  return api.upload(`${DT_BASE}/update`, fd);
}
function dtRemove(id) { return api.post(`${DT_BASE}/delete`, { id }); }
function dtApprove(id) { return api.post(`${DT_BASE}/approve`, { id }); }
function dtReject(id, rejectionReason) { return api.post(`${DT_BASE}/reject`, { id, rejectionReason }); }
function dtImportFile(file) {
  const fd = new FormData(); fd.append('file', file);
  return api.upload(`${DT_BASE}/import`, fd);
}

// ── DTC Survey (multipart create/update — photo fields) ─────────────────────
const DTC_BASE = '/api/wfm/surveys/dtc';

function dtcQuery({ search = '', contractorOrgId = null, subcontractorOrgId = null, surveyStatus = null, page = 1, size = 200, sortBy = 'dtcSurveyId', direction = 'desc' }: { search?: any; contractorOrgId?: any; subcontractorOrgId?: any; surveyStatus?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${DTC_BASE}/query`, { search, contractorOrgId, subcontractorOrgId, surveyStatus, page, size, sortBy, direction });
}
/** Response includes `media: []` — the currently-attached MeterPhoto/KVAH/KWH reading photo rows. */
function dtcGetById(id) { return api.post(`${DTC_BASE}/get`, { id }); }

/**
 * Create a DTC survey. `photos` is optional: { meterPhoto?: File, kvahPhoto?: File, kwhPhoto?: File }.
 * meterPhoto -> media.document_type = METER_PHOTO
 * kvahPhoto  -> media.document_type = METER_KVAH_READING_PHOTO
 * kwhPhoto   -> media.document_type = METER_KWH_READING_PHOTO
 */
function dtcCreate(payload, photos: any = {}) {
  const fd = new FormData();
  fd.append('data', JSON.stringify(payload));
  if (photos.meterPhoto) fd.append('meterPhoto', photos.meterPhoto);
  if (photos.kvahPhoto) fd.append('kvahPhoto', photos.kvahPhoto);
  if (photos.kwhPhoto) fd.append('kwhPhoto', photos.kwhPhoto);
  return api.upload(DTC_BASE, fd);
}
function dtcUpdate(payload, photos: any = {}) {
  const fd = new FormData();
  fd.append('data', JSON.stringify(payload));
  if (photos.meterPhoto) fd.append('meterPhoto', photos.meterPhoto);
  if (photos.kvahPhoto) fd.append('kvahPhoto', photos.kvahPhoto);
  if (photos.kwhPhoto) fd.append('kwhPhoto', photos.kwhPhoto);
  return api.upload(`${DTC_BASE}/update`, fd);
}
function dtcRemove(id) { return api.post(`${DTC_BASE}/delete`, { id }); }
function dtcApprove(id) { return api.post(`${DTC_BASE}/approve`, { id }); }
function dtcReject(id, rejectionReason) { return api.post(`${DTC_BASE}/reject`, { id, rejectionReason }); }
function dtcImportFile(file) {
  const fd = new FormData(); fd.append('file', file);
  return api.upload(`${DTC_BASE}/import`, fd);
}

export const consumerSurveyApi = {
  query: consumerQuery, getById: consumerGetById, create: consumerCreate, update: consumerUpdate,
  remove: consumerRemove, approve: consumerApprove, reject: consumerReject, importFile: consumerImportFile,
};

export const feederSurveyApi = {
  query: feederQuery, getById: feederGetById, create: feederCreate, update: feederUpdate,
  remove: feederRemove, approve: feederApprove, reject: feederReject, importFile: feederImportFile,
};

export const dtSurveyApi = {
  query: dtQuery, getById: dtGetById, create: dtCreate, update: dtUpdate,
  remove: dtRemove, approve: dtApprove, reject: dtReject, importFile: dtImportFile,
};

export const dtcSurveyApi = {
  query: dtcQuery, getById: dtcGetById, create: dtcCreate, update: dtcUpdate,
  remove: dtcRemove, approve: dtcApprove, reject: dtcReject, importFile: dtcImportFile,
};

const surveyApi = { consumerSurveyApi, feederSurveyApi, dtSurveyApi, dtcSurveyApi };
export default surveyApi;
