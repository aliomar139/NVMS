import React from 'react';
import { NavLink } from 'react-router-dom';

const Sidebar = () => {
  const menuItems = [
    { path: '/dashboard', icon: 'dashboard', label: 'Overview' },
    { path: '/policies', icon: 'gpp_maybe', label: 'Policy Management' },
    { path: '/scans', icon: 'security', label: 'Vulnerability Scans' },
    { path: '/reports', icon: 'description', label: 'Shift Reports' },
    { path: '/network', icon: 'public', label: 'Network Map' },
    { path: '/logs', icon: 'content_cut', label: 'Audit Logs' },
    { path: '/settings', icon: 'settings', label: 'Settings' }
  ];

  return (
    <aside className="w-64 border-r border-slate-200 dark:border-slate-800 p-6 flex flex-col gap-8 hidden lg:flex">
      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest px-3">
          Security Suite
        </h3>
        <nav className="flex flex-col gap-1 mt-2">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`
              }
            >
              <span className="material-symbols-outlined text-xl">{item.icon}</span>
              <span className={`text-sm font-medium`}>
                {item.label}
              </span>
            </NavLink>
          ))}
        </nav>
      </div>
    </aside>
  );
};

export default Sidebar;
