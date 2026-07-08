import React, { useState, useEffect } from 'react';
import { useToast } from '../context/ToastContext';

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const Account = () => {
  const { showToast } = useToast();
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

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    setUser(storedUser);
    setFormData({ name: storedUser.name || '' });
    setAvatarUrl(storedUser.avatar || '');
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
    try {
      const updatedUser = { ...user, name: formData.name, avatar: avatarUrl };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      setIsEditing(false);
      window.dispatchEvent(new Event('userUpdated'));
      showToast({ type: 'success', message: 'Account updated successfully.' });
    } catch (error) {
      showToast({ type: 'error', message: 'An error occurred while saving your changes.' });
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showToast({ type: 'error', message: 'New passwords do not match.' });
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
      showToast({ type: 'success', message: 'Password updated successfully.' });
      setIsChangingPassword(false);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'admin':
        return <span className="px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold uppercase tracking-wider border border-primary/20">Administrator</span>;
      case 'analyst':
        return <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 text-xs font-semibold uppercase tracking-wider border border-amber-200 dark:border-amber-800/50">Security Analyst</span>;
      default:
        return <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-xs font-semibold uppercase tracking-wider border border-slate-200 dark:border-slate-700">Standard User</span>;
    }
  };

  return (
    <div className="space-y-8 animate-fade-in max-w-4xl mx-auto">

      {/* ── Page Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <span>Settings</span>
          <span>/</span>
          <span className="text-slate-900 dark:text-white font-medium">Account Preferences</span>
        </div>
        <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">My Account</h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm">
          Manage your personal profile and security settings.
        </p>
      </div>

      {/* ── Profile Section ─────────────────────────────────────────── */}
      <section className="space-y-4">
        <SectionLabel>Profile</SectionLabel>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
          <div className="h-32 bg-gradient-to-r from-primary/80 to-indigo-600"></div>
          <div className="px-8 pb-8">
            <div className="relative flex justify-between items-end mb-8 -mt-12">
              <div className="flex items-end gap-6">
                <div className="relative group size-24">
                  <div className="w-full h-full rounded-full bg-white dark:bg-slate-800 border-4 border-white dark:border-slate-900 flex items-center justify-center text-4xl font-bold text-primary shadow-md overflow-hidden">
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
                  className="mb-2 inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">edit</span>
                  Edit Profile
                </button>
              )}
            </div>

            {isEditing ? (
              <form onSubmit={handleSave} className="space-y-6 animate-fade-in bg-slate-50 dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60">
                <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-4">Edit Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Full Name</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm h-10 px-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Email Address (Read-only)</label>
                    <input
                      type="email"
                      value={user.email}
                      disabled
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-sm h-10 px-3 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                    />
                  </div>
                </div>
                <div className="flex gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => { setIsEditing(false); setFormData({ name: user.name }); setAvatarUrl(user.avatar || ''); }}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25"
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">Profile Details</h3>
                    <div className="space-y-4">
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">Status</span>
                        <div className="flex items-center gap-2">
                          <span className="size-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Active Session</span>
                        </div>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">Previous Login</span>
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <span className="material-symbols-outlined text-[16px] text-slate-400">history</span>
                          {user.previous_session_at ? new Date(user.previous_session_at).toLocaleString() : 'First session'}
                        </div>
                      </div>
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">Timezone</span>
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">Security</h3>
                    {isChangingPassword ? (
                      <form onSubmit={handleChangePassword} className="space-y-4 bg-slate-50 dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 animate-fade-in text-slate-800 dark:text-slate-100">
                        {[
                          { label: 'Current Password', key: 'currentPassword' },
                          { label: 'New Password', key: 'newPassword' },
                          { label: 'Confirm New Password', key: 'confirmPassword' },
                        ].map(({ label, key }) => (
                          <div key={key} className="space-y-2">
                            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">{label}</label>
                            <input
                              type="password"
                              value={passwordForm[key]}
                              onChange={(e) => setPasswordForm({ ...passwordForm, [key]: e.target.value })}
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm h-10 px-3 focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-colors"
                              required
                            />
                          </div>
                        ))}
                        <div className="flex gap-2 pt-2">
                          <button type="submit" className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25">Update Password</button>
                          <button
                            type="button"
                            onClick={() => { setIsChangingPassword(false); setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); }}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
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
                          <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                            <span className="material-symbols-outlined">password</span>
                          </div>
                          <div className="text-left">
                            <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">Change Password</span>
                            <span className="block text-xs text-slate-500 dark:text-slate-400">Update your security credentials</span>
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
      </section>

    </div>
  );
};

export default Account;
