import React, { useState, useEffect } from 'react';

const ToggleSwitch = ({ id, checked, onChange, disabled = false }) => (
  <button
    id={id}
    role="switch"
    aria-checked={checked}
    onClick={() => !disabled && onChange(!checked)}
    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 dark:focus:ring-offset-slate-900 ${
      disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
    } ${checked ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'}`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

const Account = () => {
  const [user, setUser] = useState({ name: '', email: '', role: '', avatar: '' });
  const [formData, setFormData] = useState({ name: '' });
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [message, setMessage] = useState({ type: '', text: '' });

  const [notifPrefs, setNotifPrefs] = useState({
    emailNotificationsEnabled: true,
    emailOnSuccess: true,
    emailOnFailure: true,
    emailOnCriticalVuln: true,
  });
  const [savingNotif, setSavingNotif] = useState(false);

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    setUser(storedUser);
    setFormData({ name: storedUser.name || '' });
    setAvatarUrl(storedUser.avatar || '');

    // Fetch up-to-date notification prefs from DB
    const uid = storedUser._id || storedUser.id;
    if (uid) {
      fetch(`http://localhost:5000/api/auth/users/${uid}/preferences`)
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data?.notificationPreferences) {
            setNotifPrefs(prev => ({ ...prev, ...data.notificationPreferences }));
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setAvatarUrl(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    try {
      const updatedUser = { ...user, name: formData.name, avatar: avatarUrl };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      setIsEditing(false);
      window.dispatchEvent(new Event('userUpdated'));
      setMessage({ type: 'success', text: 'Account updated successfully.' });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      setMessage({ type: 'error', text: 'An error occurred while saving your changes.' });
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    try {
      const response = await fetch('http://localhost:5000/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to change password');
      setMessage({ type: 'success', text: 'Password updated successfully.' });
      setIsChangingPassword(false);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    }
  };

  const handleNotifChange = async (key, value) => {
    const updated = { ...notifPrefs, [key]: value };
    setNotifPrefs(updated);
    setSavingNotif(true);
    const uid = user._id || user.id;
    try {
      await fetch(`http://localhost:5000/api/auth/users/${uid}/preferences`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationPreferences: updated }),
      });
    } catch (err) {
      console.error('Failed to save notification prefs:', err);
    } finally {
      setSavingNotif(false);
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'admin':
        return <span className="px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider border border-primary/20">Administrator</span>;
      case 'analyst':
        return <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 text-xs font-bold uppercase tracking-wider border border-amber-200 dark:border-amber-800/50">Security Analyst</span>;
      default:
        return <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-xs font-bold uppercase tracking-wider border border-slate-200 dark:border-slate-700">Standard User</span>;
    }
  };

  const notifRows = [
    { key: 'emailOnSuccess', label: 'Scan Completed', desc: 'Email when a scan finishes successfully' },
    { key: 'emailOnFailure', label: 'Scan Failed / Cancelled', desc: 'Email when a scan errors out or is cancelled' },
    { key: 'emailOnCriticalVuln', label: 'Critical Vulnerability', desc: 'Future alerts for critical findings (reserved)' },
  ];

  return (
    <div className="flex flex-col gap-8 max-w-4xl mx-auto animate-fade-in pb-10">

      {/* ── Page Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-slate-500 mb-2">
          <span>Settings</span>
          <span>/</span>
          <span className="text-slate-900 dark:text-white font-medium">Account Preferences</span>
        </div>
        <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">My Account</h1>
        <p className="text-slate-500 dark:text-slate-400">
          Manage your personal profile, security settings, and notification preferences.
        </p>
      </div>

      {/* ── Flash Message ───────────────────────────────────────────── */}
      {message.text && (
        <div className={`p-4 rounded-lg border flex items-center gap-3 animate-fade-in ${
          message.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
            : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400'
        }`}>
          <span className="material-symbols-outlined shrink-0">
            {message.type === 'success' ? 'check_circle' : 'error'}
          </span>
          <p className="text-sm font-semibold">{message.text}</p>
        </div>
      )}

      {/* ── Profile Card ─────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="h-32 bg-gradient-to-r from-primary/80 to-indigo-600"></div>
        <div className="px-8 pb-8">
          <div className="relative flex justify-between items-end mb-8 -mt-12">
            <div className="flex items-end gap-6">
              <div className="relative group size-24">
                <div className="w-full h-full rounded-full bg-white dark:bg-slate-800 border-4 border-white dark:border-slate-900 flex items-center justify-center text-4xl font-black text-primary shadow-md overflow-hidden">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                  ) : user.name ? user.name.charAt(0).toUpperCase() : '?'}
                </div>
                {isEditing && (
                  <label className="absolute inset-0 flex items-center justify-center bg-black/50 text-white rounded-full opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
                    <span className="material-symbols-outlined text-2xl">photo_camera</span>
                    <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                  </label>
                )}
              </div>
              <div className="pb-2">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white capitalize">{user.name}</h2>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">{user.email}</span>
                  {getRoleBadge(user.role)}
                </div>
              </div>
            </div>
            {!isEditing && (
              <button
                onClick={() => setIsEditing(true)}
                className="mb-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-semibold text-sm transition-colors flex items-center gap-2 border border-slate-200 dark:border-slate-700"
              >
                <span className="material-symbols-outlined text-[18px]">edit</span>
                Edit Profile
              </button>
            )}
          </div>

          {isEditing ? (
            <form onSubmit={handleSave} className="space-y-6 animate-fade-in bg-slate-50 dark:bg-slate-800/50 p-6 rounded-xl border border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-4">Edit Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Full Name</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-slate-900 dark:text-white transition-all shadow-sm"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Email Address (Read-only)</label>
                  <input
                    type="email"
                    value={user.email}
                    disabled
                    className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 dark:text-slate-400 cursor-not-allowed"
                  />
                </div>
              </div>
              <div className="flex gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => { setIsEditing(false); setFormData({ name: user.name }); setAvatarUrl(user.avatar || ''); }}
                  className="px-6 py-2.5 rounded-lg font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-lg font-bold bg-primary hover:bg-primary/90 text-white transition-colors shadow-md shadow-primary/20 flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]">save</span>
                  Save Changes
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">Profile Details</h3>
                  <div className="space-y-4">
                    <div>
                      <span className="text-xs text-slate-500 block mb-1">Status</span>
                      <div className="flex items-center gap-2">
                        <span className="size-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Active Session</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block mb-1">Timezone</span>
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-slate-400">schedule</span>
                        {Intl.DateTimeFormat().resolvedOptions().timeZone}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">Security</h3>
                  {isChangingPassword ? (
                    <form onSubmit={handleChangePassword} className="space-y-4 bg-slate-50 dark:bg-slate-800/50 p-6 rounded-xl border border-slate-100 dark:border-slate-700 animate-fade-in text-slate-800 dark:text-slate-100">
                      {[
                        { label: 'Current Password', key: 'currentPassword' },
                        { label: 'New Password', key: 'newPassword' },
                        { label: 'Confirm New Password', key: 'confirmPassword' },
                      ].map(({ label, key }) => (
                        <div key={key} className="space-y-2">
                          <label className="block text-xs font-bold text-slate-500 uppercase">{label}</label>
                          <input
                            type="password"
                            value={passwordForm[key]}
                            onChange={(e) => setPasswordForm({ ...passwordForm, [key]: e.target.value })}
                            className="w-full px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm"
                            required
                          />
                        </div>
                      ))}
                      <div className="flex gap-2 pt-2">
                        <button type="submit" className="flex-1 px-4 py-2 bg-primary text-white rounded-lg font-bold text-sm shadow-sm">Update Password</button>
                        <button
                          type="button"
                          onClick={() => { setIsChangingPassword(false); setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); }}
                          className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-bold text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      onClick={() => setIsChangingPassword(true)}
                      className="w-full flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-primary dark:hover:border-primary bg-slate-50 dark:bg-slate-800/50 hover:bg-primary/5 dark:hover:bg-primary/10 transition-all group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="size-10 rounded-lg bg-white dark:bg-slate-900 flex items-center justify-center text-slate-500 group-hover:text-primary transition-colors shadow-sm">
                          <span className="material-symbols-outlined">password</span>
                        </div>
                        <div className="text-left">
                          <span className="block text-sm font-bold text-slate-900 dark:text-slate-100">Change Password</span>
                          <span className="block text-xs text-slate-500">Update your security credentials</span>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-slate-400 group-hover:text-primary transition-transform group-hover:translate-x-1">chevron_right</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Email Notification Preferences Card ──────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        {/* Header row with master toggle */}
        <div className="px-8 py-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary">mail</span>
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Email Notifications</h2>
              <p className="text-xs text-slate-500">
                Emails sent to{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-300">{user.email || '—'}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {savingNotif && <span className="text-xs text-slate-400 animate-pulse">Saving…</span>}
            <ToggleSwitch
              id="master-notif-toggle"
              checked={notifPrefs.emailNotificationsEnabled}
              onChange={(val) => handleNotifChange('emailNotificationsEnabled', val)}
            />
          </div>
        </div>

        {/* Muted warning banner */}
        <div className="px-8 py-2">
          {!notifPrefs.emailNotificationsEnabled && (
            <div className="my-4 flex items-center gap-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-400">
              <span className="material-symbols-outlined text-lg shrink-0">notifications_off</span>
              <p className="text-xs font-semibold">All email notifications are muted for this account. Toggle above to re-enable.</p>
            </div>
          )}

          {/* Per-event rows */}
          <div className={`divide-y divide-slate-100 dark:divide-slate-800 transition-opacity duration-200 ${!notifPrefs.emailNotificationsEnabled ? 'opacity-40 pointer-events-none select-none' : ''}`}>
            {notifRows.map(({ key, label, desc }) => (
              <div key={key} className="flex items-center justify-between py-4">
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                </div>
                <ToggleSwitch
                  id={`notif-${key}`}
                  checked={notifPrefs[key]}
                  onChange={(val) => handleNotifChange(key, val)}
                  disabled={!notifPrefs.emailNotificationsEnabled}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
};

export default Account;
