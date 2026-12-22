import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import MailRoute from '../components/settings/MailRoute';
import { Section, Setting, Switch } from '../components/settings/parts';
import Dialog from '../components/ui/Dialog';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import PageHeader from '../components/ui/PageHeader';
import { DANGER, FIELD, PRIMARY, SECONDARY, SEGMENT, SEGMENT_OFF, SEGMENT_ON } from '../components/ui/controls';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { clock, shortDate } from '../utils/dates';
import { downloadText } from '../utils/download';
import { parseTarget } from '../utils/ipRange';
import { DEFAULT_SCANS } from '../utils/scanKinds';

const { canAccessFeature } = require('../shared/rbac');

const API = 'http://localhost:5000/api';
const ROLE = { admin: 'Administrator', analyst: 'Security analyst', user: 'Standard user' };
const PROVIDERS = {
  'smtp.gmail.com': ['Gmail or Google Workspace', 465, true],
  'smtp.office365.com': ['Outlook or Microsoft 365', 587, false],
  'smtp.mail.yahoo.com': ['Yahoo Mail', 465, true],
  'smtp.sendgrid.net': ['SendGrid', 587, false],
  'smtp.mailgun.org': ['Mailgun', 587, false],
};
const START = {
  alerts: { emailNotificationsEnabled: true, emailOnSuccess: true, emailOnFailure: true, emailOnCriticalVuln: true },
  scan: { defaultScanType: 'Quick', targetRange: '192.168.0.0/24', timeout: 30, maxConcurrentScans: 5 },
  general: { systemName: 'CyberGuard', organizationName: '' },
  smtp: { host: '', port: 587, secure: false, user: '', password: '', enabled: false, passwordSet: false },
  retention: { scanHistoryDays: 0 },
};
const pick = (shape, from = {}) => Object.fromEntries(Object.keys(shape).map((key) => [key, from?.[key] ?? shape[key]]));
const session = (value, none) => (value && !Number.isNaN(new Date(value).getTime()) ? `${shortDate(value)}, ${clock(value)}` : none);
const readError = async (response, fallback) => (await response.json().catch(() => ({}))).error || fallback;
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const Settings = () => {
  const { darkMode, toggleDarkMode } = useTheme();
  const { showToast } = useToast();
  const location = useLocation();
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || '{}'));
  const userId = user.id || user._id;
  const isAdmin = canAccessFeature(user, 'systemSettings');
  const canData = canAccessFeature(user, 'systemDataManagement');
  const [form, setForm] = useState(() => ({ ...START, alerts: pick(START.alerts, user.notificationPreferences) }));
  const [saved, setSaved] = useState(form);
  const [state, setState] = useState('loading');
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState({});
  const [active, setActive] = useState('you');
  const [working, setWorking] = useState('');
  const [backup, setBackup] = useState(null);
  const [wiping, setWiping] = useState(false);
  const [typed, setTyped] = useState('');
  const file = useRef(null);
  const page = useRef(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [alerts, config] = await Promise.all([
        userId ? fetch(`${API}/auth/users/${userId}/preferences`) : null,
        isAdmin ? fetch(`${API}/data/system/config`) : null,
      ]);
      if ((alerts && !alerts.ok) || (config && !config.ok)) throw new Error('settings');
      const mine = alerts ? await alerts.json() : {};
      const system = config ? await config.json() : {};
      const next = {
        alerts: pick(START.alerts, mine.notificationPreferences),
        scan: pick(START.scan, system.scanPreferences),
        general: pick(START.general, system.general),
        smtp: { ...pick(START.smtp, system.smtp), password: '' },
        retention: pick(START.retention, system.dataRetention),
      };
      setForm(next);
      setSaved(next);
      setState('ready');
    } catch {
      setState('failed');
    }
  }, [userId, isAdmin]);
  useEffect(() => { load(); }, [load]);

  const sections = [
    ['you', 'You'], ['look', 'Appearance'], ['email', 'Email alerts'],
    ...(isAdmin ? [['server', 'Mail server'], ['scans', 'Scans'], ['system', 'System']] : []),
    ...(canData ? [['data', 'Data']] : []),
  ];
  const ids = sections.map(([id]) => id).join();

  // Mark the section being read in the index.
  useEffect(() => {
    if (state !== 'ready') return undefined;
    const scroller = page.current?.closest('main');
    if (!scroller) return undefined;
    const update = () => {
      const top = scroller.getBoundingClientRect().top + 140;
      const list = ids.split(',');
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4 && scroller.scrollTop > 0;
      setActive(atEnd ? list[list.length - 1] : list.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= top).pop() || list[0]);
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    return () => scroller.removeEventListener('scroll', update);
  }, [state, ids]);
  useEffect(() => {
    if (state === 'ready' && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [state, location.hash]);

  const set = (group, change) => { setForm((now) => ({ ...now, [group]: { ...now[group], ...change } })); setProblems({}); };
  const changed = (group, ...keys) => keys.some((key) => form[group][key] !== saved[group][key]);
  const edits = Object.keys(form).flatMap((group) => Object.keys(form[group]).filter((key) => changed(group, key)).map((key) => `${group}.${key}`));
  const dirty = edits.length;

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const check = () => {
    const found = {};
    if (!isAdmin) return found;
    if (!form.scan.targetRange.trim()) found.targetRange = 'Enter a range, such as 192.168.1.0/24.';
    else if (/[/]/.test(form.scan.targetRange) && !parseTarget(form.scan.targetRange)) found.targetRange = 'That is not a valid range.';
    if (!(Number(form.scan.timeout) >= 1)) found.timeout = 'Enter 1 or more.';
    if (!(Number(form.scan.maxConcurrentScans) >= 1)) found.maxConcurrentScans = 'Enter 1 or more.';
    if (form.smtp.enabled) {
      if (!form.smtp.host.trim()) found.host = 'Enter the server address.';
      if (!(Number(form.smtp.port) >= 1 && Number(form.smtp.port) <= 65535)) found.port = 'Enter a port from 1 to 65535.';
      if (!form.smtp.user.trim()) found.user = 'Enter the account that sends the emails.';
      if (!form.smtp.password && !form.smtp.passwordSet) found.password = 'Enter the password for that account.';
    }
    return found;
  };

  const save = async (event) => {
    event?.preventDefault();
    const found = check();
    setProblems(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => page.current.querySelector('[role=alert]')?.scrollIntoView({ block: 'center' }));
      return;
    }
    setSaving(true);
    const touched = (group) => edits.some((edit) => edit.startsWith(`${group}.`));
    try {
      if (touched('alerts')) {
        const response = await fetch(`${API}/auth/users/${userId}/preferences`, json('PUT', { notificationPreferences: form.alerts }));
        if (!response.ok) throw new Error(await readError(response, 'Your email alerts were not saved.'));
        const { notificationPreferences } = await response.json();
        const next = { ...user, notificationPreferences };
        setUser(next);
        localStorage.setItem('user', JSON.stringify(next));
        window.dispatchEvent(new Event('userUpdated'));
        setSaved((now) => ({ ...now, alerts: form.alerts }));
      }
      const body = {};
      if (touched('scan')) body.scanPreferences = { ...form.scan, targetRange: form.scan.targetRange.trim(), timeout: Number(form.scan.timeout), maxConcurrentScans: Number(form.scan.maxConcurrentScans) };
      if (touched('general')) body.general = form.general;
      if (touched('smtp')) { const { passwordSet, ...mail } = form.smtp; body.smtp = { ...mail, port: Number(mail.port) }; }
      if (touched('retention')) body.dataRetention = form.retention;
      if (Object.keys(body).length) {
        const response = await fetch(`${API}/data/system/config`, json('PUT', body));
        if (!response.ok) throw new Error(await readError(response, 'The system settings were not saved.'));
        const config = await response.json();
        const next = { ...form, scan: pick(START.scan, config.scanPreferences), general: pick(START.general, config.general), smtp: { ...pick(START.smtp, config.smtp), password: '' }, retention: pick(START.retention, config.dataRetention) };
        setForm(next);
        setSaved(next);
        localStorage.setItem('scanPreferences', JSON.stringify(next.scan));
      }
      showToast({ message: 'Settings saved.', type: 'success' });
    } catch (problem) {
      showToast({ message: problem.message === 'Failed to fetch' ? 'The server did not answer. Nothing was lost, so try again.' : problem.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const download = async () => {
    setWorking('export');
    try {
      const response = await fetch(`${API}/data/system/export`);
      if (!response.ok) throw new Error('export');
      downloadText(JSON.stringify(await response.json(), null, 2), `cyberguard-backup-${new Date().toISOString().slice(0, 10)}.json`);
      showToast({ message: 'Backup downloaded.', type: 'success' });
    } catch {
      showToast({ message: 'The backup could not be made.', type: 'error' });
    } finally {
      setWorking('');
    }
  };

  // Read the file first, so the question can say what is about to replace what.
  const readBackup = async (event) => {
    const chosen = event.target.files[0];
    event.target.value = '';
    if (!chosen) return;
    try {
      const data = JSON.parse(await chosen.text());
      const parts = ['users', 'devices', 'scans', 'vulnerabilities', 'policies'].filter((key) => Array.isArray(data?.[key]));
      if (!parts.length) throw new Error('shape');
      setBackup({ name: chosen.name, data, counts: parts.map((key) => `${data[key].length} ${key === 'vulnerabilities' ? 'findings' : key}`).join(', '), noUsers: !data.users?.length });
    } catch {
      showToast({ message: 'That file is not a CyberGuard backup.', type: 'error' });
    }
  };
  const restore = async () => {
    setWorking('import');
    try {
      const response = await fetch(`${API}/data/system/import`, json('POST', backup.data));
      if (!response.ok) throw new Error(await readError(response, 'The backup could not be restored.'));
      showToast({ message: 'Backup restored. Loading it now.', type: 'success' });
      setTimeout(() => window.location.reload(), 1200);
    } catch (problem) {
      showToast({ message: problem.message, type: 'error' });
      setWorking('');
      setBackup(null);
    }
  };

  const wipe = async () => {
    setWorking('wipe');
    try {
      const results = await Promise.all(['devices', 'scans', 'policies'].map((part) => fetch(`${API}/data/${part}`, { method: 'DELETE' })));
      if (results.some(({ ok }) => !ok)) throw new Error('wipe');
      showToast({ message: 'Devices, scans, findings and policies were deleted.', type: 'success' });
    } catch {
      showToast({ message: 'Not everything was deleted. Try again.', type: 'error' });
    } finally {
      setWorking('');
      setWiping(false);
      setTyped('');
    }
  };

  const { alerts, scan, general, smtp, retention } = form;
  const events = alerts.emailNotificationsEnabled ? [alerts.emailOnSuccess, alerts.emailOnFailure, alerts.emailOnCriticalVuln].filter(Boolean).length : 0;
  const mailReady = !isAdmin || !smtp.enabled || Boolean(smtp.host && smtp.user && (smtp.password || smtp.passwordSet));
  const range = parseTarget(scan.targetRange);
  const size = range ? range.end - range.start + 1 : null;
  const known = Object.keys(PROVIDERS).includes(smtp.host);
  const chooseProvider = (host) => set('smtp', PROVIDERS[host] ? { host, port: PROVIDERS[host][1], secure: PROVIDERS[host][2] } : { host: '', port: 587, secure: false });

  return (
    <div ref={page} className="space-y-7 animate-fade-in">
      <PageHeader title="Settings" description={isAdmin ? 'Your own preferences first, then what applies to everyone.' : 'Your own preferences.'} />
      {state === 'loading' && <div role="status" aria-label="Loading settings" className="grid gap-10 lg:grid-cols-[11rem_minmax(0,46rem)]"><div className="hidden h-60 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70 lg:block" /><div className="h-[32rem] animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70" /></div>}
      {state === 'failed' && <p role="alert" className="text-sm text-slate-700 dark:text-slate-200">Your settings could not be loaded. <button type="button" onClick={load} className="min-h-10 font-medium text-primary underline underline-offset-2">Try again</button></p>}
      {state === 'ready' && (
        <div className="grid items-start gap-x-12 gap-y-6 lg:grid-cols-[11rem_minmax(0,46rem)]">
          <nav aria-label="Settings sections" className="-mx-1 flex overflow-x-auto lg:sticky lg:top-6 lg:mx-0 lg:block lg:border-l lg:border-slate-300 lg:dark:border-slate-700">
            {sections.map(([id, label]) => (
              <a key={id} href={`#${id}`} onClick={(event) => { event.preventDefault(); document.getElementById(id).scrollIntoView(); window.history.replaceState(window.history.state, '', `#${id}`); }} aria-current={active === id ? 'true' : undefined} className={`flex min-h-10 shrink-0 items-center whitespace-nowrap px-3 text-sm transition-colors lg:-ml-px lg:border-l-2 lg:pl-4 ${active === id ? 'font-medium text-slate-900 dark:text-white lg:border-slate-900 lg:dark:border-white' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}>{label}</a>
            ))}
          </nav>

          <form onSubmit={save} noValidate className="min-w-0">
            <Section id="you" title="You">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-base font-medium text-slate-900 dark:text-white">{user.name}</p>
                  <p className="break-all text-sm text-slate-600 dark:text-slate-300">{user.email}</p>
                </div>
                <Link to="/account" className={SECONDARY}>Name, photo and password</Link>
              </div>
              <dl className="mt-5 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
                {[['Role', ROLE[user.role] || user.role], ['Signed in', session(user.last_session_at, 'Not recorded')], ['Time before that', session(user.previous_session_at, 'This is your first session')], ['Scanning tools', user.environment_setup_completed ? 'Set up' : user.environment_setup_required ? 'Setup needed' : 'Setup not finished']].map(([term, value]) => <div key={term}><dt className="text-slate-600 dark:text-slate-300">{term}</dt><dd className="mt-0.5 font-medium text-slate-900 dark:text-white">{value}</dd></div>)}
              </dl>
            </Section>

            <Section id="look" title="Appearance">
              <Setting label="Theme" hint="Kept in this browser and applied at once.">
                <div role="group" aria-label="Theme" className="inline-flex rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
                  {[[false, 'Light'], [true, 'Dark']].map(([dark, label]) => <button key={label} type="button" aria-pressed={darkMode === dark} onClick={() => darkMode !== dark && toggleDarkMode()} className={`${SEGMENT} px-5 ${darkMode === dark ? SEGMENT_ON : SEGMENT_OFF}`}>{label}</button>)}
                </div>
              </Setting>
            </Section>

            <Section id="email" title="Email alerts" text="Choose which scan results are worth an email to you.">
              <MailRoute events={events} serverOk={mailReady} inbox={user.email} server={!isAdmin ? 'Managed by an administrator' : !smtp.enabled ? 'Set in the .env file' : mailReady ? smtp.host : 'Not finished yet'} />
              <Setting label="Send me emails" hint="Turns all of them on or off." changed={changed('alerts', 'emailNotificationsEnabled')}><Switch label="Send me emails" checked={alerts.emailNotificationsEnabled} onChange={(value) => set('alerts', { emailNotificationsEnabled: value })} /></Setting>
              {[['emailOnSuccess', 'A scan finished', 'It ran to the end without trouble.'], ['emailOnFailure', 'A scan failed', 'It stopped before the end.'], ['emailOnCriticalVuln', 'Something critical was found', 'The scan finished and has critical findings.']].map(([key, label, hint]) => (
                <Setting key={key} label={label} hint={hint} changed={changed('alerts', key)}><Switch label={label} disabled={!alerts.emailNotificationsEnabled} checked={alerts[key]} onChange={(value) => set('alerts', { [key]: value })} /></Setting>
              ))}
            </Section>

            {isAdmin && (
              <>
                <Section id="server" title="Mail server" text="Where emails to everyone are sent from.">
                  <Setting label="Use my own server" hint="When off, the settings in the .env file are used." changed={changed('smtp', 'enabled')}><Switch label="Use my own server" checked={smtp.enabled} onChange={(value) => set('smtp', { enabled: value })} /></Setting>
                  {smtp.enabled && (
                    <>
                      <Setting label="Provider" htmlFor="provider" hint="Fills in the address and port." changed={changed('smtp', 'host')}>
                        <select id="provider" value={known ? smtp.host : 'custom'} onChange={(event) => chooseProvider(event.target.value)} className={`${FIELD} sm:w-72`}><option value="custom">Another server</option>{Object.entries(PROVIDERS).map(([host, [label]]) => <option key={host} value={host}>{label}</option>)}</select>
                      </Setting>
                      {!known && (
                        <>
                          <Setting label="Address" htmlFor="host" changed={changed('smtp', 'host')} problem={problems.host}><input id="host" value={smtp.host} onChange={(event) => set('smtp', { host: event.target.value })} placeholder="smtp.example.com" className={`${FIELD} font-mono sm:w-72`} /></Setting>
                          <Setting label="Port" htmlFor="port" hint="Usually 587, or 465 with TLS." changed={changed('smtp', 'port')} problem={problems.port}><input id="port" type="number" min="1" max="65535" value={smtp.port} onChange={(event) => set('smtp', { port: event.target.value })} className={`${FIELD} sm:w-28`} /></Setting>
                          <Setting label="TLS from the start" hint="On for port 465. Port 587 switches to TLS by itself." changed={changed('smtp', 'secure')}><Switch label="TLS from the start" checked={smtp.secure} onChange={(value) => set('smtp', { secure: value })} /></Setting>
                        </>
                      )}
                      <Setting label="Account" htmlFor="mail-user" hint="Emails come from this address." changed={changed('smtp', 'user')} problem={problems.user}><input id="mail-user" autoComplete="off" value={smtp.user} onChange={(event) => set('smtp', { user: event.target.value })} placeholder="alerts@example.com" className={`${FIELD} sm:w-72`} /></Setting>
                      <Setting label="Password" htmlFor="mail-password" hint={smtp.passwordSet ? 'One is stored. It is never shown, but you can replace it.' : 'Gmail needs an app password here.'} changed={changed('smtp', 'password')} problem={problems.password}><input id="mail-password" type="password" autoComplete="new-password" value={smtp.password} onChange={(event) => set('smtp', { password: event.target.value })} placeholder={smtp.passwordSet ? 'Leave empty to keep it' : ''} className={`${FIELD} sm:w-72`} /></Setting>
                    </>
                  )}
                </Section>

                <Section id="scans" title="Scans" text="What Device discovery starts with.">
                  <Setting label="Network range" htmlFor="range" hint={size ? `${size.toLocaleString('en-US')} ${size === 1 ? 'address' : 'addresses'} in every scan` : 'A range such as 192.168.1.0/24'} changed={changed('scan', 'targetRange')} problem={problems.targetRange}><input id="range" value={scan.targetRange} onChange={(event) => set('scan', { targetRange: event.target.value })} className={`${FIELD} font-mono sm:w-72`} /></Setting>
                  <Setting label="Kind of scan" htmlFor="kind" changed={changed('scan', 'defaultScanType')}><select id="kind" value={scan.defaultScanType} onChange={(event) => set('scan', { defaultScanType: event.target.value })} className={`${FIELD} sm:w-72`}>{Object.entries(DEFAULT_SCANS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Setting>
                  <Setting label="Timeout in seconds" htmlFor="timeout" hint="Stored only. Scans do not use it yet." changed={changed('scan', 'timeout')} problem={problems.timeout}><input id="timeout" type="number" min="1" value={scan.timeout} onChange={(event) => set('scan', { timeout: event.target.value })} className={`${FIELD} sm:w-28`} /></Setting>
                  <Setting label="Scans at the same time" htmlFor="parallel" hint="Stored only. Scans do not use it yet." changed={changed('scan', 'maxConcurrentScans')} problem={problems.maxConcurrentScans}><input id="parallel" type="number" min="1" value={scan.maxConcurrentScans} onChange={(event) => set('scan', { maxConcurrentScans: event.target.value })} className={`${FIELD} sm:w-28`} /></Setting>
                </Section>

                <Section id="system" title="System">
                  <Setting label="System name" htmlFor="system-name" hint="Stored only. The app does not show it yet." changed={changed('general', 'systemName')}><input id="system-name" value={general.systemName} onChange={(event) => set('general', { systemName: event.target.value })} className={`${FIELD} sm:w-72`} /></Setting>
                  <Setting label="Organization" htmlFor="organization" hint="Stored only. The app does not show it yet." changed={changed('general', 'organizationName')}><input id="organization" value={general.organizationName} onChange={(event) => set('general', { organizationName: event.target.value })} className={`${FIELD} sm:w-72`} /></Setting>
                  <Setting label="Keep scans for" htmlFor="retention" hint="Older scans are deleted by themselves, for everyone." changed={changed('retention', 'scanHistoryDays')}><select id="retention" value={retention.scanHistoryDays} onChange={(event) => set('retention', { scanHistoryDays: Number(event.target.value) })} className={`${FIELD} sm:w-72`}>{[[0, 'Forever'], [30, '30 days'], [60, '60 days'], [90, '90 days'], [365, '1 year']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Setting>
                </Section>
              </>
            )}

            {canData && (
              <Section id="data" title="Data">
                <Setting label="Download a backup" hint="People, devices, scans, findings and policies in one file. It holds password hashes, so store it somewhere private."><button type="button" disabled={Boolean(working)} onClick={download} className={SECONDARY}>{working === 'export' ? 'Preparing…' : 'Download'}</button></Setting>
                <Setting label="Restore a backup" hint="Replaces everything here with what is in the file."><input ref={file} type="file" accept=".json" aria-label="Backup file" onChange={readBackup} className="hidden" /><button type="button" disabled={Boolean(working)} onClick={() => file.current.click()} className={SECONDARY}>Choose a file</button></Setting>
                <Setting label="Delete all network data" hint="Devices, scans, findings and policies. Accounts, reports and settings stay."><button type="button" disabled={Boolean(working)} onClick={() => setWiping(true)} className={DANGER}>Delete all</button></Setting>
              </Section>
            )}

            {dirty > 0 && (
              <div role="region" aria-label="Unsaved changes" className="sticky bottom-4 z-20 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 py-3 pl-5 pr-3 text-white shadow-lg animate-fade-in dark:border dark:border-slate-600 dark:bg-slate-800">
                <p className="text-sm">{dirty} {dirty === 1 ? 'change' : 'changes'} not saved</p>
                <div className="flex gap-2">
                  <button type="button" disabled={saving} onClick={() => { setForm(saved); setProblems({}); }} className="min-h-10 rounded-lg px-4 text-sm font-medium text-white transition-colors hover:bg-slate-700 focus-visible:outline-white disabled:opacity-50">Undo</button>
                  <button type="submit" disabled={saving} className={`${PRIMARY} focus-visible:outline-white`}>{saving ? 'Saving…' : 'Save'}</button>
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {backup && (
        <ConfirmDialog title="Replace everything with this backup?" confirmLabel="Replace everything" busyLabel="Restoring…" busy={working === 'import'} onConfirm={restore} onClose={() => setBackup(null)}>
          <p><span className="break-all font-medium text-slate-900 dark:text-white">{backup.name}</span> holds {backup.counts}. All current data is deleted first, accounts included.</p>
          {backup.noUsers && <p className="mt-2 font-medium text-red-700 dark:text-red-400">This file has no accounts in it, so nobody would be able to sign in afterwards.</p>}
        </ConfirmDialog>
      )}
      {wiping && (
        <Dialog title="Delete all network data?" busy={working === 'wipe'} onClose={() => { setWiping(false); setTyped(''); }}>
          <form onSubmit={(event) => { event.preventDefault(); if (typed.trim().toLowerCase() === 'delete') wipe(); }}>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">Every device, scan, finding and policy is removed for everyone. This cannot be undone.</p>
            <label className="mt-4 block text-sm font-medium text-slate-900 dark:text-white">Type delete to confirm<input data-autofocus value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" className={`${FIELD} mt-1.5`} /></label>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" disabled={working === 'wipe'} onClick={() => { setWiping(false); setTyped(''); }} className={SECONDARY}>Cancel</button>
              <button type="submit" disabled={working === 'wipe' || typed.trim().toLowerCase() !== 'delete'} className="inline-flex min-h-10 items-center rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">{working === 'wipe' ? 'Deleting…' : 'Delete all'}</button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
};

export default Settings;
