import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Pager from '../ui/Pager';
import { FIELD, PRIMARY, SEGMENT, SEGMENT_OFF, SEGMENT_ON } from '../ui/controls';
import { ENGINES, LAB_PORTS, PROFILES, targetsOf } from '../../utils/scanProfiles';

const PAGE_SIZE = 8;
const PORTS_SHOWN = 8;
const GROUPS = [
  ['Web', [80, 443, 8080, 8580, 8443, 8000, 8888, 3000, 3001, 5000]],
  ['Databases', [3306, 5432, 27017, 1433, 6379, 1521]],
  ['SSH', [22, 2222]],
];

/** One stop on the way to launch. Only one is open; the others show their answer and open when pressed. */
export const Step = ({ number, title, answer, open, done, last, next, onOpen, onNext, children }) => (
  <li className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-4 sm:gap-x-5">
    <div aria-hidden="true" className="flex flex-col items-center">
      <span className={`mt-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-sm font-medium transition-colors ${done || open ? 'bg-primary text-white' : 'border-2 border-slate-300 text-slate-600 dark:border-slate-600 dark:text-slate-300'}`}>{done && !open ? <span className="material-symbols-outlined text-[18px]">check</span> : number}</span>
      {!last && <span className={`mt-1.5 w-0.5 flex-1 transition-colors ${done && !open ? 'bg-primary' : 'bg-slate-200 dark:bg-slate-700'}`} />}
    </div>
    <section aria-label={title} className={`min-w-0 ${last ? '' : 'pb-5'}`}>
      <h2>
        <button type="button" id={`step-${number}`} aria-expanded={open} aria-controls={`step-${number}-body`} onClick={onOpen} className={`flex min-h-11 w-full flex-wrap items-center gap-x-3 rounded-lg text-left ${open ? 'cursor-default' : 'group'}`}>
          <span className="text-lg font-semibold text-slate-900 dark:text-white">{title}</span>
          <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{answer}</span>
          {!open && <span className="ml-auto text-sm font-medium text-primary group-hover:underline">{done ? 'Change' : 'Choose'}</span>}
        </button>
      </h2>
      <div id={`step-${number}-body`} hidden={!open} className="pb-3 pt-3">
        {children}
        {next && <button type="button" onClick={onNext} className={`${PRIMARY} mt-4`}>{next}</button>}
      </div>
    </section>
  </li>
);

