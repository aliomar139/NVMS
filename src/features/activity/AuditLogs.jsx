import React, { useCallback, useEffect, useMemo, useState } from 'react';
import EmptyState from '../../ui/EmptyState';
import PageHeader from '../../ui/PageHeader';
import { Skeleton } from '../../ui/Skeleton';
import { FIELD, SECONDARY, SURFACE } from '../../ui/controls';
import { clock, dayKey, monthShort, shortDate, weekdayName } from '../../lib/dates';
import { API_ORIGIN } from '../../lib/api';

const API = `${API_ORIGIN}/api/data`;
const AUDIT_FILTER_STORAGE_KEY = 'audit_logs_filter';
const PAGE_SIZE = 15;
const FILTERS = ['All', 'Info', 'Warning', 'Error', 'Success'];

const MARK = {
  info: 'bg-slate-400 dark:bg-slate-500',
  success: 'bg-emerald-600 dark:bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-red-600 dark:bg-red-500',
};
const MARK_LABEL = { info: 'Info', success: 'Success', warning: 'Warning', error: 'Error' };

// Every line reads as a sentence: who, did what, to what.
const buildEntries = ({ scans, devices, policies, users }) => {
  const entries = [];
  const add = (id, when, user, action, target, type, device = false) => {
    const timestamp = new Date(when || NaN);
    if (!Number.isNaN(timestamp.getTime())) entries.push({ id, timestamp, user, action, target: target || 'unknown', type, device });
  };
  scans.forEach((scan) => {
    const kind = scan.scan_type || 'scan';
    add(`scan-${scan._id}-start`, scan.started_at, scan.triggered_by?.name || 'Scheduler', `started ${kind} on`, scan.target, 'info');
    const failed = /failed/i.test(scan.status || '');
    const cancelled = /cancel/i.test(scan.status || '');
    add(`scan-${scan._id}-end`, scan.ended_at, 'Scan engine', `${failed ? 'could not finish' : cancelled ? 'stopped' : 'finished'} ${kind} on`, scan.target, failed ? 'error' : cancelled ? 'warning' : 'success');
  });
  devices.forEach((device) => add(`dev-${device._id}`, device.created_at, 'Discovery', 'found a new device at', device.ip_address || device.mac_address, 'warning', true));
  policies.forEach((policy) => {
    const allowed = /allow|open/i.test(policy.status || '');
    const verb = policy.last_action === 'Modified' ? 'changed a policy, now' : 'added a policy,';
    add(`pol-${policy._id}`, policy.last_modified_at || policy.created_at, 'Administrator', `${verb} ${allowed ? 'allowing' : 'closing'}`, `${policy.protocol} port ${policy.port}`, 'info');
  });
  users.forEach((user) => {
    add(`user-${user._id}`, user.created_at, user.name || user.email || 'Unknown user', `was given ${user.role === 'admin' || user.role === 'analyst' ? 'an' : 'a'} ${user.role || 'user'} account as`, user.email, 'info');
    add(`login-${user._id}`, user.last_session_at, user.name || user.email || 'Unknown user', 'signed in as', user.email, 'info');
  });
  entries.sort((a, b) => b.timestamp - a.timestamp);
  // A discovery run finds many devices at once; write that as one line.
  return entries.reduce((lines, entry) => {
    const last = lines[lines.length - 1];
    if (last?.device && entry.device && last.timestamp - entry.timestamp < 60000) last.targets.push(entry.target);
    else lines.push({ ...entry, device: entry.device, targets: [entry.target] });
    return lines;
  }, []).map((line) => (line.targets.length > 1 ? { ...line, action: `found ${line.targets.length} new devices at`, target: line.targets.join(', ') } : line));
};

