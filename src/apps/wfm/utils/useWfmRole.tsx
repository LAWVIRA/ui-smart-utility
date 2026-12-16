import { useAuth } from '../../../auth/AuthContext';

// ═══════════════════════════════════════════════════════════════════════════
// useWfmRole — normalises the logged-in user's role(s) into a small set of
// booleans the WFM app's sidebar and pages gate access on.
//
// DEFENSIVE ON PURPOSE: AuthContext's buildUser() does `roles:
// user.roles || []`, which assumes the login API always returns `roles` as
// an array. The JWT payload we've seen in practice carries roles as a plain
// comma-joined STRING (e.g. "roles":"SUPER_ADMIN"), matching the same
// pattern as `permissions`/`allowedModules` in that token. If the login
// response's `user.roles` field turns out to be a string too, code that
// assumes an array (e.g. `.some(...)`) would throw at runtime. This hook
// normalises either shape into a real string array before doing anything
// else, so the rest of the WFM app never has to worry about it.
//
// WFM role -> section access (per product requirement):
//   ADMIN (SUPER_ADMIN / WFM_ADMIN / any *_ADMIN role) — sees everything.
//   STORE        — Inventory (Store tab only — issuing to a contractor is
//                  admin-only) + Utility Data.
//   MANUFACTURER — Production + Utility Data.
//   CONTRACTOR / SUBCONTRACTOR — Survey Data (their own work, backend-
//                  scoped) + Utility Data.
//   Dashboard is visible to everyone (safe overview, and the universal
//   post-login landing route).
//   Anyone authenticated into the WFM module without one of the roles above
//   (e.g. a plain SUPER_ADMIN with no WFM-specific role) is treated as
//   admin — matches the existing default (unrestricted) behaviour rather
//   than silently locking out an admin whose role naming doesn't match
//   exactly one of the four above.
// ═══════════════════════════════════════════════════════════════════════════

function normaliseRoles(rolesRaw) {
  if (Array.isArray(rolesRaw)) return rolesRaw.filter(Boolean).map(String);
  if (typeof rolesRaw === 'string') return rolesRaw.split(',').map(s => s.trim()).filter(Boolean);
  return [];
}

export function useWfmRole() {
  const { user } = useAuth();
  const roles = normaliseRoles(user?.roles);
  const hasRole = (r) => roles.some(x => x.toUpperCase() === r.toUpperCase());
  const hasRoleContaining = (needle) => roles.some(x => x.toUpperCase().includes(needle.toUpperCase()));

  const isStore = hasRole('STORE') && !hasRoleContaining('ADMIN');
  const isManufacturer = hasRole('MANUFACTURER') && !hasRoleContaining('ADMIN');
  const isContractor = (hasRole('CONTRACTOR') || hasRole('SUBCONTRACTOR')) && !hasRoleContaining('ADMIN');
  const isKnownRestrictedRole = isStore || isManufacturer || isContractor;
  // Admin = explicitly an admin role, OR none of the 3 restricted roles apply
  // (see "anyone else defaults to admin" note above).
  const isAdmin = hasRoleContaining('ADMIN') || !isKnownRestrictedRole;

  const canSeeDashboard = true;
  const canSeeUserManagement = isAdmin;
  const canSeeMasterData = isAdmin;
  const canSeeProduction = isAdmin || isManufacturer;
  const canSeeInventory = isAdmin || isStore;
  const canIssueMeter = isAdmin; // "only admin can issue meter to contractor, not other"
  const canSeeUtilityData = true; // "utility data all"
  const canSeeSurveyData = isAdmin || isContractor;
  const canSeeReports = isAdmin; // legacy mock reporting/meter-info sections — admin only

  return {
    roles, isAdmin, isStore, isManufacturer, isContractor,
    canSeeDashboard, canSeeUserManagement, canSeeMasterData,
    canSeeProduction, canSeeInventory, canIssueMeter,
    canSeeUtilityData, canSeeSurveyData, canSeeReports,
  };
}

export default useWfmRole;
