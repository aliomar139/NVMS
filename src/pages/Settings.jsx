import React, { useState, useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
const { canAccessFeature } = require('../shared/rbac');

const InputField = ({ label, helper, children }) => (
  <div className="flex flex-col gap-1.5 mb-5 last:mb-0">
    <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 ml-1">{label}</label>
    {children}
    {helper && <p className="text-xs text-slate-500 ml-1 mt-0.5">{helper}</p>}
  </div>
);

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const CustomToggle = ({ checked, onChange, label, description }) => (
  <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60">
    <div className="flex flex-col pr-4">
      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</span>
      {description && <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{description}</span>}
    </div>
    <button 
      onClick={onChange}
      className={`w-12 h-6 rounded-full transition-colors relative flex-shrink-0 ${checked ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'}`}
    >
      <div className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform shadow-sm ${checked ? 'translate-x-6' : ''}`} />
    </button>
  </div>
);

const formatSessionDate = (value) => {
  if (!value) return 'First session';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

/**
 * Settings Component for CyberGuard Dashboard
 * Completely redesigned with a sidebar layout and working backend integration.
 */
const Settings = () => {
  const { darkMode, toggleDarkMode } = useTheme();
  const { showToast } = useToast();
  
  const [activeTab, setActiveTab] = useState('profile');
  const [user, setUser] = useState({ id: '', name: 'Loading...', email: '', role: 'user', notificationPreferences: {} });

  // --- Form States ---
  const [scanSettings, setScanSettings] = useState({
    defaultScanType: 'Quick',
    targetRange: '192.168.0.0/24',
    timeout: 30,
    maxConcurrentScans: 5
  });

  const [generalSettings, setGeneralSettings] = useState({
    systemName: 'CyberGuard Enterprise',
    organizationName: 'Academic University'
  });

  const [notificationPrefs, setNotificationPrefs] = useState({
    emailNotificationsEnabled: true,
    emailOnSuccess: true,
    emailOnFailure: true,
    emailOnCriticalVuln: true
  });

  const [systemConfig, setSystemConfig] = useState({
    smtp: { host: '', port: 587, secure: false, user: '', password: '', enabled: false },
    dataRetention: { scanHistoryDays: 0 }
  });

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef(null);
  const isAdmin = user.role === 'admin';

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    if (storedUser.email) {
      setUser(storedUser);
      if (storedUser.notificationPreferences) {
        setNotificationPrefs({
          emailNotificationsEnabled: storedUser.notificationPreferences.emailNotificationsEnabled ?? true,
          emailOnSuccess: storedUser.notificationPreferences.emailOnSuccess ?? true,
          emailOnFailure: storedUser.notificationPreferences.emailOnFailure ?? true,
          emailOnCriticalVuln: storedUser.notificationPreferences.emailOnCriticalVuln ?? true,
        });
      }
    }

    const fetchSystemConfig = async () => {
      try {
        const res = await fetch('http://localhost:5000/api/data/system/config');
        if (res.ok) {
          const config = await res.json();
          setSystemConfig({
             smtp: config.smtp || { host: '', port: 587, secure: false, user: '', password: '', enabled: false },
             dataRetention: config.dataRetention || { scanHistoryDays: 0 }
          });
          if (config.general) {
            setGeneralSettings({
              systemName: config.general.systemName ?? 'CyberGuard Enterprise',
              organizationName: config.general.organizationName ?? 'Academic University'
            });
          }
          if (config.scanPreferences) {
            setScanSettings(prev => ({
              ...prev,
              ...config.scanPreferences
            }));
          }
        }
      } catch (err) {
        console.error('Failed to load system config', err);
      }
    };

    const fetchNotificationPrefs = async () => {
      const userId = storedUser.id || storedUser._id;
      if (!userId) return;
      try {
        const res = await fetch(`http://localhost:5000/api/auth/users/${userId}/preferences`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.notificationPreferences) {
          setNotificationPrefs({
            emailNotificationsEnabled: data.notificationPreferences.emailNotificationsEnabled ?? true,
            emailOnSuccess: data.notificationPreferences.emailOnSuccess ?? true,
            emailOnFailure: data.notificationPreferences.emailOnFailure ?? true,
            emailOnCriticalVuln: data.notificationPreferences.emailOnCriticalVuln ?? true,
          });
        }
      } catch (err) {
        console.error('Failed to load notification preferences', err);
      }
    };
    
    if (storedUser.role === 'admin') fetchSystemConfig();
    fetchNotificationPrefs();
  }, []);

  // --- Helpers ---
  const showNotification = (message, type = 'success') => {
    showToast({ message, type });
  };

  // --- Submissions ---
  const handleSaveNotificationPrefs = async () => {
    const userId = user.id || user._id;
    if (!userId) return;
    try {
      const res = await fetch(`http://localhost:5000/api/auth/users/${userId}/preferences`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationPreferences: notificationPrefs })
      });
      if (!res.ok) throw new Error('Failed to update preferences');
      
      const updated = await res.json();
      const updatedUser = { ...user, notificationPreferences: updated.notificationPreferences };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser)); // Persist locally
      window.dispatchEvent(new Event('userUpdated'));
      showNotification('Notification preferences saved successfully.', 'success');
    } catch (err) {
      showNotification('Error saving preferences.', 'error');
    }
  };

  const handleSaveScanPreferences = async () => {
    const normalizedSettings = {
      ...scanSettings,
      targetRange: scanSettings.targetRange.trim() || '192.168.0.0/24',
      timeout: Number(scanSettings.timeout) || 30,
      maxConcurrentScans: Number(scanSettings.maxConcurrentScans) || 5
    };

    try {
      const res = await fetch('http://localhost:5000/api/data/system/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scanPreferences: normalizedSettings })
      });
      if (!res.ok) throw new Error('Failed to save scan preferences');
      const config = await res.json();
      const savedPreferences = config.scanPreferences || normalizedSettings;
      setScanSettings(savedPreferences);
      localStorage.setItem('scanPreferences', JSON.stringify(savedPreferences));
      showNotification('Scan preferences saved successfully.', 'success');
    } catch (err) {
      showNotification('Error saving scan preferences.', 'error');
    }
  };

  const handleSaveSystemConfig = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/data/system/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...systemConfig, general: generalSettings })
      });
      if (!res.ok) throw new Error('Failed to save config');
      showNotification('Global system configuration saved successfully.', 'success');
    } catch (err) {
      showNotification('Error saving configuration.', 'error');
    }
  };

  // --- Data Management ---
  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const response = await fetch('http://localhost:5000/api/data/system/export');
      if (!response.ok) throw new Error('Failed to export data');
      const data = await response.json();
      
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `cyberguard-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      showNotification('Data exported successfully!', 'success');
    } catch (error) {
      showNotification('Error exporting data', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportData = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!window.confirm('WARNING: Importing data will OVERWRITE the current database completely. Are you sure you want to continue?')) {
      e.target.value = null;
      return;
    }

    setIsImporting(true);
    try {
      const text = await file.text();
      const parsedData = JSON.parse(text);

      const response = await fetch('http://localhost:5000/api/data/system/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsedData),
      });

      if (!response.ok) throw new Error('Failed to import data');
      
      showNotification('Data imported successfully! The page will now reload.', 'success');
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (error) {
      showNotification('Error importing data. Please ensure it is a valid backup file.', 'error');
    } finally {
      setIsImporting(false);
      e.target.value = null;
    }
  };

  const handleClearDatabase = async () => {
    if (window.confirm('CRITICAL: Are you sure you want to clear ALL devices and vulnerability data? This action cannot be undone.')) {
      try {
         await Promise.all([
           fetch('http://localhost:5000/api/data/devices', { method: 'DELETE' }),
           fetch('http://localhost:5000/api/data/scans', { method: 'DELETE' }),
           fetch('http://localhost:5000/api/data/policies', { method: 'DELETE' }),
         ]);
         showNotification('Database cleared successfully', 'success');
      } catch (err) {
         showNotification('Failed to clear database', 'error');
      }
    }
  };

  // --- UI Layouts ---
  const tabs = [
    { id: 'profile', label: 'Profile', icon: 'shield_person', feature: 'settingsProfile' },
    { id: 'scan', label: 'Scan Preferences', icon: 'radar', feature: 'systemSettings' },
    { id: 'notifications', label: 'Notifications & Email', icon: 'mark_email_unread', feature: 'settingsNotifications' },
    { id: 'system', label: 'System Config', icon: 'settings_suggest', feature: 'systemSettings' },
    { id: 'data', label: 'Data Management', icon: 'database', feature: 'systemDataManagement' }
  ].filter(tab => canAccessFeature(user, tab.feature));

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some(tab => tab.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [activeTab, tabs]);

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-fade-in">

      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">Settings</h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">Manage your account, preferences, and system configurations.</p>
      </div>

      {/* Main Layout Grid */}
      <div className="flex flex-col md:flex-row gap-8 items-start">
        
        {/* Sidebar Nav */}
        <div className="w-full md:w-64 flex-shrink-0 flex flex-col gap-2">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-start gap-3 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                activeTab === tab.id 
                  ? 'bg-primary text-white shadow-sm shadow-primary/25'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Panel */}
        <div className="flex-1 w-full rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden relative min-h-[500px]">

          <div className="p-6">
            
            {/* --- TAB CONTENT: PROFILE --- */}
            {activeTab === 'profile' && (
              <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-8">
                  <span className="material-symbols-outlined text-primary text-[28px]">shield_person</span>
                  Profile
                </h2>

                <div className="flex items-center gap-5 p-6 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700/60 mb-8">
                  <div className="w-16 h-16 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                    <span className="material-symbols-outlined text-3xl">person</span>
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{user.name}</h3>
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{user.email}</p>
                    <span className="inline-block mt-2 px-3 py-1 bg-primary/10 text-primary text-xs font-semibold uppercase tracking-wider rounded-lg border border-primary/20">
                      {user.role} role
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700/60">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Last Session</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">{formatSessionDate(user.previous_session_at)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700/60">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Current Login</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">{formatSessionDate(user.last_session_at)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700/60">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Environment</p>
                    <p className={`text-sm font-bold mt-1 ${user.environment_setup_completed ? 'text-emerald-600 dark:text-emerald-400' : user.environment_setup_required ? 'text-amber-600 dark:text-amber-400' : 'text-slate-800 dark:text-slate-100'}`}>
                      {user.environment_setup_completed ? 'Ready' : user.environment_setup_required ? 'Setup required' : 'Setup not completed'}
                    </p>
                  </div>
                </div>

                <div className="max-w-md p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex items-start gap-3">
                  <span className="material-symbols-outlined text-slate-400 mt-0.5">lock</span>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    To change your password, go to <span className="font-semibold text-slate-700 dark:text-slate-300">My Account</span>.
                  </p>
                </div>
              </div>
            )}

            {/* --- TAB CONTENT: SCAN PREFERENCES --- */}
            {activeTab === 'scan' && (
              <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-8">
                  <span className="material-symbols-outlined text-primary text-[28px]">radar</span>
                  Scan Preferences
                </h2>
                
                <div className="max-w-md">
                  <InputField label="Default Scan Type">
                    <div className="relative">
                      <select 
                        value={scanSettings.defaultScanType}
                        onChange={(e) => setScanSettings({...scanSettings, defaultScanType: e.target.value})}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors appearance-none font-bold text-slate-700 dark:text-slate-200"
                      >
                        <option value="Quick">Quick Scan (Ping Sweep)</option>
                        <option value="Full">Full Discovery Scan</option>
                        <option value="Deep">Deep Discovery (Aggressive)</option>
                      </select>
                      <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">expand_content</span>
                    </div>
                  </InputField>
                  
                  <InputField label="Default Target Range" helper="Suggested CIDR (e.g., 192.168.1.0/24)">
                    <input 
                      type="text" 
                      value={scanSettings.targetRange}
                      onChange={(e) => setScanSettings({...scanSettings, targetRange: e.target.value})}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors font-mono text-sm"
                    />
                  </InputField>

                  <div className="grid grid-cols-2 gap-4">
                    <InputField label="Timeout Trigger (s)">
                      <input 
                        type="number" 
                        value={scanSettings.timeout}
                        onChange={(e) => setScanSettings({...scanSettings, timeout: parseInt(e.target.value)})}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors font-bold text-center"
                      />
                    </InputField>
                    <InputField label="Thread Concurrency">
                      <input 
                        type="number" 
                        value={scanSettings.maxConcurrentScans}
                        onChange={(e) => setScanSettings({...scanSettings, maxConcurrentScans: parseInt(e.target.value)})}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors font-bold text-center"
                      />
                    </InputField>
                  </div>

                  <button
                    onClick={handleSaveScanPreferences}
                    className="mt-6 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25"
                  >
                    <span className="material-symbols-outlined text-sm">save</span>
                    Save Scan Config
                  </button>
                </div>
              </div>
            )}

            {/* --- TAB CONTENT: NOTIFICATIONS & EMAIL --- */}
            {activeTab === 'notifications' && (
              <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-8">
                  <span className="material-symbols-outlined text-primary text-[28px]">mark_email_unread</span>
                  Notifications & Email
                </h2>

                <div className="flex flex-col gap-10">
                  {/* User Personal Preferences */}
                  <section className="max-w-md flex flex-col gap-4">
                    <SectionLabel>My Alert Preferences</SectionLabel>

                    <CustomToggle 
                      label="Enable Email Notifications"
                      description="Master switch for all scan emails."
                      checked={notificationPrefs.emailNotificationsEnabled}
                      onChange={() => setNotificationPrefs({ ...notificationPrefs, emailNotificationsEnabled: !notificationPrefs.emailNotificationsEnabled })}
                    />

                    <div className={`flex flex-col gap-4 transition-opacity ${notificationPrefs.emailNotificationsEnabled ? '' : 'opacity-45 pointer-events-none select-none'}`}>
                      <CustomToggle 
                      label="Email on Scan Success" 
                      description="Get notified when a scan finishes cleanly."
                      checked={notificationPrefs.emailOnSuccess}
                      onChange={() => setNotificationPrefs({ ...notificationPrefs, emailOnSuccess: !notificationPrefs.emailOnSuccess })}
                      />
                      <CustomToggle 
                        label="Email on Scan Failure" 
                        description="Get notified if a scan crashes or aborts."
                        checked={notificationPrefs.emailOnFailure}
                        onChange={() => setNotificationPrefs({ ...notificationPrefs, emailOnFailure: !notificationPrefs.emailOnFailure })}
                      />
                      <CustomToggle 
                        label="Critical Vulnerability Alerts" 
                        description="Send completed-scan email when critical findings exist."
                        checked={notificationPrefs.emailOnCriticalVuln}
                        onChange={() => setNotificationPrefs({ ...notificationPrefs, emailOnCriticalVuln: !notificationPrefs.emailOnCriticalVuln })}
                      />
                    </div>

                    <button
                      onClick={handleSaveNotificationPrefs}
                      className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25 w-fit"
                    >
                      <span className="material-symbols-outlined text-sm">save</span>
                      Save Preferences
                    </button>
                  </section>

                  {/* Admin SMTP Config */}
                  {isAdmin && (
                    <section className="max-w-xl flex flex-col gap-4 mt-6">
                      <SectionLabel>Global SMTP Configuration (Admin)</SectionLabel>

                      <p className="text-sm text-slate-500 dark:text-slate-400 -mt-1">Configure the backend email server allowing CyberGuard to dispatch alerts.</p>
                      
                      <CustomToggle 
                        label="Enable Custom SMTP Server" 
                        description="Overrides .env variables if turned on."
                        checked={systemConfig.smtp.enabled}
                        onChange={() => setSystemConfig({ ...systemConfig, smtp: { ...systemConfig.smtp, enabled: !systemConfig.smtp.enabled } })}
                      />

                      {systemConfig.smtp.enabled && (
                        <div className="grid grid-cols-2 gap-4 mt-4 p-6 border border-slate-200 dark:border-slate-700/60 rounded-xl bg-slate-50 dark:bg-slate-900/30">
                          <InputField label="SMTP Provider / Host">
                            <div className="relative">
                              <select 
                                value={
                                  ['smtp.gmail.com', 'smtp.office365.com', 'smtp.mail.yahoo.com', 'smtp.sendgrid.net', 'smtp.mailgun.org'].includes(systemConfig.smtp.host) 
                                    ? systemConfig.smtp.host 
                                    : 'custom'
                                }
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val !== 'custom') {
                                    // Auto-fill common ports and secure flags
                                    let newPort = 587;
                                    let newSecure = false;
                                    
                                    if (val === 'smtp.gmail.com') { newPort = 465; newSecure = true; }
                                    if (val === 'smtp.office365.com') { newPort = 587; newSecure = false; }
                                    if (val === 'smtp.mail.yahoo.com') { newPort = 465; newSecure = true; }
                                    if (val === 'smtp.sendgrid.net') { newPort = 587; newSecure = false; }
                                    if (val === 'smtp.mailgun.org') { newPort = 587; newSecure = false; }
                                    
                                    setSystemConfig({ ...systemConfig, smtp: { ...systemConfig.smtp, host: val, port: newPort, secure: newSecure } });
                                  } else {
                                    setSystemConfig({ ...systemConfig, smtp: { ...systemConfig.smtp, host: '', port: 587, secure: false } });
                                  }
                                }}
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors appearance-none text-slate-700 dark:text-slate-200"
                              >
                                <option value="custom">Custom Server...</option>
                                <option value="smtp.gmail.com">Google (Gmail / Workspace)</option>
                                <option value="smtp.office365.com">Microsoft (Outlook / Office365)</option>
                                <option value="smtp.mail.yahoo.com">Yahoo Mail</option>
                                <option value="smtp.sendgrid.net">SendGrid</option>
                                <option value="smtp.mailgun.org">Mailgun</option>
                              </select>
                              <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">expand_content</span>
                            </div>
                            {!['smtp.gmail.com', 'smtp.office365.com', 'smtp.mail.yahoo.com', 'smtp.sendgrid.net', 'smtp.mailgun.org'].includes(systemConfig.smtp.host) && (
                              <input 
                                type="text" 
                                placeholder="Enter custom SMTP host..."
                                value={systemConfig.smtp.host}
                                onChange={(e) => setSystemConfig({ ...systemConfig, smtp: { ...systemConfig.smtp, host: e.target.value } })}
                                className="w-full mt-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors placeholder-slate-400"
                              />
                            )}
                          </InputField>
                          <InputField label="SMTP Port">
                            <input 
                              type="number" 
                              placeholder="587"
                              value={systemConfig.smtp.port}
                              disabled={['smtp.gmail.com', 'smtp.office365.com', 'smtp.mail.yahoo.com', 'smtp.sendgrid.net', 'smtp.mailgun.org'].includes(systemConfig.smtp.host)}
                              onChange={(e) => setSystemConfig({ ...systemConfig, smtp: { ...systemConfig.smtp, port: parseInt(e.target.value) } })}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-800"
                            />
                          </InputField>
                          <div className="col-span-2">
                            <InputField label="SMTP User (Email)">
                              <input 
                                type="text" 
                                placeholder="alerts@mycompany.com"
                                value={systemConfig.smtp.user}
                                onChange={(e) => setSystemConfig({ ...systemConfig, smtp: { ...systemConfig.smtp, user: e.target.value } })}
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors"
                              />
                            </InputField>
                          </div>
                          <div className="col-span-2">
                            <InputField label="SMTP Password">
                              <input 
                                type="password" 
                                placeholder="••••••••"
                                value={systemConfig.smtp.password}
                                onChange={(e) => setSystemConfig({ ...systemConfig, smtp: { ...systemConfig.smtp, password: e.target.value } })}
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors"
                              />
                            </InputField>
                          </div>
                          <div className="col-span-2">
                            <InputField label="SSL/TLS Encryption">
                              <div className="flex items-center gap-3">
                                <label className="flex items-center cursor-pointer gap-2 select-none">
                                  <input 
                                    type="checkbox" 
                                    checked={systemConfig.smtp.secure}
                                    onChange={(e) => setSystemConfig({ ...systemConfig, smtp: { ...systemConfig.smtp, secure: e.target.checked } })}
                                    className="w-5 h-5 text-primary rounded focus:ring-primary border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                                  />
                                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                                    Use Secure Connection (Port 465 = TLS/SSL; Port 587 = STARTTLS)
                                  </span>
                                </label>
                              </div>
                            </InputField>
                          </div>
                          <div className="col-span-2 border-t border-slate-200 dark:border-slate-700 pt-4 mt-2">
                            <button
                              onClick={handleSaveSystemConfig}
                              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 transition-colors shadow-sm shadow-amber-500/25"
                            >
                              <span className="material-symbols-outlined text-sm">cloud_upload</span>
                              Save SMTP Network Setup
                            </button>
                          </div>
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </div>
            )}

            {/* --- TAB CONTENT: SYSTEM CONFIG --- */}
            {activeTab === 'system' && (
              <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-8">
                  <span className="material-symbols-outlined text-primary text-[28px]">settings_suggest</span>
                  System Configuration
                </h2>

                <div className="max-w-md flex flex-col gap-6">
                  
                  <div className="p-1">
                    <CustomToggle 
                      label="Dark Mode Interface" 
                      description="Toggle the global theme to high-contrast night mode."
                      checked={darkMode}
                      onChange={toggleDarkMode}
                    />
                  </div>
                  
                  <hr className="border-slate-200 dark:border-slate-800" />
                  
                  <InputField label="System Name Display" helper={!isAdmin ? 'Only administrators can change global identity settings.' : undefined}>
                    <input
                      type="text"
                      value={generalSettings.systemName}
                      onChange={(e) => setGeneralSettings({...generalSettings, systemName: e.target.value})}
                      disabled={!isAdmin}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </InputField>

                  <InputField label="Organization Identifier">
                    <input
                      type="text"
                      value={generalSettings.organizationName}
                      onChange={(e) => setGeneralSettings({...generalSettings, organizationName: e.target.value})}
                      disabled={!isAdmin}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </InputField>

                  {isAdmin && (
                    <>
                      <hr className="border-slate-200 dark:border-slate-800 my-2" />
                      <div className="flex items-center gap-2 mb-2">
                        <span className="material-symbols-outlined text-amber-500">auto_delete</span>
                        <h3 className="font-bold text-slate-800 dark:text-slate-200">Data Retention Policy (Admin)</h3>
                      </div>
                      <InputField label="Auto-delete Scan Logs Older Than" helper="0 = Never Delete. Cleanups happen in background crons.">
                        <div className="relative">
                          <select 
                            value={systemConfig.dataRetention.scanHistoryDays}
                            onChange={(e) => setSystemConfig({ ...systemConfig, dataRetention: { scanHistoryDays: parseInt(e.target.value) } })}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors appearance-none font-bold text-amber-600 dark:text-amber-500"
                          >
                            <option value={0}>Never Delete (Keep Forever)</option>
                            <option value={30}>30 Days</option>
                            <option value={60}>60 Days</option>
                            <option value={90}>90 Days</option>
                            <option value={365}>1 Year</option>
                          </select>
                          <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">expand_content</span>
                        </div>
                      </InputField>

                      <button
                        onClick={handleSaveSystemConfig}
                        className="mt-2 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 transition-colors shadow-sm shadow-amber-500/25 w-fit"
                      >
                        <span className="material-symbols-outlined text-sm">security_update_good</span>
                        Save System Rules
                      </button>
                    </>
                  )}
                  
                </div>
              </div>
            )}

            {/* --- TAB CONTENT: DATA MANAGEMENT --- */}
            {activeTab === 'data' && (
              <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-8">
                  <span className="material-symbols-outlined text-primary text-[28px]">database</span>
                  Data Management
                </h2>

                <div className="flex flex-col gap-10 max-w-2xl">
                  
                  {/* Backup and Restore */}
                  <section className="space-y-4">
                    <SectionLabel>Backup & Restore</SectionLabel>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                      <button
                        onClick={handleExportData}
                        disabled={isExporting || isImporting}
                        className="flex flex-col items-start gap-4 p-6 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 rounded-xl shadow-sm hover:border-primary dark:hover:border-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed group relative overflow-hidden"
                      >
                        <div className="w-11 h-11 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
                          <span className="material-symbols-outlined text-2xl group-hover:-translate-y-1 transition-transform">
                            {isExporting ? 'hourglass_empty' : 'cloud_download'}
                          </span>
                        </div>
                        <div className="text-left">
                          <h4 className="font-bold text-slate-800 dark:text-slate-100">{isExporting ? 'Exporting...' : 'Export Snapshot'}</h4>
                          <p className="text-xs text-slate-500 font-medium mt-1 leading-relaxed">Download a complete JSON replica of all devices, scans, and users.</p>
                        </div>
                      </button>

                      <input type="file" accept=".json" ref={fileInputRef} onChange={handleImportData} className="hidden" />
                      
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isExporting || isImporting}
                        className="flex flex-col items-start gap-4 p-6 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 rounded-xl shadow-sm hover:border-primary dark:hover:border-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed group relative overflow-hidden"
                      >
                        <div className="w-11 h-11 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
                          <span className="material-symbols-outlined text-2xl group-hover:-translate-y-1 transition-transform">
                            {isImporting ? 'hourglass_empty' : 'cloud_upload'}
                          </span>
                        </div>
                        <div className="text-left">
                          <h4 className="font-bold text-slate-800 dark:text-slate-100">{isImporting ? 'Importing...' : 'Restore from File'}</h4>
                          <p className="text-xs text-slate-500 font-medium mt-1 leading-relaxed">Upload a JSON backup to overwrite and restore the entire system.</p>
                        </div>
                      </button>

                    </div>
                  </section>

                  {/* Danger Zone */}
                  <section className="space-y-4">
                    <div className="flex items-center gap-3">
                      <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-red-500 shrink-0 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-sm">warning</span>
                        Danger Zone
                      </h2>
                      <div className="h-px flex-1 bg-red-200 dark:bg-red-900/40" />
                    </div>

                    <div className="p-6 bg-red-50/50 dark:bg-red-900/10 border border-red-200 dark:border-red-900/30 rounded-xl flex flex-col md:flex-row items-center justify-between gap-6">
                      <div>
                        <h4 className="font-bold text-red-700 dark:text-red-400">Wipe All System Data</h4>
                        <p className="text-xs text-red-600/70 dark:text-red-400/70 mt-1 max-w-sm">
                          Permanently delete all discovered devices, past scans, policies, and vulnerabilities. This cannot be undone. User accounts will remain intact.
                        </p>
                      </div>
                      
                      {isAdmin ? (
                        <button
                          onClick={handleClearDatabase}
                          className="flex-shrink-0 inline-flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600 transition-colors shadow-sm shadow-red-500/25 whitespace-nowrap"
                        >
                          Clear Database Now
                        </button>
                      ) : (
                        <div className="flex-shrink-0 inline-flex flex-col items-center">
                          <button disabled className="inline-flex items-center rounded-lg bg-slate-200 dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-500 dark:text-slate-500 cursor-not-allowed whitespace-nowrap">
                            Admin Only
                          </button>
                        </div>
                      )}
                    </div>
                  </section>

                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
