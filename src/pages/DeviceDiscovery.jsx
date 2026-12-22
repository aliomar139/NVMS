import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SCANS } from '../utils/scanKinds';
import { useLocation, useNavigate } from 'react-router-dom';
import AddressField from '../components/discovery/AddressField';
import MissingToolsNotice from '../components/scans/MissingToolsNotice';
import BackLink from '../components/ui/BackLink';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import ExportMenu from '../components/ui/ExportMenu';
import PageHeader from '../components/ui/PageHeader';
import ViewSwitch, { useView } from '../components/ui/ViewSwitch';
import Pager from '../components/ui/Pager';
import SeverityMark from '../components/ui/SeverityMark';
import { Skeleton } from '../components/ui/Skeleton';
import { DANGER, FIELD, ICON_BUTTON, PRIMARY, SECONDARY, SURFACE } from '../components/ui/controls';
import { useScan } from '../context/ScanContext';
import { useToast } from '../context/ToastContext';
import { deviceTypeFromOs } from '../utils/deviceType';
import { deviceReport, deviceSheets } from '../utils/deviceExports';
import { downloadExcel, downloadText } from '../utils/download';
import { ipToInt, parseTarget, subnetOf, toIp } from '../utils/ipRange';
import { LEVELS, isOpenFinding, levelName, severityRank, worstOpen } from '../utils/risk';
import { timeAgo } from '../utils/timeAgo';
const { canAccessFeature } = require('../shared/rbac');

const API = 'http://localhost:5000/api/data';
const DISCOVERY_FILTER_STORAGE_KEY = 'device_discovery_filters';
const PAGE_SIZE = 8;
const ACTIVE = ['Running', 'Pending'];
const FINISHED = ['Completed', 'Failed', 'Cancelled'];

// Values are the names the server knows.
const SCAN_CHOICES = [
  ['Quick Scan (Ping Sweep)', 'Quick', 'Who answers a ping'],
  ['Full Discovery Scan', 'Full discovery', 'Several passes, finds quiet devices too'],
  ['Full Scan (Ports & OS)', 'Ports and systems', 'Adds open ports and operating systems'],
  ['Deep Discovery (Aggressive)', 'Deep', 'Everything above, slow and easy to notice'],
  ['Scheduled Scan', 'Later', 'A full discovery at a time you pick'],
];

// Scan types that perform host discovery (i.e. populate scan.devices with the
// devices they found). Vulnerability / web scans are excluded on purpose.
const DISCOVERY_SCAN_TYPES = new Set([
  'Full Discovery Scan',
  'Full Scan (Ports & OS)',
  'Deep Discovery (Aggressive)',
  'Quick Scan (Ping Sweep)'
]);

const scanTimestamp = (s) => new Date(s.ended_at || s.started_at || s.scheduled_at || 0).getTime();

// "New" devices = those found by the most recent completed discovery scan that
// were NOT present in the discovery scan before it. Needs at least two scans to
// establish a baseline; otherwise nothing is flagged (we don't mark everything new).
const computeNewDeviceIds = (scans) => {
  const discovery = (scans || [])
    .filter(s => s.status === 'Completed' && DISCOVERY_SCAN_TYPES.has(s.scan_type))
    .sort((a, b) => scanTimestamp(b) - scanTimestamp(a));
  if (discovery.length < 2) return new Set();

  const idsOf = (scan) => new Set((scan.devices || []).map(d => String(d && d._id ? d._id : d)));
  const latestIds = idsOf(discovery[0]);
  const prevIds = idsOf(discovery[1]);

  const result = new Set();
  latestIds.forEach((id) => { if (!prevIds.has(id)) result.add(id); });
  return result;
};

const savedFilters = () => {
  try { return JSON.parse(localStorage.getItem(DISCOVERY_FILTER_STORAGE_KEY) || '{}'); } catch { return {}; }
};
const savedRange = () => {
  try {
    const { targetRange } = JSON.parse(localStorage.getItem('scanPreferences') || '{}');
    if (targetRange) return targetRange;
  } catch { /* fall through to the last range used */ }
  return localStorage.getItem('discovery_ipRange') || '192.168.0.0/24';
};

