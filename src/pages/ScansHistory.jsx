import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ScanRecord from '../components/history/ScanRecord';
import ScanTracks from '../components/history/ScanTracks';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import Pager from '../components/ui/Pager';
import { DANGER, FIELD, SURFACE } from '../components/ui/controls';
import { useScan } from '../context/ScanContext';
import { SCAN_KINDS, kindOf, resultOf, secondsOf } from '../utils/scanKinds';
import { timeAgo } from '../utils/timeAgo';

const { canAccessFeature } = require('../shared/rbac');

const API = 'http://localhost:5000/api/data/scans';
const STORE = 'scan_history_filters';
const PAGE_SIZE = 12;
const STATUSES = ['Completed', 'Running', 'Pending', 'Failed', 'Cancelled'];
const time = (scan) => new Date(scan.started_at || 0).getTime() || 0;
const ORDERS = {
  newest: ['Newest first', (a, b) => time(b) - time(a)],
  oldest: ['Oldest first', (a, b) => time(a) - time(b)],
  longest: ['Longest first', (a, b) => (secondsOf(b) ?? -1) - (secondsOf(a) ?? -1)],
  results: ['Most results first', (a, b) => resultOf(b).value - resultOf(a).value],
};
const readFilters = () => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { /* unreadable, start clean */ }
  return {
    searchQuery: typeof saved.searchQuery === 'string' ? saved.searchQuery : '',
    statusFilter: STATUSES.includes(saved.statusFilter) ? saved.statusFilter : 'All',
    scanCategoryFilter: SCAN_KINDS.some(({ id }) => id === saved.scanCategoryFilter) ? saved.scanCategoryFilter : 'All',
  };
};

