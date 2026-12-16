import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router';
import useWfmRole from '../utils/useWfmRole';

const NAV = [
  { id: 'dashboard',       label: 'Dashboard',       icon: 'ti-layout-dashboard', path: '/wfm',                     children: null,
    show: (r) => r.canSeeDashboard },
  {
    id: 'user-management', label: 'User Management', icon: 'ti-users',            path: '/wfm/users',
    show: (r) => r.canSeeUserManagement,
    children: [
      { id: 'admin-users',    label: 'Admin User List',    path: '/wfm/users/admin' },
      { id: 'contractors',    label: 'Contractor List',    path: '/wfm/users/contractors' },
      { id: 'sub-contractors',label: 'Sub-Contractor List',path: '/wfm/users/sub-contractors' },
      { id: 'stores',         label: 'Store List',         path: '/wfm/users/stores' },
      { id: 'manufacturers',  label: 'Production',         path: '/wfm/users/manufacturers' },
    ],
  },
  { id: 'production',      label: 'Production',      icon: 'ti-package',          path: '/wfm/production',          children: null,
    show: (r) => r.canSeeProduction },
  {
    id: 'meter-info',      label: 'Meter Info',      icon: 'ti-device-analytics', path: '/wfm/meter-info',
    show: (r) => r.canSeeReports,
    children: [
      { id: 'mi-consumer', label: 'New Consumer Meter', path: '/wfm/meter-info/consumer' },
      { id: 'mi-feeder',   label: 'New Feeder Meter',   path: '/wfm/meter-info/feeder' },
      { id: 'mi-dt',       label: 'New DT Meter',       path: '/wfm/meter-info/dt' },
      { id: 'mi-dtc',      label: 'New DTC Meter',      path: '/wfm/meter-info/dtc' },
      { id: 'mi-htc',      label: 'New HTC Meter',      path: '/wfm/meter-info/htc' },
    ],
  },
  { id: 'full-report',     label: 'Full Meter Report',  icon: 'ti-report-analytics', path: '/wfm/reports/full',     children: null,
    show: (r) => r.canSeeReports },
  {
    id: 'approval-report', label: 'Approval Report', icon: 'ti-circle-check',     path: '/wfm/reports/approval',
    show: (r) => r.canSeeReports,
    children: [
      { id: 'ar-consumer', label: 'Consumer Meter',   path: '/wfm/reports/approval/consumer' },
      { id: 'ar-feeder',   label: 'Feeder Meter',     path: '/wfm/reports/approval/feeder' },
      { id: 'ar-dt',       label: 'DT Meter',         path: '/wfm/reports/approval/dt' },
      { id: 'ar-dtc',      label: 'DTC Meter',        path: '/wfm/reports/approval/dtc' },
      { id: 'ar-htc',      label: 'HTC Meter',        path: '/wfm/reports/approval/htc' },
    ],
  },
  {
    id: 'reject-report',   label: 'Reject Report',   icon: 'ti-circle-x',         path: '/wfm/reports/rejection',
    show: (r) => r.canSeeReports,
    children: [
      { id: 'rr-consumer', label: 'Consumer Meter',   path: '/wfm/reports/rejection/consumer' },
      { id: 'rr-feeder',   label: 'Feeder Meter',     path: '/wfm/reports/rejection/feeder' },
      { id: 'rr-dt',       label: 'DT Meter',         path: '/wfm/reports/rejection/dt' },
      { id: 'rr-dtc',      label: 'DTC Meter',        path: '/wfm/reports/rejection/dtc' },
      { id: 'rr-htc',      label: 'HTC Meter',        path: '/wfm/reports/rejection/htc' },
    ],
  },
  {
    id: 'utility-data',    label: 'Utility Data',    icon: 'ti-report-analytics', path: '/wfm/utility-data',
    show: (r) => r.canSeeUtilityData,
    children: [
      { id: 'ud-consumer',        label: 'Consumer Data',        path: '/wfm/utility-data/consumer' },
      { id: 'ud-feeder-consumer', label: 'Feeder Consumer Data', path: '/wfm/utility-data/feeder-consumer' },
      { id: 'ud-dt-consumer',     label: 'DT Consumer Data',     path: '/wfm/utility-data/dt-consumer' },
      { id: 'ud-audit-logs',      label: 'Audit Logs',           path: '/wfm/utility-data/audit-logs' },
    ],
  },
  {
    id: 'survey-data',     label: 'Survey Data',     icon: 'ti-clipboard-list',   path: '/wfm/survey-data',
    show: (r) => r.canSeeSurveyData,
    children: [
      { id: 'sd-consumer-survey', label: 'Consumer Survey', path: '/wfm/survey-data/consumer-survey' },
      { id: 'sd-feeder-survey',   label: 'Feeder Survey',   path: '/wfm/survey-data/feeder-survey' },
      { id: 'sd-dt-survey',       label: 'DT Survey',       path: '/wfm/survey-data/dt-survey' },
      { id: 'sd-dtc-survey',      label: 'DTC Survey',      path: '/wfm/survey-data/dtc-survey' },
      { id: 'sd-htc-survey',      label: 'HTC Survey',      path: '/wfm/survey-data/htc-survey' },
      { id: 'sd-audit-logs',      label: 'Audit Logs',      path: '/wfm/survey-data/audit-logs' },
    ],
  },
  {
    id: 'master-data',     label: 'Master Data',     icon: 'ti-database',         path: '/wfm/master',
    show: (r) => r.canSeeMasterData,
    children: [
      { id: 'md-zone',        label: 'Zone',         path: '/wfm/master/zone' },
      { id: 'md-circle',      label: 'Circle',       path: '/wfm/master/circle' },
      { id: 'md-division',    label: 'Division',     path: '/wfm/master/division' },
      { id: 'md-subdivision', label: 'Subdivision',  path: '/wfm/master/subdivision' },
      { id: 'md-substation',  label: 'Substation',   path: '/wfm/master/substation' },
      { id: 'md-feeder',      label: 'Feeder',       path: '/wfm/master/feeder' },
      { id: 'md-dt',          label: 'DT',           path: '/wfm/master/dt' },
    ],
  },
  {
    id: 'inventory',       label: 'Inventory',       icon: 'ti-tool',            path: '/wfm/inventory',
    show: (r) => r.canSeeInventory,
    children: [
      { id: 'inv-issue', label: 'Issue Meter', path: '/wfm/inventory/issue', show: (r) => r.canIssueMeter },
      { id: 'inv-store', label: 'Store',       path: '/wfm/inventory/store' },
    ],
  },
  { id: 'report-download', label: 'Report Download', icon: 'ti-download',        path: '/wfm/report-download',     children: null,
    show: (r) => r.canSeeReports },
];