const toView = (device, findings, newIds) => {
  const os = device.operating_system || 'Unknown';
  const named = device.hostname && device.hostname !== 'Unknown';
  return {
    id: device._id,
    name: named ? device.hostname : device.ip_address,
    ip: device.ip_address,
    mac: device.mac_address || 'Unknown',
    os: os === 'Unknown OS' ? 'Unknown' : os,
    type: deviceTypeFromOs(os),
    online: (device.status || '').toLowerCase() === 'online',
    risk: worstOpen(findings),
    findings: findings.filter(isOpenFinding).length,
    lastSeen: device.last_seen,
    openPorts: device.open_ports || [],
    isNew: newIds.has(String(device._id)),
  };
};

const SORT = {
  name: (device) => device.name.toLowerCase(),
  ip: (device) => ipToInt(device.ip) ?? 0,
  mac: (device) => device.mac,
  os: (device) => device.os.toLowerCase(),
  openPortsCount: (device) => device.openPorts.length,
  risk: (device) => severityRank(device.risk),
  lastSeen: (device) => new Date(device.lastSeen || 0).getTime() || 0,
};
const COLUMNS = [['name', 'Device'], ['ip', 'Address', 'hidden sm:table-cell'], ['mac', 'MAC', 'hidden xl:table-cell'], ['os', 'System', 'hidden md:table-cell'], ['openPortsCount', 'Open ports', 'hidden lg:table-cell'], ['risk', 'Risk'], ['lastSeen', 'Last seen', 'hidden md:table-cell']];

