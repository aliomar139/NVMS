import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
const { canAccessFeature } = require('../shared/rbac');

const SIDEBAR_GROUP_STORAGE_KEY = 'sidebar_open_groups_v3';

const MENU_GROUPS = [
  {
    id: 'monitoring',
    label: 'Monitoring',
    items: [
      { path: '/dashboard', icon: 'dashboard', label: 'Overview', feature: 'dashboard' },
      { path: '/discovery', icon: 'wifi_tethering_error', label: 'Device Discovery', feature: 'deviceDiscovery' },
      { path: '/activity', icon: 'monitor_heart', label: 'Activity Center', feature: 'activityCenter' }
    ]
  },
  {
    id: 'assessment',
    label: 'Assessment',
    items: [
      { path: '/scans', icon: 'security', label: 'Vulnerability Scans', feature: 'scanConfiguration' },
      { path: '/findings', icon: 'bug_report', label: 'Findings Center', feature: 'findingsCenter' },
      { path: '/scans-history', icon: 'history', label: 'Scans History', feature: 'scansHistory' }
    ]
  },
  {
    id: 'governance',
    label: 'Governance',
    items: [
      { path: '/policies', icon: 'gpp_maybe', label: 'Policy Management', feature: 'policyView' },
      { path: '/logs', icon: 'content_cut', label: 'Audit Logs', feature: 'auditLogs' }
    ]
  },
  {
    id: 'reports',
    label: 'Reports',
    items: [
      { path: '/reports', icon: 'description', label: 'Submit Report', feature: 'shiftReports' },
      { path: '/reports-history', icon: 'history_edu', label: 'Reports History', feature: 'shiftReportsHistory' }
    ]
  },
  {
    id: 'administration',
    label: 'Administration',
    items: [
      { path: '/users', icon: 'group', label: 'User Management', feature: 'userManagement' },
      { path: '/toolchain', icon: 'construction', label: 'Toolchain & Labs', feature: 'toolchain' },
      { path: '/settings', icon: 'settings', label: 'Settings', feature: 'settingsProfile' }
    ]
  }
];

const Sidebar = ({ isOpen }) => {
  useLocation(); // re-render on route change so the active state stays in sync
  const { activeAssessmentScans, activeDiscoveryScans, activePortScans } = useScan();

  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const setupRequired = user.environment_setup_required === true && user.environment_setup_completed !== true;
  const activeAssessmentCount = (activeAssessmentScans || []).length;
  const activeDiscoveryCount = (activeDiscoveryScans || []).length + (activePortScans || []).length;

  // Badges: { value, tone }. Primary = live/info, amber = attention required.
  const itemBadges = {
    '/activity': activeDiscoveryCount ? { value: activeDiscoveryCount, tone: 'primary' } : null,
    '/scans': activeAssessmentCount ? { value: activeAssessmentCount, tone: 'primary' } : null,
    '/toolchain': setupRequired ? { value: 1, tone: 'amber' } : null
  };

  const filteredMenuGroups = useMemo(
    () => {
      const canViewItem = (item) => {
        if (setupRequired) {
          return item.path === '/toolchain';
        }
        if (item.path === '/toolchain' && setupRequired) return true;
        if (item.feature) {
          return canAccessFeature(user, item.feature);
        }
        return true;
      };

      return MENU_GROUPS
        .map((group) => ({ ...group, items: group.items.filter(canViewItem) }))
        .filter((group) => group.items.length > 0);
    },
    [setupRequired, user.role]
  );

  // Collapsible categories — default open, persisted across sessions.
  const [openGroups, setOpenGroups] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SIDEBAR_GROUP_STORAGE_KEY) || '{}');
    } catch (error) {
      return {};
    }
  });

  useEffect(() => {
    setOpenGroups((current) => {
      const next = { ...current };
      filteredMenuGroups.forEach((group) => {
        if (next[group.id] === undefined) next[group.id] = true; // default expanded
      });
      return next;
    });
  }, [filteredMenuGroups]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_GROUP_STORAGE_KEY, JSON.stringify(openGroups));
  }, [openGroups]);

  const toggleGroup = (groupId) =>
    setOpenGroups((current) => ({ ...current, [groupId]: !current[groupId] }));

  const renderBadge = (badge, compact = false) => {
    if (!badge || !badge.value) return null;
    const tone = badge.tone === 'amber' ? 'bg-amber-500 text-white' : 'bg-primary text-white';
    return (
      <span
        className={`${compact
          ? 'absolute right-1.5 top-1.5 min-w-4 h-4 text-[10px]'
          : 'ml-auto min-w-5 h-5 text-[11px]'} ${tone} inline-flex items-center justify-center rounded-full font-bold px-1 shrink-0`}
      >
        {badge.value > 9 ? '9+' : badge.value}
      </span>
    );
  };

  const renderItem = (item) => (
    <NavLink
      key={item.path}
      to={item.path}
      title={!isOpen ? item.label : undefined}
      className={({ isActive }) =>
        `relative flex items-center ${isOpen ? 'gap-3 px-3' : 'justify-center'} h-10 rounded-lg transition-colors duration-150 ${
          isActive
            ? 'bg-primary/10 text-primary font-semibold'
            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-800 dark:hover:text-slate-100'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && isOpen && (
            <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-primary" />
          )}
          <span className="material-symbols-outlined text-xl min-w-[24px] text-center">{item.icon}</span>
          {isOpen && <span className="text-sm whitespace-nowrap">{item.label}</span>}
          {isOpen && renderBadge(itemBadges[item.path])}
          {!isOpen && renderBadge(itemBadges[item.path], true)}
        </>
      )}
    </NavLink>
  );

  return (
    <aside
      className={`${isOpen ? 'w-64' : 'w-20'} h-full overflow-y-auto overscroll-contain border-r border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/30 py-5 hidden lg:flex flex-col transition-[width] duration-200 ease-out relative z-30`}
    >
      {/* setup-mode hint */}
      {setupRequired && isOpen && (
        <div className="mx-3 mb-4 rounded-lg border border-amber-200 dark:border-amber-500/25 bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5">
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px]">construction</span>
            Finish or skip setup
          </p>
        </div>
      )}

      <nav className="flex flex-col gap-5 px-3">
        {filteredMenuGroups.map((group, groupIndex) => {
          const groupOpen = openGroups[group.id] ?? true;

          return (
            <div key={group.id} className="flex flex-col gap-1">
              {/* section header: collapsible label when expanded, hairline divider when collapsed */}
              {isOpen ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={groupOpen}
                  className="flex items-center gap-1 px-2 mb-1 w-full text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                >
                  <span>{group.label}</span>
                  <span
                    className={`material-symbols-outlined text-[16px] ml-auto transition-transform duration-200 ${groupOpen ? '' : '-rotate-90'}`}
                  >
                    expand_more
                  </span>
                </button>
              ) : (
                groupIndex > 0 && <div className="mx-auto mb-1 h-px w-8 bg-slate-200 dark:bg-slate-800" />
              )}

              {/* items — collapse only applies to the expanded sidebar; the icon rail always shows them */}
              {isOpen ? (
                <div
                  className={`grid transition-[grid-template-rows] duration-200 ease-out ${groupOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                >
                  <div className="overflow-hidden">
                    <div className="flex flex-col gap-1">
                      {group.items.map(renderItem)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-1">{group.items.map(renderItem)}</div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
};

export default Sidebar;
