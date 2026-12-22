import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import FindingReader from '../components/findings/FindingReader';
import ScoreScale, { binLabel, binOf, scoreOf } from '../components/findings/ScoreScale';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Dialog from '../components/ui/Dialog';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import Pager from '../components/ui/Pager';
import SeverityMark from '../components/ui/SeverityMark';
import { DANGER, FIELD, ICON_BUTTON, PRIMARY, SEGMENT, SEGMENT_OFF, SEGMENT_ON, SURFACE } from '../components/ui/controls';
import { getCategory, getEngine } from '../utils/findingKind';
import { isOpenFinding, levelName, severityOf, severityRank } from '../utils/risk';
import { timeAgo } from '../utils/timeAgo';

const { canAccessFeature } = require('../shared/rbac');

const API = 'http://localhost:5000/api/data/vulnerabilities';
const PAGE_SIZE = 8;
const WIDE = '(min-width: 1024px)';
const START = { query: '', severity: 'All', status: 'Open', engine: 'All', category: 'All', bin: null };
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const deviceName = (finding) => {
  const device = finding.device_id || {};
  return device.hostname && device.hostname !== 'Unknown' ? device.hostname : device.ip_address || 'No device';
};
const haystack = (finding) => [
  finding.title, finding.description, finding.evidence, finding.remediation, finding.cve_id, finding.service_name, finding.port,
  finding.device_id?.hostname, finding.device_id?.ip_address, finding.scan_id?.scan_type, finding.scan_id?.target,
].filter(Boolean).join(' ').toLowerCase();

const useWide = () => {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
};

