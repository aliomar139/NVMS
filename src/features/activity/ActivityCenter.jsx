import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../../ui/EmptyState';
import PageHeader from '../../ui/PageHeader';
import { Skeleton } from '../../ui/Skeleton';
import { ICON_BUTTON, PRIMARY, SURFACE } from '../../ui/controls';
import { addDays, clock, dayKey, daysBetween, duration, longDate, monthShort, shortDate, startOfDay } from '../../lib/dates';
import { API_ORIGIN } from '../../lib/api';

const API = `${API_ORIGIN}/api/data`;
const WEEKS = 53;
// Sequential blue: more scans, stronger colour.
const LEVELS = [
  'bg-slate-100 dark:bg-slate-800',
  'bg-primary/30 dark:bg-primary/40',
  'bg-primary/60 dark:bg-primary/70',
  'bg-primary dark:bg-[#5aa5f5]',
];
const levelOf = (count) => Math.min(count, 3);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const scanTime = (scan) => scan.started_at || scan.scheduled_at || scan.ended_at;

const STATUS_BAR = {
  completed: 'bg-primary',
  running: 'bg-primary/50',
  failed: 'bg-red-500',
};

const YearGrid = ({ days, today, selected, onSelect }) => {
  const scroller = useRef(null);
  const cells = useRef({});
  const first = addDays(today, -(WEEKS - 1) * 7 - today.getDay());

  // The newest week is on the right; start there when the grid has to scroll.
  useEffect(() => { scroller.current.scrollLeft = scroller.current.scrollWidth; }, []);

  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));

  const move = (event, date) => {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = addDays(date, step);
    if (next < first || next > today) return;
    onSelect(dayKey(next));
    cells.current[dayKey(next)]?.focus();
  };

  return (
    <div ref={scroller} className="-mx-1 overflow-x-auto px-1 pb-2" data-lenis-prevent-horizontal>
      <div className="grid min-w-[760px] gap-[3px]" style={{ gridTemplateColumns: `2rem repeat(${WEEKS}, minmax(0, 1fr))` }} role="group" aria-label="Scans per day over the last year">
        <span />
        {weeks.map((week, w) => {
          const label = week.find((date) => date.getDate() === 1);
          return (
            <span key={w} className="relative h-5 text-xs text-slate-500 dark:text-slate-400">
              {label && w < WEEKS - 1 && <span className="absolute left-0 top-0 whitespace-nowrap">{monthShort(label)}</span>}
            </span>
          );
        })}
        {Array.from({ length: 7 }, (_, d) => (
          <React.Fragment key={d}>
            <span className="self-center text-xs leading-none text-slate-500 dark:text-slate-400">{{ 1: 'Mon', 3: 'Wed', 5: 'Fri' }[d]}</span>
            {weeks.map((week, w) => {
              const date = week[d];
              if (date > today) return <span key={w} />;
              const key = dayKey(date);
              const entry = days[key];
              const count = entry?.scans.length || 0;
              const failed = entry?.scans.some((scan) => (scan.status || '').toLowerCase() === 'failed');
              const active = key === selected;
              return (
                <button
                  key={w}
                  type="button"
                  ref={(node) => { cells.current[key] = node; }}
                  tabIndex={active ? 0 : -1}
                  aria-pressed={active}
                  aria-label={`${longDate(date)}: ${plural(count, 'scan')}${failed ? ', at least one failed' : ''}`}
                  title={`${shortDate(date)}: ${plural(count, 'scan')}`}
                  onClick={() => onSelect(key)}
                  onKeyDown={(event) => move(event, date)}
                  className={`relative aspect-square min-w-0 rounded-[3px] transition-colors hover:ring-1 hover:ring-slate-500 ${LEVELS[levelOf(count)]} ${active ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-1 ring-offset-white dark:ring-offset-slate-900' : ''}`}
                >
                  {failed && <span className="absolute inset-x-[2px] bottom-[2px] h-[3px] rounded-sm bg-red-500" />}
                </button>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

// One day drawn hour by hour. A bar is as long as the scan took.
const DayTrack = ({ date, scans, onOpen }) => {
  const start = startOfDay(date).getTime();
  const end = addDays(startOfDay(date), 1).getTime();
  return (
    <div>
      <div className="relative hidden h-5 sm:ml-44 sm:block" aria-hidden="true">
        {[0, 4, 8, 12, 16, 20].map((hour) => (
          <span key={hour} className="absolute font-mono text-xs text-slate-500 dark:text-slate-400" style={{ left: `${(hour / 24) * 100}%` }}>{String(hour).padStart(2, '0')}:00</span>
        ))}
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {scans.map((scan) => {
          const from = new Date(scanTime(scan)).getTime();
          const status = (scan.status || '').toLowerCase();
          const to = scan.ended_at ? new Date(scan.ended_at).getTime() : status === 'running' ? Date.now() : from;
          const left = ((from - start) / (end - start)) * 100;
          const width = ((Math.min(to, end) - from) / (end - start)) * 100;
          const detail = status === 'completed' ? duration((to - from) / 1000) : scan.status;
          return (
            <li key={scan._id}>
              <button type="button" onClick={() => onOpen(scan)} className="group flex w-full flex-col gap-2 rounded-lg py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:flex-row sm:items-center sm:gap-0">
                <span className="min-w-0 shrink-0 sm:w-44 sm:pr-4">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{scan.scan_type || 'Security scan'}</span>
                  <span className="block truncate font-mono text-xs text-slate-500 dark:text-slate-400">{scan.target}</span>
                </span>
                <span className="relative h-9 w-full min-w-0 flex-none rounded-md bg-slate-50 sm:w-auto sm:flex-1 dark:bg-slate-800/40">
                  {[4, 8, 12, 16, 20].map((hour) => <span key={hour} className="absolute inset-y-0 w-px bg-slate-200 dark:bg-slate-700/60" style={{ left: `${(hour / 24) * 100}%` }} />)}
                  <span className={`absolute inset-y-2 min-w-[6px] rounded-sm ${STATUS_BAR[status] || 'bg-slate-400'}`} style={{ left: `min(${left}%, calc(100% - 6px))`, width: `${width}%` }} />
                  <span
                    className="absolute inset-y-0 flex items-center whitespace-nowrap px-2 font-mono text-xs text-slate-600 dark:text-slate-300"
                    style={left + width > 60 ? { right: `${100 - left}%` } : { left: `${left + width}%`, marginLeft: 4 }}
                  >
                    {clock(from)} · {detail}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const ActivityCenter = () => {
  const navigate = useNavigate();
  const [state, setState] = useState('loading');
  const [data, setData] = useState({ scans: [], vulnerabilities: [], devices: [] });
  const [picked, setPicked] = useState(null);

  const load = useCallback(() => {
    setState('loading');
    const get = (name) => fetch(`${API}/${name}`).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`${name} failed`))));
    Promise.all([get('scans'), get('vulnerabilities'), get('devices')])
      .then(([scans, vulnerabilities, devices]) => { setData({ scans, vulnerabilities, devices }); setState('ready'); })
      .catch((error) => { console.error(error); setState('error'); });
  }, []);
  useEffect(load, [load]);

  const today = startOfDay(new Date());
  const todayKey = dayKey(today);

  const { days, activeKeys, gap, total } = useMemo(() => {
    const map = {};
    const add = (value, kind, item) => {
      const key = dayKey(value);
      if (!key || key > todayKey) return;
      (map[key] ||= { scans: [], devices: [], findings: [] })[kind].push(item);
    };
    data.scans.forEach((scan) => add(scanTime(scan), 'scans', scan));
    data.devices.forEach((device) => add(device.created_at, 'devices', device));
    data.vulnerabilities.forEach((finding) => add(finding.detected_at, 'findings', finding));
    Object.values(map).forEach((entry) => entry.scans.sort((a, b) => new Date(scanTime(a)) - new Date(scanTime(b))));

    const yearStart = addDays(new Date(`${todayKey}T00:00`), -364);
    const scanDays = Object.keys(map).filter((key) => map[key].scans.length).sort();
    const recent = scanDays.filter((key) => key >= dayKey(yearStart));
    let longest = null;
    recent.forEach((key, index) => {
      const next = recent[index + 1] || todayKey;
      const length = daysBetween(`${key}T00:00`, `${next}T00:00`) - (recent[index + 1] ? 1 : 0);
      if (length > 0 && (!longest || length > longest.length)) longest = { length, from: key, to: next };
    });
    return { days: map, activeKeys: scanDays, gap: longest, total: recent.reduce((sum, key) => sum + map[key].scans.length, 0) };
  }, [data, todayKey]);

  const selected = picked || activeKeys[activeKeys.length - 1] || todayKey;
  const entry = days[selected] || { scans: [], devices: [], findings: [] };
  const index = activeKeys.indexOf(selected);
  const previous = index >= 0 ? activeKeys[index - 1] : [...activeKeys].reverse().find((key) => key < selected);
  const next = index >= 0 ? activeKeys[index + 1] : activeKeys.find((key) => key > selected);
  const last = activeKeys[activeKeys.length - 1];
  const sinceLast = last ? daysBetween(`${last}T00:00`, today) : null;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Scan calendar" description="Which days your network was scanned, and which days it was not." />

      {state === 'error' ? (
        <div className={SURFACE}><EmptyState icon="sync_problem" title="Activity could not be loaded" description="The server did not answer. Check that the backend is running." secondaryLabel="Try again" onSecondary={load} /></div>
      ) : state === 'loading' ? (
        <div className={`${SURFACE} space-y-4 p-6`}><Skeleton className="h-8 w-72 max-w-full" /><Skeleton className="h-36" /></div>
      ) : data.scans.length === 0 ? (
        <div className={SURFACE}><EmptyState icon="calendar_month" title="No scans yet" description="Each day with a scan will be filled in here." actionLabel="Start scan" onAction={() => navigate('/scans')} secondaryLabel="Discover devices" onSecondary={() => navigate('/discovery')} /></div>
      ) : (
        <>
          <section className={`${SURFACE} p-5 sm:p-6`}>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
              <p className="max-w-xl text-lg font-medium leading-snug text-slate-900 dark:text-white">
                {sinceLast === 0 ? 'Last scanned today' : sinceLast === 1 ? 'Last scanned yesterday' : `Last scanned ${sinceLast} days ago`}
                <span className="block text-sm font-normal text-slate-500 dark:text-slate-400">
                  {plural(total, 'scan')} in the past year
                  {gap && gap.length > 1 && <>, with a longest gap of {gap.length} days, from {shortDate(`${gap.from}T00:00`)} to {gap.to === todayKey && sinceLast ? 'today' : shortDate(`${gap.to}T00:00`)}</>}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400" aria-hidden="true">
                <span className="flex items-center gap-1.5">No scan {LEVELS.map((level) => <span key={level} className={`h-3 w-3 rounded-[3px] ${level}`} />)} 3 or more</span>
                <span className="flex items-center gap-1.5"><span className="h-[3px] w-3 rounded-sm bg-red-500" /> A scan failed</span>
              </div>
            </div>
            <YearGrid days={days} today={today} selected={selected} onSelect={setPicked} />
          </section>

          <section className={`${SURFACE} p-5 sm:p-6`} aria-live="polite">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-medium text-slate-900 dark:text-white">{longDate(`${selected}T00:00`)}</h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  {[plural(entry.scans.length, 'scan'), plural(entry.devices.length, 'new device'), plural(entry.findings.length, 'new finding')].join(', ')}
                </p>
              </div>
              <div className="flex gap-1">
                <button type="button" className={ICON_BUTTON} disabled={!previous} onClick={() => setPicked(previous)} aria-label="Previous day with a scan"><span className="material-symbols-outlined text-[20px]">chevron_left</span></button>
                <button type="button" className={ICON_BUTTON} disabled={!next} onClick={() => setPicked(next)} aria-label="Next day with a scan"><span className="material-symbols-outlined text-[20px]">chevron_right</span></button>
              </div>
            </div>
            {entry.scans.length ? (
              <DayTrack date={`${selected}T00:00`} scans={entry.scans} onOpen={(scan) => navigate(`/scans-history?scan=${scan._id}`)} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 p-5">
                <p className="text-sm text-slate-600 dark:text-slate-300">Nothing was scanned on this day.</p>
                {selected === todayKey && <button type="button" className={PRIMARY} onClick={() => navigate('/scans')}>Start scan</button>}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default ActivityCenter;