const ScansHistory = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const openId = params.get('scan');
  const { activeScans = [] } = useScan();
  const [scans, setScans] = useState([]);
  const [state, setState] = useState('loading');
  const [filters, setFilters] = useState(readFilters);
  const [order, setOrder] = useState('newest');
  const [page, setPage] = useState(1);
  const [lastOpened, setLastOpened] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const isAdmin = canAccessFeature(JSON.parse(localStorage.getItem('user') || '{}'), 'scanDeleteAll');

  const load = useCallback(async () => {
    try {
      const response = await fetch(API);
      if (!response.ok) throw new Error('scans');
      setScans(await response.json());
      setState('ready');
    } catch {
      setState((now) => (now === 'ready' ? now : 'failed'));
    }
  }, []);
  // Load again whenever a scan starts or ends, so its row settles by itself.
  const running = activeScans.map(({ _id }) => _id).join();
  useEffect(() => { load(); }, [load, running]);
  useEffect(() => { localStorage.setItem(STORE, JSON.stringify(filters)); }, [filters]);

  const live = useMemo(() => {
    const now = new Map(activeScans.map((scan) => [scan._id, scan]));
    return scans.map((scan) => (now.has(scan._id) ? { ...scan, status: now.get(scan._id).status, progress: now.get(scan._id).progress } : scan));
  }, [scans, activeScans]);

  const change = (next) => { setFilters((now) => ({ ...now, ...next })); setPage(1); };
  const clear = () => change({ searchQuery: '', statusFilter: 'All', scanCategoryFilter: 'All' });
  const needle = filters.searchQuery.trim().toLowerCase();
  const listed = useMemo(() => live
    .filter((scan) => (filters.statusFilter === 'All' || scan.status === filters.statusFilter)
      && (filters.scanCategoryFilter === 'All' || kindOf(scan) === filters.scanCategoryFilter)
      && (!needle || [scan.scan_type, scan.scan_profile, scan.target, scan.triggered_by?.name].filter(Boolean).join(' ').toLowerCase().includes(needle)))
    .sort(ORDERS[order][1]), [live, filters, needle, order]);
  const activePage = Math.min(page, Math.max(1, Math.ceil(listed.length / PAGE_SIZE)));
  const filtered = Boolean(needle) || filters.statusFilter !== 'All' || filters.scanCategoryFilter !== 'All';
  const longest = Math.max(1, ...listed.map((scan) => secondsOf(scan) || 0));

  // A link to one scan opens it, and leaves its row marked once closed.
  useEffect(() => {
    if (!openId || state !== 'ready') return;
    setLastOpened(openId);
    const index = listed.findIndex((scan) => scan._id === openId);
    if (index !== -1) setPage(Math.floor(index / PAGE_SIZE) + 1);
  }, [openId, state]);

  const close = () => {
    setParams({}, { replace: true });
    requestAnimationFrame(() => document.getElementById(`scan-${openId}`)?.scrollIntoView({ block: 'nearest' }));
  };

  const deleteAll = async () => {
    setBusy(true);
    try {
      const response = await fetch(API, { method: 'DELETE' });
      if (!response.ok) throw new Error('delete');
      await load();
      setNotice({ text: isAdmin ? 'Scan history was deleted.' : 'Your scans were deleted.' });
    } catch {
      setNotice({ bad: true, text: 'The history could not be deleted. Try again.' });
    } finally {
      setBusy(false);
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Scans history" description="Every scan as a stop on its own track. Open one to see what it found.">
        {scans.length > 0 && <button type="button" onClick={() => setClearing(true)} className={DANGER}>{isAdmin ? 'Delete all history' : 'Delete my scans'}</button>}
      </PageHeader>

      {state === 'loading' && <div role="status" aria-label="Loading scans" className="space-y-6"><div className="grid gap-3 sm:grid-cols-3">{SCAN_KINDS.map(({ id }) => <div key={id} className="h-24 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />)}</div><div className="h-96 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70" /></div>}
      {state === 'failed' && <div role="alert" className={SURFACE}><EmptyState icon="sync_problem" title="Scans could not be loaded" description="Check that the server is running, then try again." actionLabel="Try again" onAction={() => { setState('loading'); load(); }} /></div>}
      {state === 'ready' && !scans.length && <div className={SURFACE}><EmptyState icon="history" title="No scans yet" description="Start by finding the devices on your network. Every scan after that is kept here." actionLabel="Find devices" onAction={() => navigate('/discovery')} secondaryLabel="Run a vulnerability scan" onSecondary={() => navigate('/scans')} /></div>}

      {state === 'ready' && scans.length > 0 && (
        <>
          <div role="group" aria-label="Kind of scan" className="grid gap-3 sm:grid-cols-3">
            {SCAN_KINDS.map(({ id, label, icon, about }) => {
              const own = live.filter((scan) => kindOf(scan) === id);
              const last = own.filter((scan) => scan.status === 'Completed').sort((a, b) => time(b) - time(a))[0];
              const on = filters.scanCategoryFilter === id;
              return (
                <button key={id} type="button" aria-pressed={on} onClick={() => change({ scanCategoryFilter: on ? 'All' : id })} className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${on ? 'border-primary bg-primary/5 dark:bg-primary/15' : 'border-slate-200 bg-white hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600'}`}>
                  <span aria-hidden="true" className={`material-symbols-outlined text-[22px] ${on ? 'text-primary' : 'text-slate-600 dark:text-slate-300'}`}>{icon}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">{label} <span className="font-normal tabular-nums text-slate-600 dark:text-slate-300">{own.length}</span></span>
                    <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-300">{about}</span>
                    <span className="mt-1.5 block text-xs text-slate-600 dark:text-slate-300">{last ? `Last finished ${timeAgo(last.started_at).toLowerCase()}` : 'Never finished one'}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className={`${SURFACE} overflow-hidden`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
              <div className="min-w-[12rem] flex-1"><input type="search" value={filters.searchQuery} onChange={(event) => change({ searchQuery: event.target.value })} aria-label="Search scans" placeholder="Target, type or person" className={FIELD} /></div>
              <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-[9rem_11rem]">
                <select value={filters.statusFilter} onChange={(event) => change({ statusFilter: event.target.value })} aria-label="Outcome" className={`${FIELD} pr-8`}><option value="All">Any outcome</option>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select>
                <select value={order} onChange={(event) => { setOrder(event.target.value); setPage(1); }} aria-label="Order" className={`${FIELD} pr-8`}>{Object.entries(ORDERS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}</select>
              </div>
              {filtered && <button type="button" onClick={clear} className="min-h-10 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10">Clear filters</button>}
            </div>
            {notice && <p role={notice.bad ? 'alert' : 'status'} className={`border-b border-slate-200 px-5 py-3 text-sm dark:border-slate-800 ${notice.bad ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>{notice.text}</p>}
            {listed.length ? (
              <>
                <ScanTracks scans={listed.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE)} longest={longest} chronological={order === 'newest' || order === 'oldest'} highlightId={openId || lastOpened} onOpen={(id) => setParams({ scan: id })} />
                <Pager page={activePage} pageSize={PAGE_SIZE} total={listed.length} noun="scans" onPage={setPage} />
              </>
            ) : <EmptyState icon="filter_alt_off" title="No scans match" description="Try another kind, outcome or search." secondaryLabel="Clear filters" onSecondary={clear} />}
          </div>
        </>
      )}

      {openId && <ScanRecord key={openId} scanId={openId} onClose={close} />}
      {clearing && (
        <ConfirmDialog title={isAdmin ? `Delete all ${scans.length} scans?` : 'Delete your scans?'} confirmLabel="Delete" busyLabel="Deleting…" busy={busy} onConfirm={deleteAll} onClose={() => setClearing(false)}>
          {isAdmin ? 'This removes the scan history of every user and cannot be undone. Devices and findings stay.' : 'This removes the scans you started and the findings they produced. It cannot be undone.'}
        </ConfirmDialog>
      )}
    </div>
  );
};

export default ScansHistory;
