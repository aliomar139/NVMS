import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationContext';
import NotificationDropdown from './NotificationDropdown';
import CommandPalette from './CommandPalette';
import SystemHealthDrawer from './SystemHealthDrawer';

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
  const notificationRef = useRef(null);
  const profileRef = useRef(null);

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
    <header className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 lg:px-10 py-3 bg-white dark:bg-background-dark sticky top-0 z-50">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-4 text-primary">
          <button
            onClick={toggleSidebar}
            className="flex items-center justify-center p-2 -ml-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Toggle sidebar"
          >
            <span className="material-symbols-outlined text-xl">menu</span>
          </button>
          <NavLink to="/dashboard" className="flex items-center gap-3 hover:opacity-80 transition-opacity duration-100">
            <div className="size-8 flex items-center justify-center bg-primary/10 rounded-lg">
              <span className="material-symbols-outlined">shield</span>
            </div>
            <h2 className="text-slate-900 dark:text-white text-lg font-bold leading-tight tracking-tight hidden sm:block">
              CyberGuard
            </h2>
          </NavLink>
        </div>

        <label className="hidden md:flex flex-col min-w-64 h-10">
          <div className="flex w-full flex-1 items-stretch rounded-lg h-full overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400 flex items-center justify-center pl-4 bg-slate-50 dark:bg-slate-900">
              <span className="material-symbols-outlined text-xl">search</span>
            </div>
            <input
              className="form-input flex w-full flex-1 border-none bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-0 placeholder:text-slate-500 text-sm"
              placeholder="Search anything... Ctrl+K"
              value={searchQuery}
              onFocus={() => setShowCommandPalette(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowCommandPalette(true);
              }}
            />
          </div>
        </label>
      </div>

      <div className="flex flex-1 justify-end gap-6 items-center">
        <div className="flex gap-2">
          <button
            onClick={() => setShowCommandPalette(true)}
            className="md:hidden flex items-center justify-center rounded-lg h-10 w-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            aria-label="Open command palette"
          >
            <span className="material-symbols-outlined">search</span>
          </button>

          <button
            onClick={() => setShowSystemHealth(true)}
            className="flex items-center justify-center rounded-lg h-10 w-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            aria-label="System health"
          >
            <span className="material-symbols-outlined">monitor_heart</span>
          </button>

          <button
            onClick={toggleDarkMode}
            className="flex items-center justify-center rounded-lg h-10 w-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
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
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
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
          <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 z-50 top-full">
            <div className="py-2 flex flex-col">
              <NavLink 
                to="/account" 
                onClick={() => setShowProfileMenu(false)}
                className="px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-3 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">person</span>
                Account
              </NavLink>
              <NavLink 
                to="/security" 
                onClick={() => setShowProfileMenu(false)}
                className="px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-3 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">security</span>
                Security
              </NavLink>
              <div className="h-px bg-slate-200 dark:bg-slate-700 my-1"></div>
              <div 
                className="px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-3 transition-colors cursor-pointer"
                onClick={() => {
                  setShowProfileMenu(false);
                  localStorage.removeItem('token');
                  localStorage.removeItem('user');
                  navigate('/login');
                }}
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                Logout
              </div>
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