export const EnginePicker = ({ engine, onChange }) => (
  <fieldset className="grid gap-3 sm:grid-cols-2">
    <legend className="sr-only">Scanner</legend>
    {ENGINES.map((item) => (
      <label key={item.id} className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${engine === item.id ? 'border-primary bg-primary/5 dark:bg-primary/15' : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600'}`}>
        <input type="radio" name="scan-engine" value={item.id} checked={engine === item.id} onChange={() => onChange(item.id)} className="sr-only" />
        <span aria-hidden="true" className={`material-symbols-outlined text-[24px] ${engine === item.id ? 'text-primary' : 'text-slate-500 dark:text-slate-400'}`}>{item.icon}</span>
        <span>
          <span className="block text-sm font-semibold text-slate-900 dark:text-white">{item.label}</span>
          <span className="mt-1 block text-sm leading-relaxed text-slate-600 dark:text-slate-300">{item.text}</span>
        </span>
      </label>
    ))}
  </fieldset>
);

export const ProfilePicker = ({ engine, value, onChange, labApp, onLabApp }) => (
  <>
    <fieldset className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <legend className="sr-only">Kind of check</legend>
      <div className="-mb-px grid sm:grid-cols-2">
        {PROFILES[engine].map((item, index) => {
          const on = item.id === value;
          return (
            <label key={item.id} className={`relative flex cursor-pointer gap-3 border-b border-slate-200 px-4 py-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-primary dark:border-slate-800 ${index % 2 ? '' : 'sm:border-r'} ${on ? 'bg-primary/5 dark:bg-primary/15' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
              <input type="radio" name="scan-type" value={item.id} checked={on} onChange={() => onChange(item.id)} className="mt-0.5 h-4 w-4 shrink-0 border-slate-400 bg-white text-primary focus:ring-0 focus:ring-offset-0 dark:border-slate-500 dark:bg-slate-900" />
              <span>
                <span className="block text-sm font-medium text-slate-900 dark:text-white">{item.label}</span>
                <span className="mt-0.5 block text-sm leading-snug text-slate-600 dark:text-slate-300">{item.text}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
    {value === 'content' && (
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
        <span id="lab-app">Lab app to search</span>
        <div role="group" aria-labelledby="lab-app" className="flex rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
          {[['dvwa', 'DVWA'], ['juice', 'Juice Shop']].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={labApp === id} onClick={() => onLabApp(id)} className={`${SEGMENT} ${labApp === id ? SEGMENT_ON : SEGMENT_OFF}`}>{label} <span className="font-mono text-xs">:{LAB_PORTS[id]}</span></button>
          ))}
        </div>
      </div>
    )}
  </>
);

export const TargetPicker = ({ devices, loading, failed, onRetry, selected, onChange, engine, profile, labApp }) => {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const chosen = useMemo(() => new Set(selected), [selected]);
  const needle = query.trim().toLowerCase();
  const shown = devices.filter((device) => !needle || `${device.name} ${device.ip} ${device.os} ${device.ports.map(({ port }) => port).join(' ')}`.toLowerCase().includes(needle));
  const current = Math.min(page, Math.max(1, Math.ceil(shown.length / PAGE_SIZE)));
  const all = shown.length > 0 && shown.every(({ id }) => chosen.has(id));
  const some = !all && shown.some(({ id }) => chosen.has(id));

  const toggle = (id) => onChange(chosen.has(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  const toggleShown = () => {
    const ids = new Set(shown.map(({ id }) => id));
    onChange(all ? selected.filter((id) => !ids.has(id)) : [...new Set([...selected, ...ids])]);
  };
  const addGroup = (ports) => onChange([...new Set([...selected, ...devices.filter((device) => device.ports.some(({ port }) => ports.includes(port))).map(({ id }) => id)])]);

  if (loading) return <div role="status" aria-label="Loading devices" className="h-72 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />;
  if (failed) return <p role="alert" className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">The device list could not be loaded. <button type="button" onClick={onRetry} className="min-h-9 font-medium text-primary underline underline-offset-2">Try again</button></p>;
  if (!devices.length) return <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">No devices are known yet. <Link to="/discovery" className="font-medium text-primary underline underline-offset-2">Run a discovery scan</Link> first, then come back to pick targets.</p>;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="min-w-[12rem] flex-1"><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} aria-label="Search devices" placeholder="Name, address or port" className={FIELD} /></div>
        {GROUPS.map(([label, ports]) => (
          <button key={label} type="button" onClick={() => addGroup(ports)} className="min-h-10 rounded-lg px-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"><span aria-hidden="true">+ </span><span className="sr-only">Add </span>{label}</button>
        ))}
        {selected.length > 0 && <button type="button" onClick={() => onChange([])} className="min-h-10 rounded-lg px-2.5 text-sm font-medium text-primary hover:bg-primary/10">Clear</button>}
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-slate-200 px-4 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
        <input type="checkbox" checked={all} ref={(node) => { if (node) node.indeterminate = some; }} onChange={toggleShown} disabled={!shown.length} className="h-4 w-4 rounded border-slate-400 text-primary dark:border-slate-500 dark:bg-slate-900" />
        {needle ? `All ${shown.length} that match` : `All ${devices.length} devices`}
        <span className="ml-auto hidden items-center gap-4 text-xs sm:flex">
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-[3px] bg-primary" />This check uses the port</span>
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-[3px] bg-slate-200 dark:bg-slate-700" />Left alone</span>
        </span>
      </label>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((device) => {
          const on = chosen.has(device.id);
          const hits = new Set(targetsOf(device, engine, profile, labApp).map(({ port }) => port));
          const assumed = [...hits].filter((port) => !device.ports.some((entry) => entry.port === port));
          const ports = [...assumed.map((port) => ({ port, assumed: true })), ...device.ports].sort((a, b) => hits.has(b.port) - hits.has(a.port) || a.port - b.port);
          return (
            <li key={device.id}>
              <label className={`grid cursor-pointer grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors md:grid-cols-[1rem_minmax(0,13rem)_minmax(0,1fr)] ${on ? 'bg-primary/5 dark:bg-primary/15' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                <input type="checkbox" checked={on} onChange={() => toggle(device.id)} className="h-4 w-4 rounded border-slate-400 text-primary dark:border-slate-500 dark:bg-slate-900" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{device.name}</span>
                  <span className="block truncate text-xs text-slate-600 dark:text-slate-300"><span className="font-mono">{device.ip}</span>, {device.status === 'Online' ? 'online' : 'offline'}</span>
                </span>
                <span className="col-start-2 flex flex-wrap items-center gap-1 md:col-start-auto">
                  {ports.slice(0, PORTS_SHOWN).map((entry) => (
                    <span key={entry.port} title={entry.assumed ? 'The lab port is tried even if it was not seen open' : entry.service || undefined} className={`rounded px-1.5 py-0.5 font-mono text-xs transition-colors ${hits.has(entry.port) ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{entry.port}</span>
                  ))}
                  {ports.length > PORTS_SHOWN && <span className="text-xs text-slate-600 dark:text-slate-300">+{ports.length - PORTS_SHOWN}</span>}
                  {!ports.length && <span className="text-xs text-slate-600 dark:text-slate-300">No open ports on record</span>}
                </span>
              </label>
            </li>
          );
        })}
        {!shown.length && <li className="px-4 py-8 text-center text-sm text-slate-600 dark:text-slate-300">No device matches that search.</li>}
      </ul>
      {shown.length > PAGE_SIZE && <Pager page={current} pageSize={PAGE_SIZE} total={shown.length} noun="devices" onPage={setPage} />}
    </div>
  );
};
