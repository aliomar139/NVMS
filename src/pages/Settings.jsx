import React, { useState, useEffect, useRef } from 'react';

/**
 * Settings Component for CyberGuard Dashboard
 * Includes sections for General, Scan, Security, and Data Management settings.
 */
const Settings = () => {
  // --- State for Settings ---
  const [generalSettings, setGeneralSettings] = useState({
    systemName: 'CyberGuard Enterprise',
    organizationName: 'Academic University',
    timezone: 'UTC+2',
    darkMode: true
  });

  const [scanSettings, setScanSettings] = useState({
    defaultScanType: 'Quick',
    targetRange: '192.168.1.0/24',
    timeout: 30,
    maxConcurrentScans: 5
  });

  const [securitySettings, setSecuritySettings] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    sessionTimeout: 60,
    autoLogout: true
  });

  const [notification, setNotification] = useState(null);
  const [user, setUser] = useState({});
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    setUser(storedUser);
  }, []);

  // --- Handlers ---
  const handleSave = (section) => {
    // Basic validation for security section
    if (section === 'security') {
      if (securitySettings.newPassword && securitySettings.newPassword !== securitySettings.confirmPassword) {
        showNotification('Passwords do not match!', 'error');
        return;
      }
    }

    // Demo: In a real app, this would be an API call
    console.log(`Saving ${section} settings:`, 
      section === 'general' ? generalSettings : 
      section === 'scan' ? scanSettings : 
      securitySettings
    );

    showNotification(`${section.charAt(0).toUpperCase() + section.slice(1)} settings saved successfully!`);
  };

  const showNotification = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleClearDatabase = () => {
    if (window.confirm('CRITICAL: Are you sure you want to clear the entire database? This action cannot be undone.')) {
      showNotification('Database cleared successfully (Demo)', 'success');
    }
  };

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
      console.error(error);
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
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(parsedData),
      });

      if (!response.ok) throw new Error('Failed to import data');
      
      showNotification('Data imported successfully! The page will now reload.', 'success');
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (error) {
      console.error(error);
      showNotification('Error importing data. Please ensure it is a valid backup file.', 'error');
    } finally {
      setIsImporting(false);
      e.target.value = null;
    }
  };

  // --- UI Components ---
  const SectionHeader = ({ title, icon }) => (
    <div className="flex items-center gap-2 mb-6 border-b border-slate-200 dark:border-slate-800 pb-3">
      <span className="material-symbols-outlined text-primary">{icon}</span>
      <h2 className="text-xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">{title}</h2>
    </div>
  );

  const Card = ({ children }) => (
    <div className="bg-white dark:bg-slate-900/50 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow">
      {children}
    </div>
  );

  const InputField = ({ label, helper, children }) => (
    <div className="flex flex-col gap-1.5 mb-4 last:mb-0">
      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">{label}</label>
      {children}
      {helper && <p className="text-xs text-slate-500 dark:text-slate-500">{helper}</p>}
    </div>
  );

  return (
    <div className="flex flex-col gap-8 animate-in fade-in duration-500">
      {/* Page Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-slate-900 dark:text-white text-3xl font-extrabold leading-tight tracking-tight">
          System Settings
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-base">
          Configure system preferences, scan parameters, and security protocols.
        </p>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div className={`fixed bottom-8 right-8 px-6 py-3 rounded-xl shadow-2xl z-50 flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-300 ${
          notification.type === 'error' ? 'bg-red-500 text-white' : 'bg-primary text-white'
        }`}>
          <span className="material-symbols-outlined">
            {notification.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span className="font-medium">{notification.message}</span>
        </div>
      )}

      {/* Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* General Settings */}
        <Card>
          <SectionHeader title="General Settings" icon="settings" />
          <div className="flex flex-col gap-4">
            <InputField label="System Name" helper="The name shown in reports and dashboard headers.">
              <input 
                type="text" 
                value={generalSettings.systemName}
                onChange={(e) => setGeneralSettings({...generalSettings, systemName: e.target.value})}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none transition-all"
              />
            </InputField>
            <InputField label="Organization Name">
              <input 
                type="text" 
                value={generalSettings.organizationName}
                onChange={(e) => setGeneralSettings({...generalSettings, organizationName: e.target.value})}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none transition-all"
              />
            </InputField>
            <div className="flex justify-between items-center py-2">
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Dark Mode</span>
                <span className="text-xs text-slate-500">Enable high-contrast night theme.</span>
              </div>
              <button 
                onClick={() => setGeneralSettings({...generalSettings, darkMode: !generalSettings.darkMode})}
                className={`w-12 h-6 rounded-full transition-colors relative ${generalSettings.darkMode ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'}`}
              >
                <div className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform ${generalSettings.darkMode ? 'translate-x-6' : ''}`} />
              </button>
            </div>
            <button 
              onClick={() => handleSave('general')}
              className="mt-2 bg-primary hover:bg-primary/90 text-white font-bold py-2 px-4 rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-sm">save</span>
              Save General Changes
            </button>
          </div>
        </Card>

        {/* Scan Settings */}
        <Card>
          <SectionHeader title="Scan Pulse Settings" icon="bolt" />
          <div className="flex flex-col gap-4">
            <InputField label="Default Scan Type">
              <select 
                value={scanSettings.defaultScanType}
                onChange={(e) => setScanSettings({...scanSettings, defaultScanType: e.target.value})}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none transition-all"
              >
                <option value="Quick">Quick Scan (Fast, Surface level)</option>
                <option value="Full">Full Scan (Standard analysis)</option>
                <option value="Deep">Deep Scan (Exhaustive, high resources)</option>
              </select>
            </InputField>
            <InputField label="Default Target Range" helper="CIDR notation recommended (e.g., 192.168.1.0/24)">
              <input 
                type="text" 
                value={scanSettings.targetRange}
                onChange={(e) => setScanSettings({...scanSettings, targetRange: e.target.value})}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none transition-all font-mono"
              />
            </InputField>
            <div className="grid grid-cols-2 gap-4">
              <InputField label="Scan Timeout (sec)">
                <input 
                  type="number" 
                  value={scanSettings.timeout}
                  onChange={(e) => setScanSettings({...scanSettings, timeout: parseInt(e.target.value)})}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
              </InputField>
              <InputField label="Max Concurrent">
                <input 
                  type="number" 
                  value={scanSettings.maxConcurrentScans}
                  onChange={(e) => setScanSettings({...scanSettings, maxConcurrentScans: parseInt(e.target.value)})}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
              </InputField>
            </div>
            <button 
              onClick={() => handleSave('scan')}
              className="mt-2 bg-primary hover:bg-primary/90 text-white font-bold py-2 px-4 rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-sm">save</span>
              Save Scan Config
            </button>
          </div>
        </Card>

        {/* Security Settings */}
        <Card>
          <SectionHeader title="Security & Authentication" icon="lock" />
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Change Password</h3>
              <input 
                type="password" 
                placeholder="Current Password"
                value={securitySettings.currentPassword}
                onChange={(e) => setSecuritySettings({...securitySettings, currentPassword: e.target.value})}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none"
              />
              <input 
                type="password" 
                placeholder="New Password"
                value={securitySettings.newPassword}
                onChange={(e) => setSecuritySettings({...securitySettings, newPassword: e.target.value})}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none"
              />
              <input 
                type="password" 
                placeholder="Confirm New Password"
                value={securitySettings.confirmPassword}
                onChange={(e) => setSecuritySettings({...securitySettings, confirmPassword: e.target.value})}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </div>
            <div className="flex justify-between items-center py-2">
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Auto Logout</span>
                <span className="text-xs text-slate-500">Log out after 60 minutes of inactivity.</span>
              </div>
              <button 
                onClick={() => setSecuritySettings({...securitySettings, autoLogout: !securitySettings.autoLogout})}
                className={`w-12 h-6 rounded-full transition-colors relative ${securitySettings.autoLogout ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'}`}
              >
                <div className={`absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform ${securitySettings.autoLogout ? 'translate-x-6' : ''}`} />
              </button>
            </div>
            <button 
              onClick={() => handleSave('security')}
              className="mt-2 bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold py-2 px-4 rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-sm">security</span>
              Update Password & Privacy
            </button>
          </div>
        </Card>

        {/* Data Management */}
        <Card>
          <SectionHeader title="Data Management" icon="dns" />
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">Export / Import</h3>
              <div className="grid grid-cols-2 gap-4">
                <button 
                  onClick={handleExportData}
                  disabled={isExporting || isImporting}
                  className="flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 py-3 rounded-xl font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined">{isExporting ? 'hourglass_empty' : 'download'}</span>
                  {isExporting ? 'Exporting...' : 'Export Data'}
                </button>
                
                <input 
                  type="file" 
                  accept=".json" 
                  ref={fileInputRef} 
                  onChange={handleImportData} 
                  className="hidden" 
                />
                
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isExporting || isImporting}
                  className="flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 py-3 rounded-xl font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined">{isImporting ? 'hourglass_empty' : 'upload_file'}</span>
                  {isImporting ? 'Importing...' : 'Import Data'}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 p-4 bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-900/30 rounded-xl">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-500">
                <span className="material-symbols-outlined text-[20px]">warning</span>
                <span className="text-sm font-bold uppercase tracking-tight">Danger Zone</span>
              </div>
              <p className="text-xs text-amber-700 dark:text-amber-600 mb-2">
                Clearing the database will permanently delete all scan history, policies, and device data. This is typically only performed during system resets.
              </p>
              {user.role === 'admin' ? (
                <button 
                  onClick={handleClearDatabase}
                  className="bg-red-500 hover:bg-red-600 text-white font-bold py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-lg shadow-red-500/20"
                >
                  <span className="material-symbols-outlined">delete_forever</span>
                  Clear MongoDB Database
                </button>
              ) : (
                <div className="flex items-center justify-center gap-2 py-2 px-4 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-lg italic text-xs border border-dashed border-slate-300 dark:border-slate-700">
                  <span className="material-symbols-outlined text-[16px]">lock</span>
                  Admin Access Required
                </div>
              )}
            </div>
          </div>
        </Card>

      </div>
    </div>
  );
};

export default Settings;
