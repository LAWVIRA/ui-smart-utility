import React from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router';
import WfmSidebar from './components/WfmSidebar';
import WfmRouteGuard from './components/WfmRouteGuard';
import Topbar from '../../shared/components/Topbar';
import Footer from '../../shared/components/Footer';

import WfmDashboard from './pages/dashboard/WfmDashboard';
import UserManagement from './pages/user-management/UserManagement';
import Production from './pages/production/Production';
import MeterInfo from './pages/meter-info/MeterInfo';
import { FullMeterReport, ApprovalReport, RejectionReport } from './pages/reports/Reports';
import { ReportDownload } from './pages/misc/MiscPages';
import InventoryPage from './pages/inventory/InventoryPage';
import MasterDataPage from './pages/master-data/MasterDataPage';
import UtilityDataPage from './pages/utility-data/UtilityDataPage';
import SurveyDataPage from './pages/survey-data/SurveyDataPage';

// ── Breadcrumb map ─────────────────────────────────────────────────────────────
const BREADCRUMBS = {
  '/wfm':                              [{ label: 'WFM', path: '/wfm' },  { label: 'Dashboard' }],
  // User Management
  '/wfm/users':                        [{ label: 'WFM', path: '/wfm' },  { label: 'User Management' }],
  '/wfm/users/admin':                  [{ label: 'WFM', path: '/wfm' },  { label: 'User Management', path: '/wfm/users' }, { label: 'Admin Users' }],
  '/wfm/users/contractors':            [{ label: 'WFM', path: '/wfm' },  { label: 'User Management', path: '/wfm/users' }, { label: 'Contractors' }],
  '/wfm/users/sub-contractors':        [{ label: 'WFM', path: '/wfm' },  { label: 'User Management', path: '/wfm/users' }, { label: 'Sub-Contractors' }],
  '/wfm/users/stores':                 [{ label: 'WFM', path: '/wfm' },  { label: 'User Management', path: '/wfm/users' }, { label: 'Stores' }],
  '/wfm/users/manufacturers':          [{ label: 'WFM', path: '/wfm' },  { label: 'User Management', path: '/wfm/users' }, { label: 'Production (Manufacturers)' }],
  // Production
  '/wfm/production':                   [{ label: 'WFM', path: '/wfm' },  { label: 'Production' }],
  // Meter Info
  '/wfm/meter-info/consumer':          [{ label: 'WFM', path: '/wfm' },  { label: 'Meter Info', path: '/wfm/meter-info/consumer' }, { label: 'New Consumer Meter' }],
  '/wfm/meter-info/feeder':            [{ label: 'WFM', path: '/wfm' },  { label: 'Meter Info', path: '/wfm/meter-info/consumer' }, { label: 'New Feeder Meter' }],
  '/wfm/meter-info/dt':                [{ label: 'WFM', path: '/wfm' },  { label: 'Meter Info', path: '/wfm/meter-info/consumer' }, { label: 'New DT Meter' }],
  '/wfm/meter-info/dtc':               [{ label: 'WFM', path: '/wfm' },  { label: 'Meter Info', path: '/wfm/meter-info/consumer' }, { label: 'New DTC Meter' }],
  '/wfm/meter-info/htc':               [{ label: 'WFM', path: '/wfm' },  { label: 'Meter Info', path: '/wfm/meter-info/consumer' }, { label: 'New HTC Meter' }],
  // Reports
  '/wfm/reports/full':                 [{ label: 'WFM', path: '/wfm' },  { label: 'Full Meter Report' }],
  '/wfm/reports/approval/consumer':    [{ label: 'WFM', path: '/wfm' },  { label: 'Approval Report' }, { label: 'Consumer Meter' }],
  '/wfm/reports/approval/feeder':      [{ label: 'WFM', path: '/wfm' },  { label: 'Approval Report' }, { label: 'Feeder Meter' }],
  '/wfm/reports/approval/dt':          [{ label: 'WFM', path: '/wfm' },  { label: 'Approval Report' }, { label: 'DT Meter' }],
  '/wfm/reports/approval/dtc':         [{ label: 'WFM', path: '/wfm' },  { label: 'Approval Report' }, { label: 'DTC Meter' }],
  '/wfm/reports/approval/htc':         [{ label: 'WFM', path: '/wfm' },  { label: 'Approval Report' }, { label: 'HTC Meter' }],
  '/wfm/reports/rejection/consumer':   [{ label: 'WFM', path: '/wfm' },  { label: 'Rejection Report' }, { label: 'Consumer Meter' }],
  '/wfm/reports/rejection/feeder':     [{ label: 'WFM', path: '/wfm' },  { label: 'Rejection Report' }, { label: 'Feeder Meter' }],
  '/wfm/reports/rejection/dt':         [{ label: 'WFM', path: '/wfm' },  { label: 'Rejection Report' }, { label: 'DT Meter' }],
  '/wfm/reports/rejection/dtc':        [{ label: 'WFM', path: '/wfm' },  { label: 'Rejection Report' }, { label: 'DTC Meter' }],
  '/wfm/reports/rejection/htc':        [{ label: 'WFM', path: '/wfm' },  { label: 'Rejection Report' }, { label: 'HTC Meter' }],
  // Master
  '/wfm/master':                       [{ label: 'WFM', path: '/wfm' },  { label: 'Master Data' }],
  // Utility Data
  '/wfm/utility-data':                 [{ label: 'WFM', path: '/wfm' },  { label: 'Utility Data' }],
  '/wfm/utility-data/consumer':        [{ label: 'WFM', path: '/wfm' },  { label: 'Utility Data', path: '/wfm/utility-data' }, { label: 'Consumer Data' }],
  '/wfm/utility-data/feeder-consumer': [{ label: 'WFM', path: '/wfm' },  { label: 'Utility Data', path: '/wfm/utility-data' }, { label: 'Feeder Consumer Data' }],
  '/wfm/utility-data/dt-consumer':     [{ label: 'WFM', path: '/wfm' },  { label: 'Utility Data', path: '/wfm/utility-data' }, { label: 'DT Consumer Data' }],
  '/wfm/utility-data/audit-logs':      [{ label: 'WFM', path: '/wfm' },  { label: 'Utility Data', path: '/wfm/utility-data' }, { label: 'Audit Logs' }],
  // Survey Data
  '/wfm/survey-data':                  [{ label: 'WFM', path: '/wfm' },  { label: 'Survey Data' }],
  '/wfm/survey-data/consumer-survey':  [{ label: 'WFM', path: '/wfm' },  { label: 'Survey Data', path: '/wfm/survey-data' }, { label: 'Consumer Survey' }],
  '/wfm/survey-data/feeder-survey':    [{ label: 'WFM', path: '/wfm' },  { label: 'Survey Data', path: '/wfm/survey-data' }, { label: 'Feeder Survey' }],
  '/wfm/survey-data/dt-survey':        [{ label: 'WFM', path: '/wfm' },  { label: 'Survey Data', path: '/wfm/survey-data' }, { label: 'DT Survey' }],
  '/wfm/survey-data/dtc-survey':       [{ label: 'WFM', path: '/wfm' },  { label: 'Survey Data', path: '/wfm/survey-data' }, { label: 'DTC Survey' }],
  '/wfm/survey-data/htc-survey':       [{ label: 'WFM', path: '/wfm' },  { label: 'Survey Data', path: '/wfm/survey-data' }, { label: 'HTC Survey' }],
  '/wfm/survey-data/audit-logs':       [{ label: 'WFM', path: '/wfm' },  { label: 'Survey Data', path: '/wfm/survey-data' }, { label: 'Audit Logs' }],
  // Meter Manage
  '/wfm/inventory':                    [{ label: 'WFM', path: '/wfm' },  { label: 'Inventory' }],
  '/wfm/inventory/issue':              [{ label: 'WFM', path: '/wfm' },  { label: 'Inventory', path: '/wfm/inventory' }, { label: 'Issue Meter' }],
  '/wfm/inventory/store':              [{ label: 'WFM', path: '/wfm' },  { label: 'Inventory', path: '/wfm/inventory' }, { label: 'Store' }],
  // Report Download
  '/wfm/report-download':              [{ label: 'WFM', path: '/wfm' },  { label: 'Report Download' }],
};

