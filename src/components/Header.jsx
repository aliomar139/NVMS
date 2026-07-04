import React, { useState, useEffect, useRef, useMemo } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationContext';
import NotificationDropdown from './NotificationDropdown';
import CommandPalette from './CommandPalette';
import SystemHealthDrawer from './SystemHealthDrawer';

// Lightweight page suggestions for the inline header search. Deep search across
// devices / findings / scans lives in the full command palette (Ctrl+K).
const QUICK_LINKS = [
  { icon: 'dashboard', label: 'Dashboard', path: '/dashboard' },
  { icon: 'public', label: 'Network Map', path: '/network' },
  { icon: 'wifi_tethering_error', label: 'Device Discovery', path: '/discovery' },
  { icon: 'security', label: 'Vulnerability Scans', path: '/scans' },
  { icon: 'bug_report', label: 'Findings Center', path: '/findings' },
  { icon: 'history', label: 'Scans History', path: '/scans-history' },
  { icon: 'gpp_maybe', label: 'Policy Management', path: '/policies', adminOnly: true },
  { icon: 'content_cut', label: 'Audit Logs', path: '/logs' },
  { icon: 'description', label: 'Submit Report', path: '/reports' },
  { icon: 'history_edu', label: 'Reports History', path: '/reports-history' },
  { icon: 'group', label: 'User Management', path: '/users', adminOnly: true },
  { icon: 'construction', label: 'Toolchain & Labs', path: '/toolchain' },
  { icon: 'monitor_heart', label: 'Activity Center', path: '/activity' },
  { icon: 'settings', label: 'Settings', path: '/settings' }
];

