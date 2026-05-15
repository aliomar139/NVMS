import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useScan } from '../context/ScanContext';

const SIDEBAR_GROUP_STORAGE_KEY = 'sidebar_open_groups';

const MENU_GROUPS = [
  {
    id: 'monitoring',
    label: 'Monitoring',
    icon: 'monitoring',
    items: [
      { path: '/dashboard', icon: 'dashboard', label: 'Overview' },
      { path: '/network', icon: 'public', label: 'Network Map' },
      { path: '/discovery', icon: 'wifi_tethering_error', label: 'Device Discovery' },
      { path: '/activity', icon: 'monitor_heart', label: 'Activity Center' }
    ]
  },
  {
    id: 'assessment',
    label: 'Assessment',
    icon: 'security',
    items: [
      { path: '/scans', icon: 'security', label: 'Vulnerability Scans' },
      { path: '/findings', icon: 'bug_report', label: 'Findings Center' },
      { path: '/scans-history', icon: 'history', label: 'Scans History' }
    ]
  },
  {
    id: 'governance',
    label: 'Governance',
    icon: 'gpp_maybe',
    items: [
      { path: '/policies', icon: 'gpp_maybe', label: 'Policy Management' },
      { path: '/logs', icon: 'content_cut', label: 'Audit Logs' }
    ]
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: 'assignment',
    items: [
      { path: '/reports', icon: 'description', label: 'Submit Report' },
      { path: '/reports-history', icon: 'history_edu', label: 'Reports History' }
    ]
  },
  {
    id: 'administration',
    label: 'Administration',
    icon: 'admin_panel_settings',
    items: [
      { path: '/users', icon: 'group', label: 'User Management' },
      { path: '/toolchain', icon: 'construction', label: 'Toolchain & Labs' },
      { path: '/settings', icon: 'settings', label: 'Settings' }
    ]
  }
];

