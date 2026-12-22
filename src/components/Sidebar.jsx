import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
import SystemStatus from './SystemStatus';
const { canAccessFeature } = require('../shared/rbac');

const SIDEBAR_GROUP_STORAGE_KEY = 'sidebar_open_groups_v3';

const MENU_GROUPS = [
  {
    id: 'monitoring',
    label: 'Monitoring',
    items: [
      { path: '/dashboard', icon: 'dashboard', label: 'Overview', feature: 'dashboard' },
      { path: '/discovery', icon: 'wifi_tethering_error', label: 'Device discovery', feature: 'deviceDiscovery' },
      { path: '/activity', icon: 'monitor_heart', label: 'Activity center', feature: 'activityCenter' }
    ]
  },
  {
    id: 'assessment',
    label: 'Assessment',
    items: [
      { path: '/scans', icon: 'security', label: 'Vulnerability scans', feature: 'scanConfiguration' },
      { path: '/findings', icon: 'bug_report', label: 'Findings center', feature: 'findingsCenter' },
      { path: '/scans-history', icon: 'history', label: 'Scans history', feature: 'scansHistory' }
    ]
  },
  {
    id: 'governance',
    label: 'Governance',
    items: [
      { path: '/policies', icon: 'gpp_maybe', label: 'Policy management', feature: 'policyView' },
      { path: '/logs', icon: 'receipt_long', label: 'Audit logs', feature: 'auditLogs' }
    ]
  },
  {
    id: 'reports',
    label: 'Reports',
    items: [
      { path: '/reports', icon: 'description', label: 'Submit report', feature: 'shiftReports' },
      { path: '/reports-history', icon: 'history_edu', label: 'Reports history', feature: 'shiftReportsHistory' }
    ]
  },
  {
    id: 'administration',
    label: 'Administration',
    items: [
      { path: '/users', icon: 'group', label: 'User management', feature: 'userManagement' },
      { path: '/toolchain', icon: 'construction', label: 'Toolchain & labs', feature: 'toolchain' },
      { path: '/settings', icon: 'settings', label: 'Settings', feature: 'settingsProfile' }
    ]
  }
];

const Sidebar = ({ isOpen: isExpanded, isMenuOpen, onCloseMenu }) => {
  const isOpen = isExpanded || isMenuOpen; // the small-screen drawer always shows labels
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
          ? 'absolute right-1.5 top-1.5 min-w-4 h-4 text-xs'
          : 'ml-auto min-w-5 h-5 text-xs'} ${tone} inline-flex items-center justify-center rounded-full font-bold px-1 shrink-0`}
      >
        {badge.value > 9 ? '9+' : badge.value}
      </span>
    );
  };

  const renderItem = (item) => (
    <NavLink
      key={item.path}
      to={item.path}
      onClick={onCloseMenu}
      title={!isOpen ? item.label : undefined}
      aria-label={!isOpen ? item.label : undefined}
      className={({ isActive }) =>
        `relative flex items-center ${isOpen ? 'gap-2.5 px-2.5' : 'justify-center'} h-11 lg:h-9 rounded-lg text-sm transition-colors duration-150 ${
          isActive
            ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-900 dark:text-white font-medium'
            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`material-symbols-outlined text-[18px] w-5 text-center ${isActive ? 'text-primary' : ''}`}>{item.icon}</span>
          {isOpen && <span className="whitespace-nowrap">{item.label}</span>}
          {renderBadge(itemBadges[item.path], !isOpen)}
        </>
      )}
    </NavLink>
  );

  return (
    <>
      {isMenuOpen && (
        <div className="fixed inset-0 top-14 z-30 bg-slate-950/50 lg:hidden" onClick={onCloseMenu} aria-hidden="true" />
      )}
      <aside
        id="main-navigation"
        className={`${isMenuOpen ? 'fixed bottom-0 left-0 top-14 z-40 flex w-72 animate-fade-in' : 'hidden'} lg:static lg:z-30 lg:flex lg:h-full lg:animate-none ${isExpanded ? 'lg:w-60' : 'lg:w-16'} flex-col overflow-y-auto overscroll-contain border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-4`}
      >
        {setupRequired && isOpen && (
          <p className="mx-3 mb-4 rounded-lg border border-amber-200 dark:border-amber-500/25 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">
            Finish or skip setup
          </p>
        )}

        <nav aria-label="Main" className="flex flex-1 flex-col gap-4 px-3">
          {filteredMenuGroups.map((group, groupIndex) => {
            const groupOpen = openGroups[group.id] ?? true;

            return (
              <div key={group.id}>
                {isOpen ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={groupOpen}
                    className="mb-1 flex h-6 w-full items-center rounded px-2.5 text-xs text-slate-500 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                  >
                    {group.label}
                    <span className={`material-symbols-outlined ml-auto text-[16px] transition-transform duration-150 ${groupOpen ? '' : '-rotate-90'}`}>
                      expand_more
                    </span>
                  </button>
                ) : (
                  groupIndex > 0 && <div className="mx-auto mb-3 h-px w-6 bg-slate-200 dark:bg-slate-800" />
                )}
                {(groupOpen || !isOpen) && <div className="flex flex-col gap-0.5">{group.items.map(renderItem)}</div>}
              </div>
            );
          })}
        </nav>

        {isOpen && <SystemStatus />}
      </aside>
    </>
  );
};

export default Sidebar;
