// ════════════════════════════════════════════════════════════════════════════
// auditLogApi.js — thin client for the WFM Audit Log API
//
// Backend: wfm-service, com.utility.wfm.controller.AuditLogController
// Base path (via API Gateway): /api/wfm/audit-logs
//
//   POST /api/wfm/audit-logs/query -> paginated, filterable, searchable trail
//        body: { search, moduleName, entityName, entityId, action,
//                 performedBy, page, size, sortBy, direction }
//
// This is the WFM service's OWN audit trail (org created, meter added,
// store accepted a meter, meter assigned to contractor, consumer added,
// consumer assigned to contractor, etc) — distinct from auth-service's
// `authApi.getAuditLogs` which logs auth/user-management events.
//
// moduleName examples: ORG, PRODUCTION_METER, UTILITY_CONSUMER,
//   UTILITY_FEEDER_CONSUMER, UTILITY_DT_CONSUMER
// action examples: CREATE, UPDATE, DELETE, STORE_ACCEPT, ASSIGN_CONTRACTOR
//
// Date filtering: the backend doesn't take explicit from/to params — this
// client filters client-side on `performedAt`/`createdAt` after fetching a
// generous page, since the trail for one module/day is small. If your
// dataset grows large, add server-side date params to AuditLogQueryRequest
// and thread them through here.
// ════════════════════════════════════════════════════════════════════════════
import { api } from '../../../shared/utils/api';

const BASE = '/api/wfm/audit-logs';

function query({ search = '', moduleName = null, entityName = null, entityId = null, action = null, performedBy = null, page = 1, size = 500, sortBy = 'createdAt', direction = 'desc' }: { search?: any; moduleName?: any; entityName?: any; entityId?: any; action?: any; performedBy?: any; page?: any; size?: any; sortBy?: any; direction?: any } = {}) {
  return api.post(`${BASE}/query`, { search, moduleName, entityName, entityId, action, performedBy, page, size, sortBy, direction });
}

export const auditLogApi = { query };
export default auditLogApi;
