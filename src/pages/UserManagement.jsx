import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Dialog from '../components/ui/Dialog';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import ViewSwitch, { useView } from '../components/ui/ViewSwitch';
import { Skeleton } from '../components/ui/Skeleton';
import { FIELD, ICON_BUTTON, PRIMARY, SECONDARY, SURFACE } from '../components/ui/controls';
import { useToast } from '../context/ToastContext';
import { timeAgo } from '../utils/timeAgo';
const { FEATURE_PERMISSIONS } = require('../shared/rbac');

const API = 'http://localhost:5000/api/data/users';
const USER_FILTER_STORAGE_KEY = 'user_management_filters';
const LANE_SIZE = 8;

const ROLES = [
  { id: 'admin', name: 'Admin', summary: 'Runs the workspace and sees everyone’s work' },
  { id: 'analyst', name: 'Analyst', summary: 'Scans, investigates and reports' },
  { id: 'user', name: 'User', summary: 'Scans and reviews their own devices' },
];

// Labels only. Who may do what is read from src/shared/rbac.js, the same file the server enforces.
const DOORS = [
  ['Look', [['dashboard', 'Overview'], ['deviceDetails', 'Devices'], ['scansHistory', 'Scan history'], ['findingsCenter', 'Findings'], ['auditLogs', 'Audit log'], ['policyView', 'Port policies']]],
  ['Work', [['deviceDiscovery', 'Discover devices'], ['scanConfiguration', 'Run vulnerability scans'], ['shiftReports', 'Write shift reports']]],
  ['Control', [['policyManage', 'Change port policies'], ['deviceMutation', 'Delete devices'], ['vulnerabilityDeleteAll', 'Delete all findings'], ['userManagement', 'Manage people'], ['toolchain', 'Start tools and labs'], ['systemSettings', 'Change system settings']]],
];

const accessFor = (feature, role) => {
  const rule = FEATURE_PERMISSIONS[feature];
  if (!rule?.roles.includes(role)) return 'none';
  if (feature === 'policyView' && role !== 'admin') return 'read';
  if (rule.classification === 'Owner-only' && role !== 'admin') return 'own';
  return 'full';
};
const ACCESS = {
  full: { text: 'Yes', long: 'Full access' },
  own: { text: 'Own only', long: 'Only their own' },
  read: { text: 'View only', long: 'View only' },
  none: { text: 'No', long: 'No access' },
};

const Key = ({ access }) => (
  <span aria-hidden="true" className={`relative inline-block h-3.5 w-3.5 shrink-0 overflow-hidden rounded-full border ${access === 'none' ? 'border-slate-300 dark:border-slate-600' : 'border-primary dark:border-[#75b4ff]'}`}>
    {access === 'full' && <span className="absolute inset-0 bg-primary dark:bg-[#75b4ff]" />}
    {access === 'own' && <span className="absolute inset-y-0 left-0 w-1/2 bg-primary dark:bg-[#75b4ff]" />}
  </span>
);

const savedFilters = () => {
  try { return JSON.parse(localStorage.getItem(USER_FILTER_STORAGE_KEY) || '{}'); } catch { return {}; }
};

