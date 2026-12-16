// ════════════════════════════════════════════════════════════════════════════
// dashboardApi.js — thin client for the WFM Dashboard API
//
// Backend: wfm-service, com.utility.wfm.controller.DashboardController
// Base path (via API Gateway): /api/wfm/dashboard
//
// Every endpoint is POST with an optional filter body:
//   { dateRange: 'today'|'lastweek'|'lastmonth'|null, fromDate, toDate,
//     contractorOrgId, subcontractorOrgId }
// dateRange=null (or omitted) means all-time — used for the "All Time Total"
// cards (Meter Type / Survey Type rings).
//
// ⚠ READ THIS: several dashboard cards have NO backing table anywhere in the
// schema (no meter-installation register, no HTC survey, no sync/device
// tracking). DashboardService computes the closest honest proxy from real
// survey data instead of fabricating numbers — see the extensive comment at
// the top of DashboardService.java for exactly what each card really means.
// The KPI response's `syncFailed.available` is `false` for this reason —
// treat it as "no data", not "zero failures".
// ════════════════════════════════════════════════════════════════════════════
import { api } from '../../../shared/utils/api';

const BASE = '/api/wfm/dashboard';

function buildFilter({ dateRange = null, fromDate = null, toDate = null, contractorOrgId = null, subcontractorOrgId = null }: { dateRange?: any; fromDate?: any; toDate?: any; contractorOrgId?: any; subcontractorOrgId?: any } = {}) {
  return { dateRange, fromDate, toDate, contractorOrgId, subcontractorOrgId };
}

function kpis(filter)               { return api.post(`${BASE}/kpis`, buildFilter(filter)); }
function typeBreakdown(filter)      { return api.post(`${BASE}/type-breakdown`, buildFilter(filter)); }
function statusBreakdown(filter)    { return api.post(`${BASE}/status-breakdown`, buildFilter(filter)); }
function trend(filter)              { return api.post(`${BASE}/trend`, buildFilter(filter)); }
function contractorWorkload(filter) { return api.post(`${BASE}/contractor-workload`, buildFilter(filter)); }
function recentActivities(filter)   { return api.post(`${BASE}/recent-activities`, buildFilter(filter)); }
function recentRecords(filter)      { return api.post(`${BASE}/recent-records`, buildFilter(filter)); }
function districts(filter)          { return api.post(`${BASE}/districts`, buildFilter(filter)); }
/** No filter needed — just the dropdown option lists. */
function filters()                  { return api.post(`${BASE}/filters`, {}); }

export const dashboardApi = {
  kpis, typeBreakdown, statusBreakdown, trend, contractorWorkload,
  recentActivities, recentRecords, districts, filters,
};
export default dashboardApi;