const HourStrip = ({ entries, hour, onPick }) => {
  const counts = useMemo(() => {
    const list = Array(24).fill(0);
    entries.forEach((entry) => { list[entry.timestamp.getHours()] += 1; });
    return list;
  }, [entries]);
  const peak = Math.max(...counts, 1);
  return (
    <div className="px-5 pb-4 pt-5 sm:px-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-900 dark:text-white">When things happen</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {hour === null ? 'Pick an hour to read only those lines' : `Showing ${String(hour).padStart(2, '0')}:00 to ${String(hour).padStart(2, '0')}:59 on any day`}
        </p>
      </div>
      <div className="grid grid-cols-12 gap-x-[3px] gap-y-3 sm:grid-cols-24" role="group" aria-label="Filter by hour of the day">
        {counts.map((count, index) => {
          const on = hour === index;
          return (
            <button
              key={index}
              type="button"
              disabled={!count && !on}
              aria-pressed={on}
              aria-label={`${String(index).padStart(2, '0')}:00, ${count} ${count === 1 ? 'entry' : 'entries'}`}
              onClick={() => onPick(on ? null : index)}
              className="group flex min-w-0 flex-col items-stretch gap-1.5 rounded-md disabled:cursor-default"
            >
              <span className="flex h-12 items-end rounded-sm bg-slate-50 dark:bg-slate-800/40">
                <span
                  className={`w-full rounded-sm transition-colors ${on ? 'bg-primary' : hour === null ? 'bg-slate-400 dark:bg-slate-500 group-enabled:group-hover:bg-primary' : 'bg-slate-300 dark:bg-slate-600'}`}
                  style={{ height: count ? `${Math.max((count / peak) * 100, 6)}%` : 0 }}
                />
              </span>
              <span className={`text-center font-mono text-[11px] ${on ? 'font-medium text-primary' : 'text-slate-500 dark:text-slate-400'}`}>{String(index).padStart(2, '0')}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

const AuditLogs = () => {
  const [entries, setEntries] = useState([]);
  const [state, setState] = useState('loading');
  const [missing, setMissing] = useState([]);
  const [filter, setFilter] = useState(() => {
    const saved = localStorage.getItem(AUDIT_FILTER_STORAGE_KEY);
    return FILTERS.includes(saved) ? saved : 'All';
  });
  const [query, setQuery] = useState('');
  const [hour, setHour] = useState(null);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const load = useCallback(() => {
    setState('loading');
    const isAdmin = JSON.parse(localStorage.getItem('user') || '{}').role === 'admin';
    const failed = [];
    const get = (name, allowed = true) => (allowed
      ? fetch(`${API}/${name}`).then((res) => (res.ok ? res.json() : Promise.reject(new Error(name)))).then((list) => (Array.isArray(list) ? list : [])).catch(() => { failed.push(name); return []; })
      : Promise.resolve([]));
    Promise.all([get('scans'), get('devices'), get('policies', isAdmin), get('users', isAdmin)]).then(([scans, devices, policies, users]) => {
      setEntries(buildEntries({ scans, devices, policies, users }));
      setMissing(failed);
      setState(failed.length === (isAdmin ? 4 : 2) ? 'error' : 'ready');
    });
  }, []);
  useEffect(load, [load]);
  useEffect(() => { localStorage.setItem(AUDIT_FILTER_STORAGE_KEY, filter); }, [filter]);
  useEffect(() => { setLimit(PAGE_SIZE); }, [filter, query, hour]);

  const beforeHour = useMemo(() => {
    const text = query.trim().toLowerCase();
    return entries.filter((entry) => (filter === 'All' || entry.type === filter.toLowerCase())
      && (!text || `${entry.user} ${entry.action} ${entry.target}`.toLowerCase().includes(text)));
  }, [entries, filter, query]);
  const shown = hour === null ? beforeHour : beforeHour.filter((entry) => entry.timestamp.getHours() === hour);

  const days = useMemo(() => {
    const groups = [];
    shown.slice(0, limit).forEach((entry) => {
      const key = dayKey(entry.timestamp);
      if (groups[groups.length - 1]?.key !== key) groups.push({ key, date: entry.timestamp, entries: [] });
      groups[groups.length - 1].entries.push(entry);
    });
    return groups;
  }, [shown, limit]);

  const clear = () => { setFilter('All'); setQuery(''); setHour(null); };

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Audit log" description="A ledger of scans, devices, policies and sign-ins. Newest day first." />

      <div className={`${SURFACE} overflow-clip`}>
        {state === 'loading' ? (
          <div className="space-y-4 p-6"><Skeleton className="h-16" />{[1, 2, 3, 4, 5].map((row) => <Skeleton key={row} className="h-8" />)}</div>
        ) : state === 'error' ? (
          <EmptyState icon="sync_problem" title="The ledger could not be loaded" description="The server did not answer. Check that the backend is running." secondaryLabel="Try again" onSecondary={load} />
        ) : entries.length === 0 ? (
          <EmptyState icon="menu_book" title="Nothing recorded yet" description="Lines appear here after scans, new devices, policy changes and sign-ins." />
        ) : (
          <>
            <HourStrip entries={beforeHour} hour={hour} onPick={setHour} />
            <div className="flex flex-col gap-3 border-y border-slate-200 dark:border-slate-800 px-5 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-x-5 gap-y-1" role="group" aria-label="Filter by type">
                {FILTERS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={filter === name}
                    onClick={() => setFilter(name)}
                    className={`inline-flex min-h-10 items-center gap-2 border-b-2 text-sm transition-colors ${filter === name ? 'border-primary font-medium text-slate-900 dark:text-white' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
                  >
                    {name !== 'All' && <span className={`h-3 w-1 rounded-sm ${MARK[name.toLowerCase()]}`} />}
                    {name}
                  </button>
                ))}
              </div>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search the ledger" placeholder="Person, action or address" className={`${FIELD} lg:w-64`} />
            </div>

            {missing.length > 0 && <p className="border-b border-slate-200 dark:border-slate-800 bg-amber-50 dark:bg-amber-500/10 px-5 py-3 text-sm text-amber-800 dark:text-amber-300 sm:px-6">Some lines are missing: {missing.join(' and ')} could not be loaded.</p>}

            {shown.length === 0 ? (
              <EmptyState icon="filter_alt_off" title="No lines match" description="Try another type, hour or search." secondaryLabel="Show all events" onSecondary={clear} />
            ) : (
              <div>
                {days.map((day) => (
                  <section key={day.key} className="grid border-b-4 border-double border-slate-200 dark:border-slate-700 last:border-b-0 md:grid-cols-[9.5rem_minmax(0,1fr)]">
                    <header className="border-slate-200 dark:border-slate-800 px-5 pb-1 pt-4 sm:px-6 md:border-r md:py-5">
                      <h2 className="flex items-baseline gap-2 md:sticky md:top-4 md:block">
                        <span className="text-3xl font-medium leading-none tracking-tight text-slate-900 dark:text-white tabular-nums">{day.date.getDate()}</span>
                        <span className="text-sm text-slate-500 dark:text-slate-400 md:mt-1.5 md:block">
                          {monthShort(day.date)} {day.date.getFullYear()}
                          <span className="ml-2 md:ml-0 md:block">{weekdayName(day.date)}</span>
                        </span>
                      </h2>
                    </header>
                    <ol>
                      {day.entries.map((entry) => (
                        <li key={entry.id} className="grid grid-cols-[3rem_4px_minmax(0,1fr)] items-start gap-x-3 border-b border-slate-100 dark:border-slate-800 px-5 py-2.5 last:border-b-0 hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:px-6">
                          <time dateTime={entry.timestamp.toISOString()} title={`${shortDate(entry.timestamp)}, ${clock(entry.timestamp)}`} className="pt-px font-mono text-[13px] leading-6 text-slate-600 dark:text-slate-300">{clock(entry.timestamp)}</time>
                          <span title={MARK_LABEL[entry.type]} className={`mt-1.5 h-3.5 w-1 rounded-sm ${MARK[entry.type]}`}><span className="sr-only">{MARK_LABEL[entry.type]}</span></span>
                          <p className="min-w-0 break-words text-sm leading-6 text-slate-600 dark:text-slate-300">
                            <span className="font-medium text-slate-900 dark:text-white">{entry.user}</span> {entry.action} <span className="font-mono text-[13px] text-slate-900 dark:text-white">{entry.target}</span>
                          </p>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
                <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-5 py-4 text-sm text-slate-500 dark:text-slate-400 sm:px-6">
                  <span className="tabular-nums">{Math.min(limit, shown.length)} of {shown.length} lines</span>
                  {limit < shown.length && <button type="button" className={SECONDARY} onClick={() => setLimit(limit + PAGE_SIZE)}>Read earlier lines</button>}
                </footer>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AuditLogs;
