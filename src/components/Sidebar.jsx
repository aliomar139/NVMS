import React from 'react';
import { NavLink } from 'react-router-dom';

const Sidebar = ({ isOpen }) => {
  const menuItems = [
    { path: '/dashboard', icon: 'dashboard', label: 'Overview' },
    { path: '/discovery', icon: 'wifi_tethering_error', label: 'Device Discovery' },
    { path: '/scans', icon: 'security', label: 'Vulnerability Scans' },
    { path: '/scans-history', icon: 'history', label: 'Scans History' },
    { path: '/policies', icon: 'gpp_maybe', label: 'Policy Management' },
    { path: '/users', icon: 'group', label: 'User Management' },
    { path: '/reports', icon: 'description', label: 'Submit Report' },
    { path: '/reports-history', icon: 'history_edu', label: 'Reports History' },
    { path: '/network', icon: 'public', label: 'Network Map' },
    { path: '/logs', icon: 'content_cut', label: 'Audit Logs' },
    { path: '/toolchain', icon: 'construction', label: 'Toolchain & Labs' },
    { path: '/settings', icon: 'settings', label: 'Settings' }
  ];

  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const setupRequired = user.environment_setup_required === true && user.environment_setup_completed !== true;
  const filteredMenuItems = setupRequired
    ? menuItems.filter(item => item.path === '/toolchain')
    : user.role === 'admin' 
    ? menuItems 
    : menuItems.filter(item => item.path !== '/policies' && item.path !== '/users');

  return (
    <aside className={`${isOpen ? 'w-64' : 'w-20'} h-full overflow-y-auto overscroll-contain border-r border-slate-200 dark:border-slate-800 p-6 flex flex-col gap-8 hidden lg:flex transition-all duration-300 ease-in-out`}>
      <div className="flex flex-col gap-2">
        <h3 className={`text-xs font-bold text-slate-400 uppercase tracking-widest transition-all duration-300 ${isOpen ? 'opacity-100 px-3' : 'opacity-0 h-0 overflow-hidden'}`}>
          {setupRequired ? 'First Use Setup' : 'Security Suite'}
        </h3>
        <nav className="flex flex-col gap-1 mt-2">
          {filteredMenuItems.map((item) => (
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
        </nav>
      </div>
    </aside>
  );
};

export default Sidebar;