const Header = ({ toggleSidebar }) => {
  const navigate = useNavigate();
  const { darkMode, toggleDarkMode } = useTheme();
  const { unreadCount, requestPermission } = useNotifications();
  const [searchQuery, setSearchQuery] = useState('');
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || '{}'));
  const [showNotifications, setShowNotifications] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showSystemHealth, setShowSystemHealth] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showSearchMenu, setShowSearchMenu] = useState(false);
  const notificationRef = useRef(null);
  const profileRef = useRef(null);
  const searchRef = useRef(null);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const links = QUICK_LINKS.filter((l) => !l.adminOnly || user.role === 'admin');
    if (!q) return links.slice(0, 6);
    return links.filter((l) => l.label.toLowerCase().includes(q)).slice(0, 6);
  }, [searchQuery, user.role]);

  const goSearch = (path) => {
    setShowSearchMenu(false);
    setSearchQuery('');
    navigate(path);
  };

  useEffect(() => {
    const handleUserUpdate = () => {
      setUser(JSON.parse(localStorage.getItem('user') || '{}'));
    };

    window.addEventListener('userUpdated', handleUserUpdate);
    return () => window.removeEventListener('userUpdated', handleUserUpdate);
  }, []);

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setShowCommandPalette(true);
      }
    };

    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setShowSearchMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationClick = () => {
    setShowNotifications(!showNotifications);
    if (!showNotifications) {
      requestPermission(); // Request browser notification permission on first interaction
    }
  };

  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-slate-200/70 dark:border-slate-800/70 px-4 sm:px-6 lg:px-8 py-3 bg-white/70 dark:bg-background-dark/70 backdrop-blur-md sticky top-0 z-50">
      <div className="flex items-center gap-2 sm:gap-4 shrink-0 justify-self-start">
        <button
          onClick={toggleSidebar}
          className="flex items-center justify-center h-10 w-10 -ml-1 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
          aria-label="Toggle sidebar"
        >
          <span className="material-symbols-outlined text-xl">menu</span>
        </button>
        <NavLink to="/dashboard" className="flex items-center gap-2.5 hover:opacity-90 transition-opacity duration-150">
          <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shadow-sm shadow-primary/30 shrink-0">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 48 48" aria-hidden="true">
              <path d="M36.7273 44C33.9891 44 31.6043 39.8386 30.3636 33.69C29.123 39.8386 26.7382 44 24 44C21.2618 44 18.877 39.8386 17.6364 33.69C16.3957 39.8386 14.0109 44 11.2727 44C7.25611 44 4 35.0457 4 24C4 12.9543 7.25611 4 11.2727 4C14.0109 4 16.3957 8.16144 17.6364 14.31C18.877 8.16144 21.2618 4 24 4C26.7382 4 29.123 8.16144 30.3636 14.31C31.6043 8.16144 33.9891 4 36.7273 4C40.7439 4 44 12.9543 44 24C44 35.0457 40.7439 44 36.7273 44Z" />
            </svg>
          </div>
          <span className="text-slate-900 dark:text-white text-base font-bold leading-none tracking-tight hidden sm:block">
            CyberGuard
          </span>
        </NavLink>
      </div>

      {/* search — centered combobox with inline page suggestions */}
      <div ref={searchRef} className="relative hidden md:block w-64 lg:w-80 justify-self-center">
        <label className="flex items-center h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary transition-all pl-3 pr-2 cursor-text">
          <span className="material-symbols-outlined text-[20px] text-slate-400 dark:text-slate-500">search</span>
          <input
            className="flex-1 min-w-0 border-none bg-transparent outline-none focus:ring-0 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-2"
            placeholder="Search…"
            value={searchQuery}
            onFocus={() => setShowSearchMenu(true)}
            onChange={(e) => { setSearchQuery(e.target.value); setShowSearchMenu(true); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchResults[0]) { e.preventDefault(); goSearch(searchResults[0].path); }
              else if (e.key === 'Escape') { setShowSearchMenu(false); e.currentTarget.blur(); }
            }}
          />
          <kbd className="hidden lg:inline-flex items-center rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-400 dark:text-slate-500">
            Ctrl K
          </kbd>
        </label>

        {showSearchMenu && (
          <div className="absolute left-0 right-0 top-full mt-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl shadow-slate-900/10 overflow-hidden z-50">
            <p className="px-3 pt-3 pb-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
              {searchQuery.trim() ? 'Pages' : 'Quick navigation'}
            </p>
            <div className="max-h-80 overflow-y-auto p-1.5 pt-0">
              {searchResults.length > 0 ? (
                searchResults.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => goSearch(item.path)}
                    className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px] text-slate-400 dark:text-slate-500">{item.icon}</span>
                    <span className="text-sm font-medium">{item.label}</span>
                  </button>
                ))
              ) : (
                <p className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                  No pages match “{searchQuery.trim()}”.
                </p>
              )}
            </div>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setShowSearchMenu(false); setShowCommandPalette(true); }}
              className="w-full flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 px-3 py-2.5 text-xs font-semibold text-primary hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">manage_search</span>
              Search everything (devices, findings, scans)…
            </button>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 items-center shrink-0 justify-self-end">
        <div className="flex gap-1.5">
          <button
            onClick={() => setShowCommandPalette(true)}
            className="md:hidden flex items-center justify-center rounded-lg h-10 w-10 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            aria-label="Open command palette"
          >
            <span className="material-symbols-outlined">search</span>
          </button>

          <button
            onClick={() => setShowSystemHealth(true)}
            className="flex items-center justify-center rounded-lg h-10 w-10 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            aria-label="System health"
          >
            <span className="material-symbols-outlined">monitor_heart</span>
          </button>

          <button
            onClick={toggleDarkMode}
            className="flex items-center justify-center rounded-lg h-10 w-10 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            aria-label="Toggle theme"
          >
            <span className="material-symbols-outlined">
              {darkMode ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
          
          <div className="relative" ref={notificationRef}>
            <button
              onClick={handleNotificationClick}
              className={`flex items-center justify-center rounded-lg h-10 w-10 transition-colors relative ${
                showNotifications 
                  ? 'bg-primary/10 text-primary' 
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              aria-label="Notifications"
            >
              <span className="material-symbols-outlined">notifications</span>
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2.5 flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500 border-2 border-white dark:border-background-dark"></span>
                </span>
              )}
            </button>
            
            {showNotifications && (
              <NotificationDropdown onClose={() => setShowNotifications(false)} />
            )}
          </div>
        </div>

        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setShowProfileMenu((open) => !open)}
            aria-expanded={showProfileMenu}
            aria-label="Profile menu"
            className={`bg-primary/20 rounded-full size-10 border-2 border-primary flex items-center justify-center text-primary font-bold overflow-hidden cursor-pointer transition-colors duration-100 ${showProfileMenu ? 'ring-4 ring-primary/10' : ''}`}
          >
            {user.avatar ? (
              <img src={user.avatar} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <span className="material-symbols-outlined">account_circle</span>
            )}
          </button>
          
          {showProfileMenu && (
          <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl shadow-slate-900/10 z-50 top-full overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user.name || 'Signed in'}</p>
              {user.email && <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>}
            </div>
            <div className="p-1.5 flex flex-col">
              <NavLink
                to="/account"
                onClick={() => setShowProfileMenu(false)}
                className="rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">person</span>
                Account
              </NavLink>
              <NavLink
                to="/security"
                onClick={() => setShowProfileMenu(false)}
                className="rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-3 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">security</span>
                Security
              </NavLink>
              <div className="h-px bg-slate-100 dark:bg-slate-800 my-1"></div>
              <button
                type="button"
                className="rounded-lg px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-3 transition-colors text-left w-full"
                onClick={() => {
                  setShowProfileMenu(false);
                  localStorage.removeItem('token');
                  localStorage.removeItem('user');
                  navigate('/login');
                }}
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                Logout
              </button>
            </div>
          </div>
          )}
        </div>
      </div>
      <CommandPalette
        open={showCommandPalette}
        onClose={() => {
          setShowCommandPalette(false);
          setSearchQuery('');
        }}
      />
      <SystemHealthDrawer open={showSystemHealth} onClose={() => setShowSystemHealth(false)} />
    </header>
  );
};

export default Header;