export default function WfmSidebar() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const role      = useWfmRole();
  const visibleNav = NAV
    .filter(item => !item.show || item.show(role))
    .map(item => item.children
      ? { ...item, children: item.children.filter(c => !c.show || c.show(role)) }
      : item)
    .filter(item => !item.children || item.children.length > 0); // drop a parent left with zero visible children

  const [openMenus, setOpenMenus] = useState<any>(() =>
    NAV.reduce((acc, i) => { if (i.children) acc[i.id] = false; return acc; }, {})
  );

  const isActive = (path) =>
    path === '/wfm'
      ? location.pathname === '/wfm'
      : location.pathname === path || location.pathname.startsWith(path + '/');

  const isParentActive = (item) =>
    isActive(item.path) || (item.children?.some(c => isActive(c.path)) ?? false);

  // Auto-expand the section containing the current page ONLY when the route
  // first lands there — this used to be done by permanently OR-ing the open
  // state with "is this section active", which meant the dropdown could
  // never be manually closed while any of its pages was open (bug: clicking
  // to close did nothing, since `parentActive` kept forcing it back open on
  // every render). Now `openMenus` is the single source of truth for
  // open/closed; this effect only *sets* it open on navigation, it never
  // fights a user's subsequent close click.
  useEffect(() => {
    const activeParent = visibleNav.find(item => item.children && isParentActive(item));
    if (activeParent) {
      setOpenMenus(prev => prev[activeParent.id] ? prev : { ...prev, [activeParent.id]: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const toggleMenu = (id) => setOpenMenus(prev => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <div className="logo-icon" style={{ background: 'linear-gradient(135deg,#0d9488,#0f766e)' }}>
          <i className="ti ti-users" style={{ fontSize: 18 }}></i>
        </div>
        <div className="logo-text">WFM<small>Workforce Management</small></div>
      </div>

      <nav className="sidebar-nav">
        {visibleNav.map(item => {
          const parentActive = isParentActive(item);
          const isOpen = !!openMenus[item.id];
          return (
            <div key={item.id}>
              <button
                className={`nav-item ${parentActive ? 'active' : ''}`}
                onClick={() => item.children ? toggleMenu(item.id) : navigate(item.path)}
                aria-expanded={item.children ? isOpen : undefined}
              >
                <i className={`ti ${item.icon}`} />
                <span className="nav-label">{item.label}</span>
                {item.children && <i className={`ti ti-chevron-down nav-chevron ${isOpen ? 'open' : ''}`} />}
              </button>
              {item.children && isOpen && (
                <div className="sub-nav">
                  {item.children.map(child => (
                    <button
                      key={child.id}
                      className={`sub-nav-item ${isActive(child.path) ? 'active' : ''}`}
                      onClick={() => navigate(child.path)}
                    >
                      <i className="ti ti-circle" style={{ fontSize: 6 }} />
                      {child.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <div className="sys-status">
          <div className="sys-title">WFM Status</div>
          <div className="sys-row"><span><span className="sys-dot on" />API Server</span><span style={{ color:'#22c55e' }}>OK</span></div>
          <div className="sys-row"><span><span className="sys-dot on" />Database</span><span style={{ color:'#22c55e' }}>OK</span></div>
          <div className="sys-row"><span><span className="sys-dot on" />HES Link</span><span style={{ color:'#22c55e' }}>OK</span></div>
        </div>
      </div>
    </div>
  );
}