const Person = ({ user, isMe, busy, onRole, onRemove }) => (
  <li className="px-4 py-3">
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200">{(user.name || user.email || '?').charAt(0).toUpperCase()}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{user.name}{isMe && <span className="font-normal text-slate-500 dark:text-slate-400"> (you)</span>}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400" title={user.email}>{user.email}</p>
      </div>
    </div>
    <div className="mt-2 flex items-center justify-between gap-1 pl-12">
      <span className="min-w-0 truncate text-xs text-slate-500 dark:text-slate-400">{user.last_session_at ? `Seen ${timeAgo(user.last_session_at).toLowerCase()}` : 'Never signed in'}</span>
      {!isMe && (
        <span className="flex shrink-0 items-center">
          <select
            value={user.role}
            disabled={busy}
            onChange={(event) => onRole(user, event.target.value)}
            aria-label={`Role for ${user.name}`}
            className="h-9 w-[5.5rem] rounded-lg border-transparent bg-transparent py-0 pl-2 pr-8 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus:border-primary focus:ring-primary/30 disabled:opacity-50"
          >
            {ROLES.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
          <button type="button" disabled={busy} onClick={() => onRemove(user)} aria-label={`Remove ${user.name}`} title="Remove" className={`${ICON_BUTTON} hover:text-red-600 dark:hover:text-red-400`}>
            <span className="material-symbols-outlined text-[18px]">person_remove</span>
          </button>
        </span>
      )}
    </div>
  </li>
);

const UserManagement = () => {
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [state, setState] = useState('loading');
  const [searchQuery, setSearchQuery] = useState(() => savedFilters().searchQuery || '');
  const [filterRole, setFilterRole] = useState(() => savedFilters().filterRole || 'All');
  const [showAdd, setShowAdd] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(null);
  const [formError, setFormError] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'user' });
  const [open, setOpen] = useState({});
  const [view, setView] = useView(['people', 'roles']);
  const me = JSON.parse(localStorage.getItem('user') || '{}');

  const load = useCallback(() => fetch(API)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Users failed'))))
    .then((list) => { setUsers(list); setState('ready'); })
    .catch((error) => { console.error(error); setState((now) => (now === 'ready' ? now : 'error')); }), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { localStorage.setItem(USER_FILTER_STORAGE_KEY, JSON.stringify({ searchQuery, filterRole })); }, [searchQuery, filterRole]);

  const send = async (url, options, fallback) => {
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
    if (res.ok) return;
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || fallback);
  };

  const create = async (event) => {
    event.preventDefault();
    setBusy('create');
    setFormError('');
    try {
      await send(API, { method: 'POST', body: JSON.stringify(newUser) }, 'The user could not be created.');
      showToast({ type: 'success', message: `${newUser.name} can now sign in.` });
      setShowAdd(false);
      setNewUser({ name: '', email: '', password: '', role: 'user' });
      await load();
    } catch (error) {
      setFormError(error.message);
    } finally { setBusy(null); }
  };

  const changeRole = async (user, role) => {
    setBusy(user._id);
    try {
      await send(`${API}/${user._id}/role`, { method: 'PUT', body: JSON.stringify({ role }) }, 'The role could not be changed.');
      showToast({ type: 'success', message: `${user.name} is now ${role === 'user' ? 'a user' : `an ${role}`}.` });
      await load();
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    } finally { setBusy(null); }
  };

  const remove = async () => {
    setBusy(removing._id);
    try {
      await send(`${API}/${removing._id}`, { method: 'DELETE' }, 'The user could not be removed.');
      showToast({ type: 'success', message: `${removing.name} was removed.` });
      setRemoving(null);
      await load();
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    } finally { setBusy(null); }
  };

  const lanes = useMemo(() => {
    const text = searchQuery.trim().toLowerCase();
    return ROLES.map((role) => {
      const all = users.filter((user) => (user.role || 'user') === role.id);
      return { ...role, total: all.length, people: all.filter((user) => !text || `${user.name} ${user.email}`.toLowerCase().includes(text)) };
    }).filter((lane) => filterRole === 'All' || lane.name === filterRole);
  }, [users, searchQuery, filterRole]);
  const matches = lanes.reduce((sum, lane) => sum + lane.people.length, 0);
  const columns = { 1: 'md:grid-cols-[13rem_minmax(0,1fr)]', 3: 'md:grid-cols-[13rem_repeat(3,minmax(0,1fr))]' }[lanes.length];

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="People" description={view === 'people' ? 'Everyone stands under the role they hold.' : 'Read down a column to see what a role can do.'}>
        <ViewSwitch label="View" value={view} onChange={setView} options={[['people', 'People', state === 'ready' ? users.length : null], ['roles', 'What roles can do']]} />
        <button type="button" className={PRIMARY} onClick={() => { setFormError(''); setShowAdd(true); }}><span className="material-symbols-outlined text-[18px]">person_add</span>Add new user</button>
      </PageHeader>

      {view === 'people' && state === 'error' ? (
        <div className={SURFACE}><EmptyState icon="sync_problem" title="People could not be loaded" description="The server did not answer. Check that the backend is running." secondaryLabel="Try again" onSecondary={load} /></div>
      ) : (
        <div className={`${SURFACE} overflow-clip`}>
          {view === 'people' && <div className={`grid grid-cols-1 ${columns}`}>
            <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 p-4 md:border-r">
              <div>
                <label htmlFor="people-search" className="mb-1.5 block text-xs text-slate-500 dark:text-slate-400">Find a person</label>
                <input id="people-search" type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Name or email" className={FIELD} />
              </div>
              <div>
                <label htmlFor="role-filter" className="mb-1.5 block text-xs text-slate-500 dark:text-slate-400">Role</label>
                <select id="role-filter" value={filterRole} onChange={(event) => setFilterRole(event.target.value)} className={FIELD}>
                  <option value="All">All roles</option>
                  {ROLES.map((role) => <option key={role.id} value={role.name}>{role.name}</option>)}
                </select>
              </div>
              {state === 'ready' && searchQuery && <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">{matches} {matches === 1 ? 'match' : 'matches'}</p>}
            </div>
            {lanes.map((lane) => {
              const people = open[lane.id] ? lane.people : lane.people.slice(0, LANE_SIZE);
              return (
                <section key={lane.id} className="min-w-0 border-b border-slate-200 dark:border-slate-800 md:border-r md:last:border-r-0">
                  <header className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-4 py-3">
                    <h2 className="flex items-baseline justify-between gap-2 text-base font-medium text-slate-900 dark:text-white">{lane.name}<span className="font-mono text-sm font-normal text-slate-500 dark:text-slate-400">{state === 'ready' ? lane.total : ''}</span></h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{lane.summary}</p>
                  </header>
                  {state === 'loading' ? <div className="space-y-3 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : (
                    <>
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                        {people.map((user) => <Person key={user._id} user={user} isMe={user.email === me.email} busy={busy === user._id} onRole={changeRole} onRemove={setRemoving} />)}
                      </ul>
                      {!lane.people.length && <p className="px-4 py-6 text-sm text-slate-500 dark:text-slate-400">{searchQuery && lane.total ? 'No one here matches.' : `No ${lane.name.toLowerCase()}s yet.`}</p>}
                      {lane.people.length > LANE_SIZE && (
                        <button type="button" onClick={() => setOpen({ ...open, [lane.id]: !open[lane.id] })} className="min-h-11 w-full border-t border-slate-100 dark:border-slate-800 px-4 text-left text-sm font-medium text-primary hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          {open[lane.id] ? 'Show fewer' : `Show ${lane.people.length - LANE_SIZE} more`}
                        </button>
                      )}
                    </>
                  )}
                </section>
              );
            })}
          </div>}

          {view === 'roles' && <table className="w-full table-fixed text-left text-sm">
            <caption className="sr-only">What each role can do</caption>
            <colgroup><col className="w-[40%] md:w-52" />{ROLES.map((lane) => <col key={lane.id} />)}</colgroup>
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/40">
                <th scope="col" className="px-4 py-3 text-xs font-medium text-slate-500 dark:text-slate-400">Can they</th>
                {ROLES.map((lane) => <th key={lane.id} scope="col" className="px-1 py-3 text-sm font-medium text-slate-900 dark:text-white md:px-4">{lane.name}</th>)}
              </tr>
            </thead>
            {DOORS.map(([group, doors]) => (
              <tbody key={group} className="border-b border-slate-200 dark:border-slate-800 last:border-b-0">
                <tr><th scope="rowgroup" colSpan={ROLES.length + 1} className="px-4 pb-1 pt-4 text-xs font-medium text-slate-500 dark:text-slate-400">{group}</th></tr>
                {doors.map(([feature, label]) => (
                  <tr key={feature} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <th scope="row" className="px-4 py-2 font-normal text-slate-700 dark:text-slate-200 md:border-r md:border-slate-200 md:dark:border-slate-800">{label}</th>
                    {ROLES.map((lane) => {
                      const access = accessFor(feature, lane.id);
                      return (
                        <td key={lane.id} className="px-1 py-2 md:border-r md:border-slate-200 md:px-4 md:last:border-r-0 md:dark:border-slate-800">
                          <span className="flex items-center gap-2" title={ACCESS[access].long}>
                            <Key access={access} />
                            <span className={`text-xs sm:text-sm ${access === 'none' ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>{ACCESS[access].text}</span>
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr aria-hidden="true"><td className="h-2 md:border-r md:border-slate-200 md:dark:border-slate-800" />{ROLES.map((lane) => <td key={lane.id} className="md:border-r md:border-slate-200 md:last:border-r-0 md:dark:border-slate-800" />)}</tr>
              </tbody>
            ))}
          </table>}
        </div>
      )}

      {showAdd && (
        <Dialog title="Add new user" onClose={() => setShowAdd(false)} busy={busy === 'create'}>
          <form onSubmit={create} className="mt-4 space-y-4">
            {[['name', 'Full name', 'text'], ['email', 'Email address', 'email'], ['password', 'Temporary password', 'password']].map(([key, label, type]) => (
              <div key={key}>
                <label htmlFor={`new-${key}`} className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">{label}</label>
                <input id={`new-${key}`} type={type} required minLength={key === 'password' ? 6 : undefined} autoComplete={key === 'password' ? 'new-password' : 'off'} data-autofocus={key === 'name' ? '' : undefined} value={newUser[key]} onChange={(event) => setNewUser({ ...newUser, [key]: event.target.value })} className={FIELD} />
                {key === 'password' && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">At least 6 characters. They can change it in their account.</p>}
              </div>
            ))}
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">Role</legend>
              <div className="space-y-2">
                {[...ROLES].reverse().map((role) => (
                  <label key={role.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${newUser.role === role.id ? 'border-primary bg-primary/5 dark:bg-primary/10' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                    <input type="radio" name="role" value={role.id} checked={newUser.role === role.id} onChange={() => setNewUser({ ...newUser, role: role.id })} className="mt-0.5 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0b6bd0] focus:ring-primary/30" />
                    <span className="text-sm"><span className="block font-medium text-slate-900 dark:text-white">{role.name}</span><span className="text-slate-500 dark:text-slate-400">{role.summary}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            {formError && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{formError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className={SECONDARY} onClick={() => setShowAdd(false)} disabled={busy === 'create'}>Cancel</button>
              <button type="submit" className={PRIMARY} disabled={busy === 'create'}>{busy === 'create' ? 'Creating…' : 'Create user'}</button>
            </div>
          </form>
        </Dialog>
      )}

      {removing && (
        <ConfirmDialog title={`Remove ${removing.name}?`} confirmLabel="Remove user" busyLabel="Removing…" busy={busy === removing._id} onConfirm={remove} onClose={() => setRemoving(null)}>
          They will no longer be able to sign in. This cannot be undone.
        </ConfirmDialog>
      )}
    </div>
  );
};

export default UserManagement;
