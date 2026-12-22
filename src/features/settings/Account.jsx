import React, { useState } from 'react';
import PageHeader from '../../ui/PageHeader';
import { FIELD, PRIMARY, SECONDARY, SURFACE } from '../../ui/controls';
import { useToast } from '../../ui/ToastContext';
import { shortDate } from '../../lib/dates';
import { canAccessFeature } from '../../../shared/rbac.js';
import { API_ORIGIN } from '../../lib/api';

const ROLE = { admin: 'Administrator', analyst: 'Security analyst', user: 'Standard user' };
const NO_PASSWORD = { currentPassword: '', newPassword: '', confirmPassword: '' };
const MAX_PHOTO = 1024 * 1024;

// The areas printed on the pass, read from the same rules the server enforces.
const AREAS = [
  ['dashboard', 'Overview'], ['deviceDiscovery', 'Devices'], ['scanConfiguration', 'Vulnerability scans'],
  ['findingsCenter', 'Findings'], ['shiftReports', 'Shift reports'], ['policyManage', 'Change policies'],
  ['userManagement', 'Manage people'], ['toolchain', 'Tools and labs'], ['systemSettings', 'System settings'],
];

const Account = () => {
  const { showToast } = useToast();
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || '{}'));
  const [name, setName] = useState(user.name || '');
  const [photo, setPhoto] = useState(user.avatar || '');
  const [passwords, setPasswords] = useState(NO_PASSWORD);
  const [passwordError, setPasswordError] = useState('');
  const [saving, setSaving] = useState(false);
  const changed = name.trim() !== (user.name || '') || photo !== (user.avatar || '');
  const mismatch = passwords.confirmPassword && passwords.newPassword !== passwords.confirmPassword;
  const id = String(user._id || user.id || '');

  const pickPhoto = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_PHOTO) { showToast({ type: 'error', message: 'Choose a photo smaller than 1 MB.' }); return; }
    const reader = new FileReader();
    reader.onloadend = () => setPhoto(reader.result);
    reader.readAsDataURL(file);
  };

  const save = (event) => {
    event.preventDefault();
    try {
      const next = { ...user, name: name.trim(), avatar: photo };
      localStorage.setItem('user', JSON.stringify(next));
      setUser(next);
      window.dispatchEvent(new Event('userUpdated'));
      showToast({ type: 'success', message: 'Your pass was updated in this browser.' });
    } catch (error) {
      showToast({ type: 'error', message: 'Your changes could not be saved in this browser.' });
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    if (passwords.newPassword !== passwords.confirmPassword) { setPasswordError('The new passwords do not match.'); return; }
    setPasswordError('');
    setSaving(true);
    try {
      const response = await fetch(`${API_ORIGIN}/api/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, currentPassword: passwords.currentPassword, newPassword: passwords.newPassword }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'The password could not be changed.');
      showToast({ type: 'success', message: 'Password updated.' });
      setPasswords(NO_PASSWORD);
    } catch (error) {
      setPasswordError(error.message);
    } finally { setSaving(false); }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="My account" description="This is your pass to CyberGuard, and the areas it opens." />

      <div className="grid items-start gap-8 lg:grid-cols-[21rem_minmax(0,1fr)] xl:gap-12">
        <article aria-label="Your access pass" className="relative mx-auto w-full max-w-[21rem] pt-10 lg:sticky lg:top-4">
          {/* strap and clip */}
          <span aria-hidden="true" className="absolute left-1/2 top-0 h-9 w-8 -translate-x-1/2 bg-primary" />
          <span aria-hidden="true" className="absolute left-1/2 top-7 z-10 h-9 w-4 -translate-x-1/2 rounded-md border-2 border-slate-400 dark:border-slate-500 bg-slate-200 dark:bg-slate-600" />
          <div className="overflow-hidden rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg shadow-slate-950/5">
            <div className="flex justify-center pb-3 pt-4"><span aria-hidden="true" className="h-3.5 w-16 rounded-full border border-slate-300 dark:border-slate-700 bg-background-light dark:bg-background-dark" /></div>
            <div className="px-6 pb-6">
              <div className="flex items-center justify-between text-sm"><span className="font-semibold text-slate-900 dark:text-white">CyberGuard</span><span className="font-mono text-xs text-slate-500 dark:text-slate-400" title="Last characters of your account ID">{id.slice(-8)}</span></div>
              <div className="mt-5 flex aspect-[5/4] items-center justify-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                {photo ? <img src={photo} alt={`${user.name}`} className="h-full w-full object-cover" /> : <span className="text-8xl font-medium text-slate-400 dark:text-slate-500">{(name || user.email || '?').charAt(0).toUpperCase()}</span>}
              </div>
              <p className="mt-5 break-words text-2xl font-semibold leading-tight tracking-tight text-slate-900 dark:text-white">{name || 'No name'}</p>
              <p className="mt-1 break-all text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>
            <p className="bg-primary px-6 py-3 text-base font-medium text-white">{ROLE[user.role] || ROLE.user}</p>
            <ul className="space-y-1.5 px-6 py-5 text-sm">
              {AREAS.map(([feature, label]) => {
                const allowed = canAccessFeature(user, feature);
                return (
                  <li key={feature} className={`flex items-center justify-between gap-3 ${allowed ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                    {label}
                    <span className="flex items-center gap-1.5 text-xs">{allowed ? 'Open' : 'Locked'}<span className={`material-symbols-outlined text-[16px] ${allowed ? 'text-primary' : ''}`}>{allowed ? 'lock_open' : 'lock'}</span></span>
                  </li>
                );
              })}
            </ul>
            <dl className="grid grid-cols-2 gap-3 border-t border-dashed border-slate-300 dark:border-slate-700 px-6 py-4 text-xs">
              <div><dt className="text-slate-500 dark:text-slate-400">Last visit</dt><dd className="mt-0.5 text-slate-900 dark:text-white">{user.previous_session_at ? shortDate(user.previous_session_at) : 'First visit'}</dd></div>
              <div className="min-w-0"><dt className="text-slate-500 dark:text-slate-400">Timezone</dt><dd className="mt-0.5 truncate text-slate-900 dark:text-white">{Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')}</dd></div>
            </dl>
          </div>
        </article>

        <div className="space-y-6 lg:pt-10">
          <section className={`${SURFACE} p-5 sm:p-6`}>
            <h2 className="text-base font-medium text-slate-900 dark:text-white">What the pass says</h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Your pass changes as you type. The name and photo are kept in this browser only.</p>
            <form onSubmit={save} className="mt-5 max-w-md space-y-4">
              <div>
                <label htmlFor="account-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Full name</label>
                <input id="account-name" required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className={FIELD} />
              </div>
              <div>
                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Photo</span>
                <div className="flex flex-wrap gap-2">
                  <label className={`${SECONDARY} cursor-pointer focus-within:ring-2 focus-within:ring-primary`}>{photo ? 'Change photo' : 'Choose photo'}<input type="file" accept="image/*" className="sr-only" onChange={pickPhoto} /></label>
                  {photo && <button type="button" className={SECONDARY} onClick={() => setPhoto('')}>Remove photo</button>}
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button type="submit" disabled={!changed || !name.trim()} className={PRIMARY}>Save changes</button>
                {changed && <button type="button" className={SECONDARY} onClick={() => { setName(user.name || ''); setPhoto(user.avatar || ''); }}>Undo</button>}
              </div>
            </form>
          </section>

          <section className={`${SURFACE} p-5 sm:p-6`}>
            <h2 className="text-base font-medium text-slate-900 dark:text-white">Change password</h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">You stay signed in here after changing it.</p>
            <form onSubmit={changePassword} className="mt-5 max-w-md space-y-4">
              {[['currentPassword', 'Current password', 'current-password'], ['newPassword', 'New password', 'new-password'], ['confirmPassword', 'Repeat new password', 'new-password']].map(([key, label, complete]) => (
                <div key={key}>
                  <label htmlFor={key} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">{label}</label>
                  <input id={key} type="password" required minLength={key === 'currentPassword' ? undefined : 8} autoComplete={complete} aria-invalid={key === 'confirmPassword' && !!mismatch} value={passwords[key]} onChange={(event) => { setPasswordError(''); setPasswords({ ...passwords, [key]: event.target.value }); }} className={FIELD} />
                  {key === 'newPassword' && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">At least 8 characters.</p>}
                  {key === 'confirmPassword' && mismatch && <p className="mt-1 text-xs text-red-700 dark:text-red-400">Does not match the new password yet.</p>}
                </div>
              ))}
              {passwordError && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{passwordError}</p>}
              <button type="submit" disabled={saving} className={PRIMARY}>{saving ? 'Updating…' : 'Update password'}</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Account;