const FindingsCenter = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const wide = useWide();
  const listRef = useRef(null);
  const [findings, setFindings] = useState([]);
  const [state, setState] = useState('loading');
  const [notice, setNotice] = useState(null);
  const [filters, setFilters] = useState(() => {
    const { focusSeverity, focusCategory } = location.state || {};
    return { ...START, severity: focusSeverity || 'All', category: focusCategory || 'All' };
  });
  const [page, setPage] = useState(1);
  const [currentId, setCurrentId] = useState(null);
  const [reading, setReading] = useState(false);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);
  const [clearing, setClearing] = useState(false);
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const canDelete = canAccessFeature(user, 'vulnerabilityDeleteAll');

  const load = useCallback(async () => {
    setState('loading');
    setNotice(null);
    try {
      const response = await fetch(API);
      if (!response.ok) throw new Error('findings');
      setFindings(await response.json());
      setState('ready');
    } catch {
      setState('failed');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const change = (next) => { setFilters((now) => ({ ...now, ...next })); setPage(1); };
  // A category belongs to its engine, so a new engine starts from all categories.
  const changeEngine = (engine) => change({ engine, category: 'All' });

  const engines = useMemo(() => [...new Set(findings.map(getEngine))].sort(), [findings]);
  const categories = useMemo(() => {
    const names = new Set(findings.filter((item) => filters.engine === 'All' || getEngine(item) === filters.engine).map(getCategory));
    if (filters.category !== 'All') names.add(filters.category);
    return [...names].sort();
  }, [findings, filters.engine, filters.category]);

  // Everything but the score column, so the scale keeps its shape while one column is chosen.
  const matching = useMemo(() => {
    const needle = filters.query.trim().toLowerCase();
    return findings
      .filter((item) => (filters.severity === 'All' || severityOf(item) === filters.severity.toLowerCase())
        && (filters.status === 'All' || isOpenFinding(item) === (filters.status === 'Open'))
        && (filters.engine === 'All' || getEngine(item) === filters.engine)
        && (filters.category === 'All' || getCategory(item) === filters.category)
        && (!needle || haystack(item).includes(needle)))
      .sort((a, b) => severityRank(severityOf(b)) - severityRank(severityOf(a)) || (scoreOf(b) || 0) - (scoreOf(a) || 0));
  }, [findings, filters]);
  const listed = filters.bin === null ? matching : matching.filter((item) => binOf(item) === filters.bin);
  const activePage = Math.min(page, Math.max(1, Math.ceil(listed.length / PAGE_SIZE)));
  const shown = listed.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE);
  const current = listed.find((item) => item._id === currentId) || shown[0] || null;
  const open = findings.filter(isOpenFinding);
  const solved = findings.length - open.length;
  const devices = new Set(open.map((item) => item.device_id?._id || item.device_id).filter(Boolean)).size;
  const filtered = JSON.stringify(filters) !== JSON.stringify(START);

  const show = (finding) => { setCurrentId(finding._id); if (!wide) setReading(true); };
  const onListKey = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || event.target.type === 'checkbox') return;
    const buttons = [...listRef.current.querySelectorAll('[data-finding]')];
    const next = buttons[buttons.indexOf(document.activeElement) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
    if (wide) setCurrentId(next.dataset.finding);
  };

  const patch = async (id, status) => {
    const response = await fetch(`${API}/${id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    if (!response.ok) throw new Error('save');
    return response.json();
  };
  const keep = (updated) => {
    const byId = new Map(updated.map((item) => [item._id, item]));
    setFindings((now) => now.map((item) => byId.get(item._id) || item));
  };

  const setStatus = async (finding, status) => {
    setBusy(true);
    setNotice(null);
    // Once solved it leaves the open list, so line up its neighbor to read next.
    const index = listed.findIndex((item) => item._id === finding._id);
    const neighbor = listed[index + 1] || listed[index - 1];
    try {
      keep([await patch(finding._id, status)]);
      const leaves = filters.status !== 'All' && filters.status !== status;
      if (!leaves) setCurrentId(finding._id);
      else { setCurrentId(neighbor?._id || null); setReading(false); setPicked((now) => now.filter((id) => id !== finding._id)); }
      setNotice({ text: status === 'Solved' ? 'Marked as solved.' : 'Open again.', undo: () => setStatus({ ...finding, status }, status === 'Solved' ? 'Open' : 'Solved') });
    } catch {
      setNotice({ bad: true, text: 'That change was not saved. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const setMany = async (status) => {
    setBusy(true);
    setNotice(null);
    const results = await Promise.allSettled(picked.map((id) => patch(id, status)));
    const saved = results.filter(({ status: outcome }) => outcome === 'fulfilled').map(({ value }) => value);
    keep(saved);
    const failed = picked.filter((_, index) => results[index].status === 'rejected');
    setPicked(failed);
    setNotice(failed.length
      ? { bad: true, text: `${saved.length} saved, ${failed.length} not saved. The rest are still ticked.` }
      : { text: `${plural(saved.length, 'finding', 'findings')} ${status === 'Solved' ? 'marked as solved' : 'open again'}.` });
    setBusy(false);
  };

  const deleteAll = async () => {
    setBusy(true);
    try {
      const response = await fetch(API, { method: 'DELETE' });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'The findings could not be deleted.');
      setFindings([]);
      setPicked([]);
      setCurrentId(null);
      setNotice({ text: 'All findings were deleted.' });
    } catch (problem) {
      setNotice({ bad: true, text: problem.message });
    } finally {
      setBusy(false);
      setClearing(false);
    }
  };

  const pickedHere = shown.length > 0 && shown.every(({ _id }) => picked.includes(_id));
  const pageIds = shown.map(({ _id }) => _id);
  const sentence = !findings.length ? 'Problems that scans find will be listed here.'
    : open.length ? `${plural(open.length, 'problem is', 'problems are')} open on ${plural(devices, 'device', 'devices')}. ${solved ? `${solved} solved so far.` : 'None solved yet.'}`
      : `All ${findings.length} findings are solved.`;

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Findings" description={state === 'ready' ? sentence : 'Every problem your scans have found.'}>
        <button type="button" aria-label="Refresh" title="Refresh" disabled={state === 'loading'} onClick={load} className={ICON_BUTTON}><span className="material-symbols-outlined text-[20px]">refresh</span></button>
        {canDelete && <button type="button" disabled={!findings.length} onClick={() => setClearing(true)} className={DANGER}>Delete all</button>}
        <Link to="/scans" className={PRIMARY}>Run a scan</Link>
      </PageHeader>

      {state === 'loading' && (
        <div role="status" aria-label="Loading findings" className="space-y-6">
          <div className="h-48 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"><div className="h-96 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70" /><div className="hidden h-96 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70 lg:block" /></div>
        </div>
      )}
      {state === 'failed' && <div role="alert" className={SURFACE}><EmptyState icon="sync_problem" title="Findings could not be loaded" description="Check that the server is running, then try again." actionLabel="Try again" onAction={load} /></div>}
      {state === 'ready' && !findings.length && <div className={SURFACE}><EmptyState icon="verified_user" title="No findings yet" description="Run a vulnerability scan and what it finds appears here, placed by how serious it is." actionLabel="Run a scan" onAction={() => navigate('/scans')} /></div>}

      {state === 'ready' && findings.length > 0 && (
        <>
          <section aria-label="Findings by CVSS score" className={`${SURFACE} px-4 pb-4 pt-3 sm:px-6 sm:pb-5`}>
            <ScoreScale findings={matching} bin={filters.bin} currentId={current?._id} onBin={(bin) => change({ bin })} />
            <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">One square is one finding, placed at its CVSS score and colored by the severity the scanner gave it. Outlined squares are solved. Choose a column to list only those.</p>
          </section>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Status" className="flex rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
                {[['Open', open.length], ['Solved', solved], ['All', findings.length]].map(([label, count]) => (
                  <button key={label} type="button" aria-pressed={filters.status === label} onClick={() => change({ status: label })} className={`${SEGMENT} ${filters.status === label ? SEGMENT_ON : SEGMENT_OFF}`}>{label} <span className="tabular-nums">{count}</span></button>
                ))}
              </div>
              <div className="min-w-[12rem] flex-1"><input type="search" value={filters.query} onChange={(event) => change({ query: event.target.value })} aria-label="Search findings" placeholder="Title, CVE, device or port" className={FIELD} /></div>
              <div className="grid w-full grid-cols-2 gap-2 md:w-auto md:grid-cols-[8.5rem_8rem_11rem]">
                <select value={filters.severity} onChange={(event) => change({ severity: event.target.value })} aria-label="Severity" className={`${FIELD} pr-8`}>
                  <option value="All">Any severity</option>{['Critical', 'High', 'Medium', 'Low', 'Info'].map((level) => <option key={level}>{level}</option>)}
                </select>
                <select value={filters.engine} onChange={(event) => changeEngine(event.target.value)} aria-label="Scanner" className={`${FIELD} pr-8`}>
                  <option value="All">Any scanner</option>{engines.map((engine) => <option key={engine}>{engine}</option>)}
                </select>
                <select value={filters.category} onChange={(event) => change({ category: event.target.value })} aria-label="Category" className={`${FIELD} col-span-2 pr-8 md:col-span-1`}>
                  <option value="All">Any category</option>{categories.map((category) => <option key={category}>{category}</option>)}
                </select>
              </div>
            </div>
            {(filtered || notice) && <div className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
              <p>{plural(listed.length, 'finding', 'findings')}{filters.bin !== null ? `, ${binLabel(filters.bin)}` : ''}</p>
              {filtered && <button type="button" onClick={() => { setFilters(START); setPage(1); }} className="min-h-9 font-medium text-primary hover:underline">Clear filters</button>}
              {notice && <p role={notice.bad ? 'alert' : 'status'} className={notice.bad ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-white'}>{notice.text}{notice.undo && <button type="button" disabled={busy} onClick={notice.undo} className="ml-2 min-h-9 font-medium text-primary hover:underline">Undo</button>}</p>}
            </div>}
          </div>

          {!listed.length ? (
            <div className={SURFACE}><EmptyState icon="filter_alt_off" title={filters.status === 'Open' && !open.length ? 'Nothing is open' : 'No findings match'} description={filters.status === 'Open' && !open.length ? 'Every finding on record has been solved.' : 'Try fewer filters or a shorter search.'} secondaryLabel={filtered ? 'Clear filters' : undefined} onSecondary={() => { setFilters(START); setPage(1); }} /></div>
          ) : (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
              <section aria-label="Findings list" className={`${SURFACE} min-w-0 overflow-hidden`}>
                <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 px-4 dark:border-slate-800">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={pickedHere} onChange={() => setPicked((now) => (pickedHere ? now.filter((id) => !pageIds.includes(id)) : [...new Set([...now, ...pageIds])]))} className="h-4 w-4 rounded border-slate-400 text-primary dark:border-slate-500 dark:bg-slate-900" />
                    {picked.length ? `${picked.length} ticked` : 'Tick this page'}
                  </label>
                  {picked.length > 0 && (
                    <span className="ml-auto flex">
                      <button type="button" disabled={busy} onClick={() => setMany('Solved')} className="min-h-10 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-50">Mark solved</button>
                      <button type="button" disabled={busy} onClick={() => setMany('Open')} className="min-h-10 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-50">Reopen</button>
                    </span>
                  )}
                </div>
                <ul ref={listRef} onKeyDown={onListKey} className="divide-y divide-slate-100 dark:divide-slate-800">
                  {shown.map((item) => {
                    const on = wide && item._id === current?._id;
                    const live = isOpenFinding(item);
                    return (
                      <li key={item._id} className={`flex items-start transition-colors ${on ? 'bg-primary/10 dark:bg-primary/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                        <label className="flex cursor-pointer self-stretch py-4 pl-4 pr-3"><input type="checkbox" aria-label={`Tick ${item.title || item.cve_id || 'finding'}`} checked={picked.includes(item._id)} onChange={() => setPicked((now) => (now.includes(item._id) ? now.filter((id) => id !== item._id) : [...now, item._id]))} className="mt-0.5 h-4 w-4 rounded border-slate-400 text-primary dark:border-slate-500 dark:bg-slate-900" /></label>
                        <button type="button" data-finding={item._id} aria-current={on || undefined} onClick={() => show(item)} className="flex min-w-0 flex-1 items-start gap-3 py-3.5 pr-4 text-left">
                          {live ? <SeverityMark severity={severityOf(item)} className="mt-[5px]" /> : <span aria-hidden="true" className="material-symbols-outlined -ml-1 text-[18px] text-emerald-700 dark:text-emerald-400">check</span>}
                          <span className="min-w-0 flex-1">
                            <span className={`block break-words text-sm font-medium leading-snug ${live ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>{item.title || item.cve_id || 'Untitled finding'}</span>
                            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{live ? levelName(severityOf(item)) : 'Solved'} on {deviceName(item)}{item.port ? <>, port <span className="font-mono">{item.port}</span></> : ''}, seen {timeAgo(item.last_seen || item.detected_at).toLowerCase()}</span>
                          </span>
                          <span className="pt-px font-mono text-sm tabular-nums text-slate-700 dark:text-slate-200">{scoreOf(item)?.toFixed(1) || '–'}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <Pager page={activePage} pageSize={PAGE_SIZE} total={listed.length} noun="findings" onPage={(next) => { setPage(next); setCurrentId(null); }} />
              </section>
              {wide && current && (
                <section aria-label="Selected finding" data-lenis-prevent className={`${SURFACE} sticky top-6 max-h-[calc(100vh-6.5rem)] overflow-y-auto p-6 xl:p-8`}>
                  <FindingReader key={current._id} finding={current} busy={busy} onStatus={setStatus} />
                </section>
              )}
            </div>
          )}
        </>
      )}

      {!wide && reading && current && (
        <Dialog title="Finding" onClose={() => setReading(false)} width="max-w-2xl">
          <div className="mt-4"><FindingReader finding={current} busy={busy} onStatus={setStatus} heading="h3" /></div>
          <button type="button" onClick={() => setReading(false)} className="mt-6 min-h-11 w-full rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">Close</button>
        </Dialog>
      )}
      {clearing && (
        <ConfirmDialog title={`Delete all ${findings.length} findings?`} confirmLabel="Delete all" busyLabel="Deleting…" busy={busy} onConfirm={deleteAll} onClose={() => setClearing(false)}>
          This removes them for everyone and cannot be undone. Devices and scans stay.
        </ConfirmDialog>
      )}
    </div>
  );
};

export default FindingsCenter;
