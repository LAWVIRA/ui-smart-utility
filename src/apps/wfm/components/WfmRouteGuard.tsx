import React from 'react';
import { Navigate } from 'react-router';
import useWfmRole from '../utils/useWfmRole';

// ═══════════════════════════════════════════════════════════════════════════
// WfmRouteGuard — enforces role-based page access at the ROUTE level, not
// just by hiding sidebar links. Hiding a nav item alone doesn't stop someone
// from typing the URL directly, which is exactly the kind of gap "only
// admin can issue meter... not other" is asking to close. Wrap any
// <Route element> that should be restricted:
//
//   <Route path="production" element={
//     <WfmRouteGuard allow={r => r.canSeeProduction}><Production /></WfmRouteGuard>
//   } />
//
// Redirects to the WFM dashboard (always visible) when the current role
// doesn't satisfy `allow`. This is a UI-layer convenience, not a security
// boundary — the backend's own tenant/role/org scoping (already enforced in
// every WFM service) is what actually protects the data; this just keeps
// someone from landing on a blank/erroring page they have no access to.
// ═══════════════════════════════════════════════════════════════════════════
export default function WfmRouteGuard({ allow, children }: { allow?: any; children?: any }) {
  const role = useWfmRole();
  if (!allow(role)) {
    return <Navigate to="/wfm" replace />;
  }
  return children;
}
