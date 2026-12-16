// ════════════════════════════════════════════════════════════════════════════
// hierarchyApi.js — thin client for the WFM master API
//
// Backend: wfm-service, com.utility.wfm.controller.HierarchyController
// Base path (via API Gateway): /api/wfm/master
//
// All endpoints are POST-only by design (no @PathVariable / @RequestParam):
//   POST /{resource}          -> create
//   POST /{resource}/get      -> read one   (body: { id })
//   POST /{resource}/query    -> paginated list/search
//                                 (body: { parentId, search, page, size, sortBy, direction })
//   POST /{resource}/update   -> update     (body carries id)
//   POST /{resource}/delete   -> soft delete (body: { id })
//   POST /{resource}/import   -> bulk import from CSV/XLSX (multipart file)
//
// `resource` is one of: zones, circles, divisions, subdivisions,
// substations, feeders, dts — one per level of the
// Zone -> Circle -> Division -> Subdivision -> Substation -> Feeder -> DT chain.
// ════════════════════════════════════════════════════════════════════════════
import { api } from '../../../shared/utils/api';

const BASE = '/api/wfm/master';

// Maps the UI-friendly level key to its REST resource segment.
export const RESOURCE = {
  zone:        'zones',
  circle:      'circles',
  division:    'divisions',
  subdivision: 'subdivisions',
  substation:  'substations',
  feeder:      'feeders',
  dt:          'dts',
};

/** List/search a master level, optionally filtered by immediate parent id. */
function query(level, { parentId = null, search = '', page = 1, size = 200, sortBy = 'id', direction = 'asc' }: { parentId?: any; search?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${BASE}/${RESOURCE[level]}/query`, { parentId, search, page, size, sortBy, direction });
}

/** Fetch a single record by id. */
function getById(level, id) {
  return api.post(`${BASE}/${RESOURCE[level]}/get`, { id });
}

/** Create a new record. `payload` must include the parent id field (e.g. zoneId for circle). */
function create(level, payload) {
  return api.post(`${BASE}/${RESOURCE[level]}`, payload);
}

/** Update an existing record. `payload` must include `id` plus all editable fields. */
function update(level, payload) {
  return api.post(`${BASE}/${RESOURCE[level]}/update`, payload);
}

/** Soft-delete a record by id. */
function remove(level, id) {
  return api.post(`${BASE}/${RESOURCE[level]}/delete`, { id });
}

/** Bulk-import a level from an uploaded CSV/XLSX file. */
function importFile(level, file) {
  const formData = new FormData();
  formData.append('file', file);
  return api.upload(`${BASE}/${RESOURCE[level]}/import`, formData);
}

export const hierarchyApi = { query, getById, create, update, remove, importFile };
export default hierarchyApi;