// ── Breadcrumb component ───────────────────────────────────────────────────────
function Breadcrumb() {
  const location = useLocation();
  const navigate  = useNavigate();
  const crumbs    = BREADCRUMBS[location.pathname] || [{ label: 'WFM', path: '/wfm' }, { label: 'Workforce Management' }];

  return (
    <nav aria-label="breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, flexWrap: 'wrap' }}>
      {crumbs.map((crumb, i) => {
        const isLast = i === crumbs.length - 1;
        return (
          <React.Fragment key={i}>
            {i > 0 && <i className="ti ti-chevron-right" style={{ fontSize: 11, color: 'var(--text3)', flexShrink: 0 }} />}
            {crumb.path && !isLast ? (
              <button onClick={() => navigate(crumb.path)}
                style={{ background: 'none', border: 'none', padding: '2px 4px', borderRadius: 4, cursor: 'pointer', fontSize: 12, fontFamily: 'inherit', color: 'var(--text2)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4, transition: 'color .15s, background .15s' }}
                onMouseEnter={e => { e.currentTarget.style.color = '#0d9488'; e.currentTarget.style.background = '#0d948814'; }}
                onMouseLeave={e => { e.currentTarget.style.color = 'var(--text2)'; e.currentTarget.style.background = 'none'; }}>
                {i === 0 && <i className="ti ti-layout-dashboard" style={{ fontSize: 11 }} />}
                {crumb.label}
              </button>
            ) : (
              <span style={{ padding: '2px 4px', fontSize: 12, fontWeight: isLast ? 700 : 500, color: isLast ? 'var(--text)' : 'var(--text2)', display: 'flex', alignItems: 'center', gap: 4 }}>
                {i === 0 && <i className="ti ti-layout-dashboard" style={{ fontSize: 11 }} />}
                {crumb.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

// ── App ────────────────────────────────────────────────────────────────────────
export default function WfmApp() {
  // Small inline helper — wraps a route's element with the role guard, so
  // every restricted <Route> below stays a one-liner instead of repeating
  // <WfmRouteGuard allow={...}>...</WfmRouteGuard> by hand everywhere.
  // Route-level guard is the real enforcement (typing the URL directly
  // can't bypass it) — the sidebar filtering in WfmSidebar.js is just the
  // matching visual affordance so a restricted link is never even shown.
  const G = (allow, el) => <WfmRouteGuard allow={allow}>{el}</WfmRouteGuard>;

  return (
    <div className="layout">
      <WfmSidebar />
      <div className="main-wrap">
        <Topbar title={<Breadcrumb />} />
        <div className="content">
          <Routes>
            {/* Dashboard */}
            <Route index element={<WfmDashboard />} />

            {/* User Management — all sub-sections use same component, different defaultSection */}
            <Route path="users"                  element={G(r => r.canSeeUserManagement, <UserManagement defaultSection="contractors"     />)} />
            <Route path="users/admin"            element={G(r => r.canSeeUserManagement, <UserManagement defaultSection="contractors"     />)} />
            <Route path="users/contractors"      element={G(r => r.canSeeUserManagement, <UserManagement defaultSection="contractors"     />)} />
            <Route path="users/sub-contractors"  element={G(r => r.canSeeUserManagement, <UserManagement defaultSection="sub-contractors" />)} />
            <Route path="users/stores"           element={G(r => r.canSeeUserManagement, <UserManagement defaultSection="stores"          />)} />
            <Route path="users/manufacturers"    element={G(r => r.canSeeUserManagement, <UserManagement defaultSection="manufacturers"   />)} />

            {/* Production */}
            <Route path="production" element={G(r => r.canSeeProduction, <Production />)} />

            {/* Meter Info */}
            <Route path="meter-info"          element={G(r => r.canSeeReports, <MeterInfo meterType="consumer" />)} />
            <Route path="meter-info/consumer" element={G(r => r.canSeeReports, <MeterInfo meterType="consumer" />)} />
            <Route path="meter-info/feeder"   element={G(r => r.canSeeReports, <MeterInfo meterType="feeder"   />)} />
            <Route path="meter-info/dt"       element={G(r => r.canSeeReports, <MeterInfo meterType="dt"       />)} />
            <Route path="meter-info/dtc"      element={G(r => r.canSeeReports, <MeterInfo meterType="dtc"      />)} />
            <Route path="meter-info/htc"      element={G(r => r.canSeeReports, <MeterInfo meterType="htc"      />)} />

            {/* Reports */}
            <Route path="reports/full"              element={G(r => r.canSeeReports, <FullMeterReport />)} />
            <Route path="reports/approval"          element={G(r => r.canSeeReports, <ApprovalReport meterType="consumer" />)} />
            <Route path="reports/approval/consumer" element={G(r => r.canSeeReports, <ApprovalReport meterType="consumer" />)} />
            <Route path="reports/approval/feeder"   element={G(r => r.canSeeReports, <ApprovalReport meterType="feeder"   />)} />
            <Route path="reports/approval/dt"       element={G(r => r.canSeeReports, <ApprovalReport meterType="dt"       />)} />
            <Route path="reports/approval/dtc"      element={G(r => r.canSeeReports, <ApprovalReport meterType="dtc"      />)} />
            <Route path="reports/approval/htc"      element={G(r => r.canSeeReports, <ApprovalReport meterType="htc"      />)} />
            <Route path="reports/rejection"          element={G(r => r.canSeeReports, <RejectionReport meterType="consumer" />)} />
            <Route path="reports/rejection/consumer" element={G(r => r.canSeeReports, <RejectionReport meterType="consumer" />)} />
            <Route path="reports/rejection/feeder"   element={G(r => r.canSeeReports, <RejectionReport meterType="feeder"   />)} />
            <Route path="reports/rejection/dt"       element={G(r => r.canSeeReports, <RejectionReport meterType="dt"       />)} />
            <Route path="reports/rejection/dtc"      element={G(r => r.canSeeReports, <RejectionReport meterType="dtc"      />)} />
            <Route path="reports/rejection/htc"      element={G(r => r.canSeeReports, <RejectionReport meterType="htc"      />)} />

            {/* Master Data */}
            <Route path="master"            element={G(r => r.canSeeMasterData, <MasterDataPage />)} />
            <Route path="master/:section"   element={G(r => r.canSeeMasterData, <MasterDataPage />)} />

            {/* Utility Data */}
            <Route path="utility-data"           element={<UtilityDataPage />} />
            <Route path="utility-data/:section"  element={<UtilityDataPage />} />

            {/* Survey Data */}
            <Route path="survey-data"           element={G(r => r.canSeeSurveyData, <SurveyDataPage />)} />
            <Route path="survey-data/:section"  element={G(r => r.canSeeSurveyData, <SurveyDataPage />)} />

            {/* Meter Management */}
            <Route path="inventory"          element={G(r => r.canSeeInventory, <InventoryPage />)} />
            <Route path="inventory/:section" element={G(r => r.canSeeInventory, <InventoryPage />)} />

            {/* Report Download */}
            <Route path="report-download" element={G(r => r.canSeeReports, <ReportDownload />)} />
          </Routes>
        </div>
        <Footer />
      </div>
    </div>
  );
}