const DeviceDiscovery = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const { addScan, activeDiscoveryScans } = useScan();
  const canDelete = canAccessFeature(JSON.parse(localStorage.getItem('user') || '{}'), 'deviceMutation');

  const [ipRange, setIpRange] = useState(savedRange);
  const [scanType, setScanType] = useState(() => {
    const saved = localStorage.getItem('discovery_scanType');
    return SCAN_CHOICES.some(([value]) => value === saved) ? saved : 'Full Discovery Scan';
  });
  const [scheduledTime, setScheduledTime] = useState('');
  const [filters, setFilters] = useState(() => {
    const saved = savedFilters();
    return {
      searchQuery: saved.searchQuery || '',
      filterStatus: ['Active', 'Offline'].includes(saved.filterStatus) ? saved.filterStatus : 'All',
      filterRisk: ['Critical', 'High', 'Medium', 'Low', 'None'].includes(saved.filterRisk) ? saved.filterRisk : 'All',
      sortConfig: SORT[saved.sortConfig?.key] ? saved.sortConfig : { key: 'risk', direction: 'desc' },
    };
  });
  const { searchQuery, filterStatus, filterRisk, sortConfig } = filters;
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ devices: [], findings: [], scans: [] });
  const [loadState, setLoadState] = useState('loading');
  const [scan, setScan] = useState(null); // the discovery scan this page is following
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [viewed, setViewed] = useState(null);
  const [cell, setCell] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useView(['map', 'list'], location.state?.focusAtRisk ? 'list' : 'map');
  const poll = useRef(null);

  const load = useCallback(async () => {
    try {
      const [devices, findings, scans] = await Promise.all(['devices', 'vulnerabilities', 'scans'].map((name) => fetch(`${API}/${name}`).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`${name} failed`))))));
      setData({ devices, findings, scans });
      setLoadState('ready');
      return scans;
    } catch (err) {
      console.error('Failed to load devices:', err);
      setLoadState((now) => (now === 'ready' ? now : 'error'));
      return [];
    }
  }, []);

  const follow = useCallback((scanId) => {
    clearInterval(poll.current);
    poll.current = setInterval(async () => {
      try {
        const res = await fetch(`${API}/scans/${scanId}/status`);
        if (!res.ok) return;
        const status = await res.json();
        setScan((now) => ({ ...now, ...status, _id: scanId, target: status.target || now?.target }));
        if (FINISHED.includes(status.status)) {
          clearInterval(poll.current);
          load();
        }
      } catch (err) {
        console.error('Scan status:', err);
      }
    }, 2000);
  }, [load]);

  useEffect(() => {
    load().then((scans) => {
      const running = scans.find((item) => ACTIVE.includes(item.status) && DISCOVERY_SCAN_TYPES.has(item.scan_type));
      if (running) { setScan(running); follow(running._id); }
    });
    return () => clearInterval(poll.current);
  }, [load, follow]);

  // The range and scan type set in Settings win, so a change there shows up here.
  useEffect(() => {
    fetch(`${API}/system/config`)
      .then((res) => (res.ok ? res.json() : null))
      .then((config) => {
        if (!config?.scanPreferences?.targetRange) return;
        setIpRange(config.scanPreferences.targetRange);
        const preferred = DEFAULT_SCANS[config.scanPreferences.defaultScanType];
        if (preferred) setScanType(preferred);
        localStorage.setItem('scanPreferences', JSON.stringify(config.scanPreferences));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem('discovery_ipRange', ipRange);
    localStorage.setItem('discovery_scanType', scanType);
  }, [ipRange, scanType]);
  useEffect(() => {
    localStorage.setItem(DISCOVERY_FILTER_STORAGE_KEY, JSON.stringify(filters));
    setPage(1);
  }, [filters]);

  const devices = useMemo(() => {
    const newIds = computeNewDeviceIds(data.scans);
    const byDevice = new Map();
    data.findings.forEach((finding) => {
      const id = String(finding.device_id?._id || '');
      if (!byDevice.has(id)) byDevice.set(id, []);
      byDevice.get(id).push(finding);
    });
    return data.devices.map((device) => toView(device, byDevice.get(String(device._id)) || [], newIds));
  }, [data]);

  const target = useMemo(() => parseTarget(ipRange), [ipRange]);
  const subnets = useMemo(() => {
    const counts = new Map();
    devices.forEach((device) => {
      const subnet = subnetOf(device.ip);
      if (subnet) counts.set(subnet, (counts.get(subnet) || 0) + 1);
    });
    if (target) {
      const start = toIp(target.start - (target.start % 256));
      if (!counts.has(start)) counts.set(start, 0);
    }
    return [...counts].sort((a, b) => ipToInt(a[0]) - ipToInt(b[0]));
  }, [devices, target]);

  // Show the typed range; when it holds nothing yet, prefer a network that does.
  const typed = target ? toIp(target.start - (target.start % 256)) : null;
  const inside = target && subnets.find(([subnet, count]) => count && ipToInt(subnet) + 255 >= target.start && ipToInt(subnet) <= target.end);
  const busiest = [...subnets].sort((a, b) => b[1] - a[1])[0];
  const current = subnets.some(([subnet]) => subnet === viewed) ? viewed : (inside || busiest || [typed || '192.168.0.0'])[0];

  const running = (activeDiscoveryScans || []).find((item) => ACTIVE.includes(item.status)) || (scan && ACTIVE.includes(scan.status) ? scan : null);
  const progress = running ? (scan?._id === running._id ? scan.progress : running.progress) || 0 : 0;
  const scanRange = running && parseTarget(running.target);

  const base = ipToInt(current);
  const inView = devices.filter((device) => subnetOf(device.ip) === current);
  const picked = cell === null ? null : inView.find((device) => ipToInt(device.ip) === base + cell);
  const pickedIp = cell === null ? null : toIp(base + cell);

  const start = async (event) => {
    event?.preventDefault();
    setError('');
    if (scanType === 'Scheduled Scan' && !scheduledTime) { setError('Choose a date and time first.'); return; }
    setStarting(true);
    try {
      const res = await fetch(`${API}/scans/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: ipRange.trim(), scanType, scheduledTime }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'The scan could not be started.');
      if (scanType === 'Scheduled Scan') {
        showToast({ type: 'success', message: `Scan planned for ${new Date(scheduledTime).toLocaleString()}.` });
      } else {
        setScan({ _id: body.scanId, status: 'Running', progress: 0, target: ipRange.trim(), scan_type: scanType, started_at: new Date().toISOString() });
        if (typed) setViewed(typed);
        setCell(null);
        follow(body.scanId);
      }
      addScan(body.scanId);
    } catch (err) {
      setError(err.message);
    } finally { setStarting(false); }
  };

  const cancel = async () => {
    try {
      const res = await fetch(`${API}/scans/${running._id}/cancel`, { method: 'POST' });
      if (!res.ok) throw new Error('The scan could not be stopped.');
      clearInterval(poll.current);
      setScan({ ...running, status: 'Cancelled' });
      addScan(running._id);
      load();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await fetch(`${API}/devices${deleting === 'all' ? '' : `/${deleting.id}`}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Nothing was deleted. The server refused or did not answer.');
      setDeleting(null);
      setCell(null);
      await load();
    } catch (err) {
      showToast({ type: 'error', message: err.message });
    } finally { setBusy(false); }
  };

  const shown = useMemo(() => {
    const text = searchQuery.trim().toLowerCase();
    const value = SORT[sortConfig.key];
    const direction = sortConfig.direction === 'asc' ? 1 : -1;
    return devices
      .filter((device) => (!text || `${device.name} ${device.ip} ${device.mac}`.toLowerCase().includes(text))
        && (filterStatus === 'All' || device.online === (filterStatus === 'Active'))
        && (filterRisk === 'All' || levelName(device.risk) === filterRisk))
      .sort((a, b) => {
        const [x, y] = [value(a), value(b)];
        return (x < y ? -1 : x > y ? 1 : 0) * direction || ipToInt(a.ip) - ipToInt(b.ip);
      });
  }, [devices, searchQuery, filterStatus, filterRisk, sortConfig]);
  const lastPage = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const visiblePage = Math.min(page, lastPage);

  const set = (change) => setFilters((now) => ({ ...now, ...change }));
  const open = (device) => navigate(`/discovery/${device.id}`, { state: { from: `/discovery?view=${view}`, fromLabel: 'devices' } });
  const exportRows = shown.map((device) => ({ ...device, vulnerabilities: data.findings.filter((finding) => finding.device_id?._id === device.id) }));
  const offline = devices.filter((device) => !device.online).length;
  const fresh = devices.filter((device) => device.isNew).length;
  const unknown = devices.filter((device) => device.os === 'Unknown').length;
  const lastDone = data.scans.filter((item) => item.status === 'Completed' && item.ended_at).sort((a, b) => new Date(b.ended_at) - new Date(a.ended_at))[0];
  const lead = loadState !== 'ready' ? 'See which addresses answer, and what is behind them.'
    : devices.length ? [`${devices.length} devices on ${subnets.filter(([, count]) => count).length} networks`, fresh && `${fresh} new since the scan before`, offline && `${offline} offline`, unknown && `${unknown} with an unknown system`].filter(Boolean).join(', ')
      : 'Nothing found yet. Start with your own network.';

  return (
    <div className="space-y-6 animate-fade-in">
      <BackLink />
      <PageHeader title="Devices" description={lead}>
        <ViewSwitch label="View" value={view} onChange={setView} options={[['map', 'Map and scan'], ['list', 'List', loadState === 'ready' ? devices.length : null]]} />
      </PageHeader>
      {view === 'map' && <MissingToolsNotice requires={['nmap']} />}

      {view === 'map' && <section className={`${SURFACE} grid overflow-clip xl:grid-cols-[minmax(0,1fr)_21rem]`}>
        <div className="min-w-0 p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            {subnets.length > 6 ? (
              <select aria-label="Network shown" value={current} onChange={(event) => { setViewed(event.target.value); setCell(null); }} className={`${FIELD} !w-auto pr-10 font-mono`}>
                {subnets.map(([subnet, count]) => <option key={subnet} value={subnet}>{subnet}/24 ({count})</option>)}
              </select>
            ) : (
              <div className="flex flex-wrap gap-x-5 gap-y-1" role="group" aria-label="Network shown">
                {subnets.map(([subnet, count]) => (
                  <button key={subnet} type="button" aria-pressed={subnet === current} onClick={() => { setViewed(subnet); setCell(null); }} className={`flex min-h-10 items-center gap-2 border-b-2 font-mono text-sm transition-colors ${subnet === current ? 'border-primary font-medium text-slate-900 dark:text-white' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}>
                    {subnet.replace(/\.0$/, '')}<span className="text-xs font-normal text-slate-500 dark:text-slate-400">{count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {loadState === 'loading' ? <Skeleton className="h-[430px] sm:h-[510px]" /> : loadState === 'error' ? (
            <EmptyState icon="sync_problem" title="Devices could not be loaded" description="Check that the backend is running, then try again." actionLabel="Try again" onAction={() => { setLoadState('loading'); load(); }} />
          ) : (
            <AddressField subnet={current} devices={inView} target={target} scan={scanRange ? { ...scanRange, progress } : null} selected={cell} onSelect={setCell} onOpen={open} />
          )}
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-[3px] bg-slate-700 dark:bg-slate-300" />Answers</span>
            <span className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-[3px] border-2 border-slate-500" />Offline</span>
            {LEVELS.map((level) => <span key={level} className="flex items-center gap-2"><SeverityMark severity={level} className="!h-3.5 !w-3.5" />{levelName(level)} risk</span>)}
            {fresh > 0 && <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-primary" />New</span>}
          </div>
        </div>

        <div className="flex flex-col border-t border-slate-200 dark:border-slate-800 xl:border-l xl:border-t-0">
          {running ? (
            <div className="p-5 sm:p-6" role="status">
              <p className="text-sm text-slate-500 dark:text-slate-400">Scanning now</p>
              <p className="mt-1 break-all font-mono text-lg font-medium text-slate-900 dark:text-white">{running.target}</p>
              <p className="mt-5 text-5xl font-medium tracking-tight tabular-nums text-slate-900 dark:text-white">{Math.round(progress)}<span className="text-2xl text-slate-500 dark:text-slate-400">%</span></p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full origin-left rounded-full bg-primary transition-transform duration-1000" style={{ transform: `scaleX(${progress / 100})` }} /></div>
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{running.scan_type}, started {timeAgo(running.started_at).toLowerCase()}. You can leave this page, it keeps going.</p>
              <button type="button" onClick={cancel} className={`${DANGER} mt-5 w-full`}>Cancel active scan</button>
            </div>
          ) : (
            <form onSubmit={start} className="p-5 sm:p-6">
              <label htmlFor="target" className="block text-sm font-medium text-slate-700 dark:text-slate-200">Addresses to scan</label>
              <input id="target" required value={ipRange} onChange={(event) => { setIpRange(event.target.value); setViewed(null); setCell(null); setError(''); }} placeholder="192.168.1.0/24" spellCheck="false" autoComplete="off" className={`${FIELD} mt-1.5 font-mono`} />
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{target ? `${(target.end - target.start + 1).toLocaleString('en-US')} ${target.end === target.start ? 'address' : 'addresses'}` : 'A range like 192.168.1.0/24, one address, or a host name'}</p>
              <fieldset className="mt-5">
                <legend className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-200">How hard to look</legend>
                {SCAN_CHOICES.map(([value, label, hint]) => (
                  <label key={value} className={`-mx-2 flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 transition-colors ${scanType === value ? 'bg-primary/5 dark:bg-primary/15' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}>
                    <input type="radio" name="scan-type" value={value} checked={scanType === value} onChange={() => setScanType(value)} className="mt-0.5 border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-900 text-[#0b6bd0] focus:ring-primary/30" />
                    <span className="text-sm leading-5"><span className="font-medium text-slate-900 dark:text-white">{label}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span></span>
                  </label>
                ))}
              </fieldset>
              {scanType === 'Scheduled Scan' && (
                <div className="mt-3">
                  <label htmlFor="when" className="block text-sm font-medium text-slate-700 dark:text-slate-200">Date and time</label>
                  <input id="when" type="datetime-local" value={scheduledTime} onChange={(event) => setScheduledTime(event.target.value)} className={`${FIELD} mt-1.5`} />
                </div>
              )}
              {(error || scan?.status === 'Failed') && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">{error || scan.error_message || 'The last scan failed.'}</p>}
              <button type="submit" disabled={starting} className={`${PRIMARY} mt-5 w-full`}>{starting ? 'Starting…' : scanType === 'Scheduled Scan' ? 'Schedule scan' : 'Start discovery'}</button>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{lastDone ? `Last finished ${timeAgo(lastDone.ended_at).toLowerCase()}, on ${lastDone.target}` : 'No scan has finished yet'}</p>
            </form>
          )}

          <div className="mt-auto min-h-[9.5rem] border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-5 sm:p-6" aria-live="polite">
            {cell === null ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Pick an address in the grid to see what is there.</p>
            ) : (
              <>
                <p className="font-mono text-sm text-slate-500 dark:text-slate-400">{pickedIp}</p>
                <p className="mt-0.5 break-words text-base font-medium text-slate-900 dark:text-white">{picked ? picked.name : 'Nothing found here'}</p>
                {picked ? (
                  <>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{picked.os === 'Unknown' ? 'Unknown system' : picked.os}, {picked.online ? 'online' : 'offline'}, {picked.openPorts.length} open {picked.openPorts.length === 1 ? 'port' : 'ports'}</p>
                    <p className="mt-1 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">{picked.findings > 0 && <SeverityMark severity={picked.risk} />}{picked.findings ? `${picked.findings} open ${picked.findings === 1 ? 'finding' : 'findings'}` : 'No open findings'}</p>
                    <button type="button" onClick={() => open(picked)} className={`${SECONDARY} mt-3`}>Open device</button>
                  </>
                ) : !running && (
                  <button type="button" onClick={() => { setIpRange(pickedIp); setViewed(current); }} className={`${SECONDARY} mt-3`}>Scan only this address</button>
                )}
              </>
            )}
          </div>
        </div>
      </section>}

      {view === 'list' && running && (
        <button type="button" onClick={() => setView('map')} className={`${SURFACE} flex min-h-12 w-full items-center gap-3 px-5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60`}>
          <span className="font-medium text-primary tabular-nums">{Math.round(progress)}%</span>Scanning <span className="font-mono">{running.target}</span><span className="ml-auto font-medium text-primary">Watch</span>
        </button>
      )}

      {view === 'list' && <section className={SURFACE}>
        <header className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-base font-medium text-slate-900 dark:text-white">Everything found so far</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" aria-label="Search devices" placeholder="IP, name or MAC" value={searchQuery} onChange={(event) => set({ searchQuery: event.target.value })} className={`${FIELD} sm:!w-48`} />
            <select aria-label="Status" value={filterStatus} onChange={(event) => set({ filterStatus: event.target.value })} className={`${FIELD} !w-auto pr-9`}><option value="All">Any status</option><option value="Active">Online</option><option value="Offline">Offline</option></select>
            <select aria-label="Risk" value={filterRisk} onChange={(event) => set({ filterRisk: event.target.value })} className={`${FIELD} !w-auto pr-9`}><option value="All">Any risk</option>{['Critical', 'High', 'Medium', 'Low'].map((level) => <option key={level}>{level}</option>)}<option value="None">No findings</option></select>
            <ExportMenu disabled={!shown.length} items={[
              { label: 'Excel (.xlsx)', icon: 'table_chart', onClick: () => downloadExcel(deviceSheets(exportRows), `cyberguard_discovery_${Date.now()}.xlsx`) },
              { label: 'Log (.txt)', icon: 'description', onClick: () => downloadText(deviceReport(exportRows), `cyberguard_device_logs_${Date.now()}.txt`) },
            ]} />
            <button type="button" disabled={!devices.length} onClick={() => setDeleting('all')} className={DANGER}>Delete all</button>
          </div>
        </header>
        {loadState === 'loading' ? (
          <div role="status" className="space-y-3 px-6 pb-6"><span className="sr-only">Loading devices</span>{[0, 1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-11" />)}</div>
        ) : !shown.length ? (
          <div className="border-t border-slate-200 dark:border-slate-800">
            <EmptyState
              icon={devices.length ? 'filter_alt_off' : 'travel_explore'}
              title={devices.length ? 'No devices match these filters' : 'No devices discovered yet'}
              description={devices.length ? 'Clear the search, status or risk filter.' : 'Run a discovery scan and they will be listed here.'}
              secondaryLabel={devices.length ? 'Clear filters' : undefined}
              onSecondary={() => set({ searchQuery: '', filterStatus: 'All', filterRisk: 'All' })}
            />
          </div>
        ) : (
          <>
            <table className="w-full table-auto text-left text-sm">
              <thead>
                <tr className="border-y border-slate-200 dark:border-slate-800">
                  {COLUMNS.map(([key, label, hide = '']) => {
                    const on = sortConfig.key === key;
                    return (
                      <th key={key} scope="col" aria-sort={on ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className={`px-3 first:pl-5 sm:first:pl-6 ${hide}`}>
                        <button type="button" onClick={() => set({ sortConfig: { key, direction: on && sortConfig.direction === 'asc' ? 'desc' : 'asc' } })} className={`flex min-h-10 items-center gap-1 whitespace-nowrap text-xs ${on ? 'font-medium text-slate-900 dark:text-white' : 'font-normal text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}>
                          {label}{on && <span className="material-symbols-outlined text-[14px]">{sortConfig.direction === 'asc' ? 'arrow_upward' : 'arrow_downward'}</span>}
                        </button>
                      </th>
                    );
                  })}
                  {canDelete && <th scope="col" className="w-14"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shown.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE).map((device) => (
                  <tr key={device.id} onClick={() => open(device)} className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="max-w-[9.5rem] px-3 py-3 pl-5 sm:max-w-[16rem] sm:pl-6">
                      <button type="button" onClick={(event) => { event.stopPropagation(); open(device); }} className="block max-w-full truncate text-left font-medium text-slate-900 dark:text-white hover:underline">{device.name}</button>
                      <span className="text-xs text-slate-500 dark:text-slate-400">{device.isNew && <span className="font-medium text-primary">New, </span>}{device.online ? 'Online' : 'Offline'}</span>
                      <span className="block font-mono text-xs text-slate-600 dark:text-slate-300 sm:hidden">{device.ip}</span>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-3 font-mono text-[13px] text-slate-700 dark:text-slate-200 sm:table-cell">{device.ip}</td>
                    <td className="hidden whitespace-nowrap px-3 py-3 font-mono text-[13px] text-slate-500 dark:text-slate-400 xl:table-cell">{device.mac}</td>
                    <td className="hidden max-w-[13rem] truncate px-3 py-3 text-slate-700 dark:text-slate-200 md:table-cell">{device.os}</td>
                    <td className="hidden max-w-[12rem] truncate px-3 py-3 font-mono text-[13px] text-slate-700 dark:text-slate-200 lg:table-cell">{device.openPorts.length ? device.openPorts.map((port) => port.port).join(' ') : <span className="font-sans text-slate-500 dark:text-slate-400">None known</span>}</td>
                    <td className="px-3 py-3"><span className="flex items-center gap-2 text-slate-900 dark:text-white">{device.risk !== 'none' && <SeverityMark severity={device.risk} />}{device.risk === 'none' ? <span className="text-slate-500 dark:text-slate-400">None</span> : levelName(device.risk)}</span></td>
                    <td className="hidden whitespace-nowrap px-3 py-3 text-slate-500 dark:text-slate-400 md:table-cell" title={device.lastSeen ? new Date(device.lastSeen).toLocaleString() : undefined}>{timeAgo(device.lastSeen)}</td>
                    {canDelete && <td className="pr-3"><button type="button" onClick={(event) => { event.stopPropagation(); setDeleting(device); }} aria-label={`Delete ${device.name}`} title="Delete" className={`${ICON_BUTTON} hover:text-red-600 dark:hover:text-red-400`}><span className="material-symbols-outlined text-[18px]">delete</span></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={visiblePage} pageSize={PAGE_SIZE} total={shown.length} noun="devices" onPage={setPage} />
          </>
        )}
      </section>}

      {deleting && (
        <ConfirmDialog title={deleting === 'all' ? 'Delete all devices?' : `Delete ${deleting.name}?`} confirmLabel={deleting === 'all' ? 'Delete all' : 'Delete device'} busyLabel="Deleting…" busy={busy} onConfirm={remove} onClose={() => setDeleting(null)}>
          {deleting === 'all' ? `All ${devices.length} devices go, together with every finding and every scan record. This cannot be undone.` : `${deleting.ip} is removed from the inventory. A later scan can find it again.`}
        </ConfirmDialog>
      )}
    </div>
  );
};

export default DeviceDiscovery;
