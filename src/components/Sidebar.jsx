import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

const MENU_GROUPS = [
  {
    id: 'monitoring',
    label: 'Monitoring',
    icon: 'monitoring',
    items: [
      { path: '/dashboard', icon: 'dashboard', label: 'Overview' },
      { path: '/network', icon: 'public', label: 'Network Map' },
      { path: '/discovery', icon: 'wifi_tethering_error', label: 'Device Discovery' }
    ]
  },
  {
    id: 'assessment',
    label: 'Assessment',
    icon: 'security',
    items: [
      { path: '/scans', icon: 'security', label: 'Vulnerability Scans' },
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

  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const setupRequired = user.environment_setup_required === true && user.environment_setup_completed !== true;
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
  const [openGroups, setOpenGroups] = useState({});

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

  const toggleGroup = (groupId) => {
    setOpenGroups((current) => ({ ...current, [groupId]: !current[groupId] }));
  };

  return (
    <aside className={`${isOpen ? 'w-64' : 'w-20'} h-full overflow-y-auto overscroll-contain border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-8 hidden lg:flex transition-all duration-300 ease-in-out`}>
      <div className="flex flex-col gap-2">
        <h3 className={`text-xs font-bold text-slate-400 uppercase tracking-widest transition-all duration-300 ${isOpen ? 'opacity-100 px-3' : 'opacity-0 h-0 overflow-hidden'}`}>
          {setupRequired ? 'First Use Setup' : 'Security Suite'}
        </h3>
        <nav className="flex flex-col gap-2 mt-2">
          {filteredMenuGroups.map((group) => {
            const isGroupOpen = openGroups[group.id] ?? (setupRequired || group.id === activeGroupId);
            const hasActiveItem = group.id === activeGroupId;

            return (
              <div key={group.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  title={!isOpen ? group.label : undefined}
                  aria-expanded={isGroupOpen}
                  className={`flex items-center ${isOpen ? 'gap-3 px-3' : 'justify-center'} py-2 rounded-lg transition-all duration-300 ${
                    hasActiveItem
                      ? 'bg-primary/5 text-primary'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="material-symbols-outlined text-xl min-w-[24px] text-center">{group.icon}</span>
                  <span className={`text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all duration-300 ${isOpen ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'}`}>
                    {group.label}
                  </span>
                  <span className={`material-symbols-outlined ml-auto text-lg transition-all duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'} ${isGroupOpen ? 'rotate-180' : ''}`}>
                    expand_more
                  </span>
                </button>

                <div className={`${isGroupOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'} grid transition-all duration-300 ease-in-out`}>
                  <div className="overflow-hidden">
                    <div className={`flex flex-col gap-1 ${isOpen ? 'pl-4' : ''}`}>
                      {group.items.map((item) => (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          title={!isOpen ? item.label : undefined}
                          className={({ isActive }) =>
                            `flex items-center ${isOpen ? 'gap-3 px-3' : 'justify-center'} py-2 rounded-lg transition-all duration-300 ${
                              isActive
                                ? 'bg-primary/10 text-primary'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`
                          }
                        >
                          <span className="material-symbols-outlined text-xl min-w-[24px] text-center">{item.icon}</span>
                          <span className={`text-sm font-medium whitespace-nowrap transition-all duration-300 ${isOpen ? 'opacity-100 w-auto' : 'opacity-0 w-0 overflow-hidden'}`}>
                            {item.label}
                          </span>
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </nav>
      </div>
    </aside>
  );
};

export default Sidebar;
