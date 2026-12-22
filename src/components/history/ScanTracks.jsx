import React from 'react';
import { clock, daysBetween, dayKey, duration, shortDate } from '../../utils/dates';
import { SCAN_KINDS, isActive, kindOf, resultOf, secondsOf } from '../../utils/scanKinds';

const GAP_DAYS = 4;
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const dayLabel = (value) => {
  const date = new Date(value || NaN);
  return date.getFullYear() === new Date().getFullYear() ? monthDay.format(date) : shortDate(value);
};
const ROW = 'grid grid-cols-[3.5rem_3.75rem_minmax(0,1fr)] sm:grid-cols-[6rem_6rem_minmax(0,1fr)]';
const NODE = {
  Completed: 'bg-slate-900 dark:bg-white text-white dark:text-slate-900',
  Failed: 'bg-red-600 text-white',
  Cancelled: 'border-2 border-slate-500 bg-white dark:border-slate-400 dark:bg-slate-900 text-slate-600 dark:text-slate-300',
  Scheduled: 'border-2 border-slate-500 bg-white dark:border-slate-400 dark:bg-slate-900 text-slate-600 dark:text-slate-300',
};
const ICON = { Scheduled: 'schedule', Completed: 'check', Failed: 'close', Cancelled: 'remove' };

const span = (days) => {
  if (days < 60) return `${days} days`;
  const months = Math.round(days / 30.4);
  return months < 24 ? `${months} months` : `${Math.round(months / 12)} years`;
};

const Rails = ({ kind, status, quiet = false }) => (
  <span aria-hidden="true" className="grid grid-cols-3 self-stretch">
    {SCAN_KINDS.map(({ id }) => (
      <span key={id} className="relative flex justify-center">
        <span className={`absolute inset-y-0 border-l-2 ${quiet ? 'border-dashed border-slate-300 dark:border-slate-700' : 'border-slate-300 dark:border-slate-700'}`} />
        {id === kind && (
          <span className={`relative mt-4 flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-white dark:ring-slate-900 ${NODE[status] || 'bg-primary text-white'}`}>
            <span className={`material-symbols-outlined text-[14px] ${NODE[status] ? '' : 'motion-safe:animate-spin'}`}>{ICON[status] || 'progress_activity'}</span>
          </span>
        )}
      </span>
    ))}
  </span>
);

/** Three tracks side by side, one per kind of scan. A long stretch without stops is a finding in itself. */
const ScanTracks = ({ scans, longest, chronological, highlightId, onOpen }) => (
  <div>
    <div aria-hidden="true" className={`${ROW} border-b border-slate-200 px-3 dark:border-slate-800 sm:px-5`}>
      <span />
      <span className="grid grid-cols-3 py-2.5 text-slate-600 dark:text-slate-300">{SCAN_KINDS.map(({ id, icon }) => <span key={id} className="material-symbols-outlined text-center text-[18px]">{icon}</span>)}</span>
      <span />
    </div>
    <ol className="px-3 sm:px-5">
      {scans.map((scan, index) => {
        const before = scans[index - 1];
        const newDay = !before || dayKey(before.started_at) !== dayKey(scan.started_at);
        const gap = chronological && before ? Math.abs(daysBetween(before.started_at, scan.started_at)) : 0;
        const seconds = secondsOf(scan);
        const live = isActive(scan);
        const progress = Math.max(0, Math.min(100, Number(scan.progress) || 0));
        const who = scan.triggered_by?.name || 'the schedule';
        return (
          <React.Fragment key={scan._id}>
            {gap >= GAP_DAYS && (
              <li className={ROW}><span /><Rails quiet /><p className="py-5 pl-2 text-sm text-slate-600 dark:text-slate-300 sm:pl-4">{span(gap)} without a scan</p></li>
            )}
            <li id={`scan-${scan._id}`}>
              <button type="button" onClick={() => onOpen(scan._id)} className={`${ROW} w-full text-left transition-colors ${scan._id === highlightId ? 'bg-primary/10 dark:bg-primary/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                <span className="py-4 pl-1 text-xs tabular-nums text-slate-600 dark:text-slate-300 sm:text-sm">
                  <span className={newDay ? 'block font-medium text-slate-900 dark:text-white' : 'sr-only'}>{dayLabel(scan.started_at)}</span>
                  <span className="block font-mono text-xs leading-5">{clock(scan.started_at)}</span>
                </span>
                <Rails kind={kindOf(scan)} status={scan.status} />
                <span className="grid min-w-0 items-center gap-x-6 gap-y-2 border-b border-slate-100 py-4 pl-2 dark:border-slate-800 sm:pl-4 md:grid-cols-[minmax(0,1fr)_9rem_8rem]">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-900 dark:text-white">{scan.scan_type || 'Scan'}{scan.status !== 'Completed' && <span className={`ml-2 font-normal ${scan.status === 'Failed' ? 'text-red-700 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}`}>{live ? `${scan.status}, ${progress}%` : scan.status}</span>}</span>
                    <span className="mt-0.5 block break-words text-xs text-slate-600 dark:text-slate-300"><span className="font-mono">{scan.target || 'Unknown target'}</span>, started by {who}</span>
                  </span>
                  <span className="flex items-center gap-2 md:block">
                    <span aria-hidden="true" className="block h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 md:w-full">
                      <span className={`block h-full origin-left rounded-full ${live ? 'bg-primary' : 'bg-slate-500 dark:bg-slate-400'}`} style={{ width: live ? `${progress}%` : seconds === null ? 0 : `${Math.max(2, (seconds / longest) * 100)}%` }} />
                    </span>
                    <span className="block text-xs tabular-nums text-slate-600 dark:text-slate-300 md:mt-1.5">{live ? 'Still running' : seconds === null ? 'Length unknown' : `Took ${duration(seconds)}`}</span>
                  </span>
                  <span className="text-sm font-medium tabular-nums text-slate-900 dark:text-white md:text-right">{scan.status === 'Completed' || resultOf(scan).value ? resultOf(scan).text : <span className="font-normal text-slate-600 dark:text-slate-300">No results</span>}</span>
                </span>
              </button>
            </li>
          </React.Fragment>
        );
      })}
    </ol>
  </div>
);

export default ScanTracks;
