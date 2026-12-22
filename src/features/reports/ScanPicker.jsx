import React, { useCallback, useEffect, useState } from 'react';
import Dialog from '../../ui/Dialog';
import { FIELD, SECONDARY } from '../../ui/controls';
import { clock, shortDate } from '../../lib/dates';
import { API_ORIGIN } from '../../lib/api';

const timeOf = (scan) => new Date(scan.started_at || scan.scheduled_at || scan.ended_at || 0).getTime() || 0;
export const scanWhen = (scan) => (scan.started_at ? `${shortDate(scan.started_at)}, ${clock(scan.started_at)}` : scan.status || '');

const ScanPicker = ({ linked, onPick, onClose }) => {
  const [scans, setScans] = useState(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const response = await fetch(`${API_ORIGIN}/api/data/scans/linkable`);
      if (!response.ok) throw new Error('scans');
      setScans((await response.json()).sort((a, b) => timeOf(b) - timeOf(a)));
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  const needle = query.trim().toLowerCase();
  const shown = (scans || []).filter((scan) => `${scan.scan_type} ${scan.target} ${scan.status}`.toLowerCase().includes(needle));

  return (
    <Dialog title="Link a scan" onClose={onClose} width="max-w-lg">
      <input type="search" data-autofocus value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search scans" placeholder="Type or target" className={`${FIELD} mt-4`} />
      {failed && <p role="alert" className="mt-4 text-sm text-slate-700 dark:text-slate-200">The scans could not be loaded. <button type="button" onClick={load} className="min-h-9 font-medium text-primary underline underline-offset-2">Try again</button></p>}
      {!scans && !failed && <div role="status" aria-label="Loading scans" className="mt-4 h-40 animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800" />}
      {scans && !shown.length && <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{scans.length ? 'No scan matches that search.' : 'There are no scans to link yet.'}</p>}
      <ul data-lenis-prevent className="-mx-3 mt-3 max-h-80 overflow-y-auto">
        {shown.map((scan) => {
          const on = linked.includes(scan._id);
          return (
            <li key={scan._id}>
              <button type="button" disabled={on} onClick={() => onPick(scan)} className="w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-100 disabled:opacity-60 dark:hover:bg-slate-800">
                <span className="block text-sm font-medium text-slate-900 dark:text-white">{scan.scan_type || 'Scan'} <span className="font-mono font-normal">{scan.target}</span></span>
                <span className="block text-xs text-slate-600 dark:text-slate-300">{on ? 'Already linked' : `${scan.status || 'Unknown'}, ${scanWhen(scan)}`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-5 flex justify-end"><button type="button" onClick={onClose} className={SECONDARY}>Cancel</button></div>
    </Dialog>
  );
};

export default ScanPicker;