const Sidebar = ({ isOpen }) => {
  const location = useLocation();
  const { activeScans } = useScan();

  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const setupRequired = user.environment_setup_required === true && user.environment_setup_completed !== true;
  const activeScanCount = (activeScans || []).length;
  const groupBadges = {
    assessment: activeScanCount,
    administration: setupRequired ? 1 : 0
  };
  const itemBadges = {
    '/scans': activeScanCount,
    '/toolchain': setupRequired ? 1 : 0
  };
  const filteredMenuGroups = useMemo(
    () => {
      const canViewItem = (item) => {
        if (setupRequired) {
          return item.path === '/toolchain';
        }

        if (user.role !== 'admin') {
          return item.path !== '/policies' && item.path !== '/users';
        }

        return true;
      };

      return MENU_GROUPS
        .map((group) => ({ ...group, items: group.items.filter(canViewItem) }))
        .filter((group) => group.items.length > 0);
    },
    [setupRequired, user.role]
  );
  const activeGroupId = filteredMenuGroups.find((group) =>
    group.items.some((item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`))
  )?.id;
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
        if (next[group.id] === undefined) {
          next[group.id] = setupRequired || group.id === activeGroupId;
        }
      });

      if (activeGroupId) {
        next[activeGroupId] = true;
      }

      return next;
    });
  }, [activeGroupId, filteredMenuGroups, setupRequired]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_GROUP_STORAGE_KEY, JSON.stringify(openGroups));
  }, [openGroups]);

  const toggleGroup = (groupId) => {
    setOpenGroups((current) => ({ ...current, [groupId]: !current[groupId] }));
  };
  const renderBadge = (value, compact = false, className = '') => {
    if (!value) {
      return null;
    }

    return (
      <span className={`${compact ? 'absolute right-2 top-1.5 min-w-4 h-4 text-[10px]' : 'min-w-5 h-5 text-[11px]'} ${className} inline-flex items-center justify-center rounded-full bg-amber-500 text-white font-black px-1 shrink-0`}>
        {value > 9 ? '9+' : value}
      </span>
    );
  };

  return (
    <aside className={`${isOpen ? 'w-64 overflow-y-auto' : 'w-20 overflow-visible'} h-full overscroll-contain border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-8 hidden lg:flex transition-[width] duration-150 ease-out relative z-30`}>
      <div className="flex flex-col gap-2">
        <h3 className={`text-xs font-bold text-slate-400 uppercase tracking-widest transition-opacity duration-100 ${isOpen ? 'opacity-100 px-3' : 'opacity-0 h-0 overflow-hidden'}`}>
          {setupRequired ? 'First Use Setup' : 'Security Suite'}
        </h3>
        <nav className="flex flex-col gap-2 mt-2">
          {filteredMenuGroups.map((group) => {
            const isGroupOpen = openGroups[group.id] ?? (setupRequired || group.id === activeGroupId);
            const hasActiveItem = group.id === activeGroupId;
            const groupBadge = groupBadges[group.id] || 0;

            return (
              <div key={group.id} className="relative flex flex-col gap-1 group/sidebar-section">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  title={!isOpen ? group.label : undefined}
                  aria-expanded={isGroupOpen}
                  className={`relative flex items-center ${isOpen ? 'gap-3 px-3' : 'justify-center'} py-2 rounded-lg transition-colors duration-100 ${
                    hasActiveItem
                      ? 'bg-primary/5 text-primary'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="material-symbols-outlined text-xl min-w-[24px] text-center">{group.icon}</span>
                  <span className={`text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-opacity duration-100 ${isOpen ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'}`}>
                    {group.label}
                  </span>
                  {isOpen && renderBadge(groupBadge, false, 'ml-auto')}
                  <span className={`material-symbols-outlined text-lg transition-transform duration-100 ${isOpen ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'} ${groupBadge ? '' : 'ml-auto'} ${isGroupOpen ? 'rotate-180' : ''}`}>
                    expand_more
                  </span>
                  {!isOpen && renderBadge(groupBadge, true)}
                </button>

                {!isOpen && (
                  <div className="pointer-events-none invisible absolute left-full top-0 z-50 ml-3 w-64 translate-x-1 opacity-0 transition-opacity duration-100 group-hover/sidebar-section:visible group-hover/sidebar-section:pointer-events-auto group-hover/sidebar-section:opacity-100 group-focus-within/sidebar-section:visible group-focus-within/sidebar-section:pointer-events-auto group-focus-within/sidebar-section:opacity-100">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2">
                      <div className="flex items-center gap-2 px-3 py-2 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <span className="material-symbols-outlined text-[18px] text-primary">{group.icon}</span>
                        {group.label}
                        {renderBadge(groupBadge, false, 'ml-auto')}
                      </div>
                      <div className="flex flex-col gap-1">
                        {group.items.map((item) => (
                          <NavLink
                            key={item.path}
                            to={item.path}
                            className={({ isActive }) =>
                              `flex items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
                                isActive
                                  ? 'bg-primary/10 text-primary'
                                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`
                            }
                          >
                            <span className="material-symbols-outlined text-xl min-w-[24px] text-center">{item.icon}</span>
                            <span className="text-sm font-semibold">{item.label}</span>
                            {renderBadge(itemBadges[item.path] || 0, false, 'ml-auto')}
                          </NavLink>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {isOpen && (
                <div className={`${isGroupOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'} grid transition-[grid-template-rows] duration-150 ease-out`}>
                  <div className="overflow-hidden">
                    <div className={`flex flex-col gap-1 ${isOpen ? 'pl-4' : ''}`}>
                      {group.items.map((item) => (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          title={!isOpen ? item.label : undefined}
                          className={({ isActive }) =>
                            `flex items-center ${isOpen ? 'gap-3 px-3' : 'justify-center'} py-2 rounded-lg transition-colors duration-100 ${
                              isActive
                                ? 'bg-primary/10 text-primary'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`
                          }
                        >
                          <span className="material-symbols-outlined text-xl min-w-[24px] text-center">{item.icon}</span>
                          <span className={`text-sm font-medium whitespace-nowrap transition-opacity duration-100 ${isOpen ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'}`}>
                            {item.label}
                          </span>
                          {renderBadge(itemBadges[item.path] || 0, false, 'ml-auto')}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>
    </aside>
  );
};

export default Sidebar;
