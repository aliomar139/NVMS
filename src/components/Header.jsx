import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';

const Header = () => {
  const { darkMode, toggleDarkMode } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');

  const navItems = [
    { path: '/dashboard', label: 'Dashboard' },
    { path: '/policies', label: 'Policies' },
    { path: '/scans', label: 'Scans' },
    { path: '/reports', label: 'Reports' },
    { path: '/settings', label: 'Settings' }
  ];

  return (
    <header className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 lg:px-10 py-3 bg-white dark:bg-background-dark sticky top-0 z-50">
      <div className="flex items-center gap-8">
        <div className="flex items-center gap-3 text-primary">
          <div className="size-8 flex items-center justify-center bg-primary/10 rounded-lg">
            <span className="material-symbols-outlined">shield</span>
          </div>
          <h2 className="text-slate-900 dark:text-white text-lg font-bold leading-tight tracking-tight">
            CyberGuard
          </h2>
        </div>

        <label className="hidden md:flex flex-col min-w-64 h-10">
          <div className="flex w-full flex-1 items-stretch rounded-lg h-full overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400 flex items-center justify-center pl-4 bg-slate-50 dark:bg-slate-900">
              <span className="material-symbols-outlined text-xl">search</span>
            </div>
            <input
              className="form-input flex w-full flex-1 border-none bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-0 placeholder:text-slate-500 text-sm"
              placeholder="Search devices or logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </label>
      </div>

      <div className="flex flex-1 justify-end gap-6 items-center">
        <nav className="hidden lg:flex items-center gap-8">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-primary border-b-2 border-primary py-1'
                    : 'text-slate-600 dark:text-slate-400 hover:text-primary dark:hover:text-primary'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex gap-2">
          <button
            onClick={toggleDarkMode}
            className="flex items-center justify-center rounded-lg h-10 w-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            aria-label="Toggle theme"
          >
            <span className="material-symbols-outlined">
              {darkMode ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
          <button
            className="flex items-center justify-center rounded-lg h-10 w-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            aria-label="Notifications"
          >
            <span className="material-symbols-outlined">notifications</span>
          </button>
        </div>

        <div className="bg-primary/20 rounded-full size-10 border-2 border-primary flex items-center justify-center text-primary font-bold overflow-hidden">
          <span className="material-symbols-outlined">account_circle</span>
        </div>
      </div>
    </header>
  );
};

export default Header;
