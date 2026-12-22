import React from 'react';
import { DANGER, FIELD, PRIMARY, SURFACE } from '../../ui/controls';
import { timeAgo } from '../../lib/timeAgo';

const MUTED = 'text-slate-500 dark:text-slate-400';

/** Starts a discovery, or shows the one that is running. Always first on the page. */
const ScanBar = ({ choices, scanType, onScanType, range, onRange, rangeRef, size, when, onWhen, starting, error, lastDone, running, progress, onStart, onCancel }) => {
  if (running) {
    return (
      <section aria-label="Scan" className={`${SURFACE} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3" role="status">
          <p className="text-3xl font-medium tracking-tight tabular-nums text-slate-900 dark:text-white">{Math.round(progress)}<span className={`text-lg ${MUTED}`}>%</span></p>
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-sm font-medium text-slate-900 dark:text-white">Scanning <span className="break-all font-mono">{running.target}</span></p>
            <p className={`mt-0.5 text-xs ${MUTED}`}>{running.scan_type}, started {timeAgo(running.started_at).toLowerCase()}. You can leave this page, it keeps going.</p>
          </div>
          <button type="button" onClick={onCancel} className={`${DANGER} w-full sm:w-auto`}>Cancel active scan</button>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full origin-left rounded-full bg-primary transition-transform duration-1000" style={{ transform: `scaleX(${progress / 100})` }} /></div>
      </section>
    );
  }

  const later = scanType === 'Scheduled Scan';
  const hint = choices.find(([value]) => value === scanType)?.[2];
  return (
    <section aria-label="Scan" className={`${SURFACE} p-4 sm:p-5`}>
      <form onSubmit={onStart} className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)_auto] lg:gap-5">
        <div>
          <label htmlFor="target" className="block text-sm font-medium text-slate-700 dark:text-slate-200">Addresses to scan</label>
          <input id="target" ref={rangeRef} required value={range} onChange={(event) => onRange(event.target.value)} placeholder="192.168.1.0/24" spellCheck="false" autoComplete="off" aria-describedby="target-hint" className={`${FIELD} mt-1.5 font-mono`} />
          <p id="target-hint" className={`mt-1.5 text-xs ${MUTED}`}>{size ? `${size.toLocaleString('en-US')} ${size === 1 ? 'address' : 'addresses'}` : 'A range, one address or a host name'}</p>
        </div>
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium text-slate-700 dark:text-slate-200">How hard to look</legend>
          <div className="mt-1.5 flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800 sm:min-h-10">
            {choices.map(([value, label]) => (
              <label key={value} className={`flex min-h-9 flex-auto cursor-pointer items-center justify-center whitespace-nowrap rounded-md px-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary sm:min-h-8 ${scanType === value ? 'bg-white font-medium text-slate-900 dark:bg-slate-600 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}>
                <input type="radio" name="scan-type" value={value} checked={scanType === value} onChange={() => onScanType(value)} className="sr-only" />{label}
              </label>
            ))}
          </div>
          <p className={`mt-1.5 text-xs ${MUTED}`} aria-live="polite">{hint}</p>
          {later && (
            <div className="mt-3 sm:max-w-xs">
              <label htmlFor="when" className="block text-sm font-medium text-slate-700 dark:text-slate-200">Date and time</label>
              <input id="when" type="datetime-local" value={when} onChange={(event) => onWhen(event.target.value)} className={`${FIELD} mt-1.5`} />
            </div>
          )}
        </fieldset>
        <div className="lg:pt-[1.625rem]">
          <button type="submit" disabled={starting} className={`${PRIMARY} w-full`}>{starting ? 'Starting…' : later ? 'Schedule scan' : 'Start discovery'}</button>
          <p className={`mt-1.5 text-xs lg:text-right ${MUTED}`}>{lastDone ? <span title={`On ${lastDone.target}`}>Last finished {timeAgo(lastDone.ended_at).toLowerCase()}</span> : 'No scan has finished yet'}</p>
        </div>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
    </section>
  );
};

export default ScanBar;
