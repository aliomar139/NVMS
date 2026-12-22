import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import DeviceFindings from '../components/device/DeviceFindings';
import Faceplate from '../components/device/Faceplate';
import BackLink from '../components/ui/BackLink';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import ExportMenu from '../components/ui/ExportMenu';
import SeverityMark from '../components/ui/SeverityMark';
import { Skeleton } from '../components/ui/Skeleton';
import { DANGER, PRIMARY, SECONDARY, SURFACE } from '../components/ui/controls';
import { useToast } from '../context/ToastContext';
import usePortScan from '../hooks/usePortScan';
import { deviceReport } from '../utils/deviceExports';
import { deviceTypeFromOs } from '../utils/deviceType';
import { downloadExcel, downloadText } from '../utils/download';
import { shortDate } from '../utils/dates';
import { isOpenFinding, levelName, severityOf, severityRank, worstOpen } from '../utils/risk';
import { timeAgo } from '../utils/timeAgo';
const { isBlockingPolicy, policyMatchesPort } = require('../shared/policyRules');

const API = 'http://localhost:5000/api/data';
const UNKNOWN = 'Not detected';
const bySeverity = (a, b) => isOpenFinding(b) - isOpenFinding(a) || severityRank(severityOf(b)) - severityRank(severityOf(a)) || (b.cvss_score || 0) - (a.cvss_score || 0);

const DeviceDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const [state, setState] = useState('loading');
  const [raw, setRaw] = useState(null);
  const [findings, setFindings] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [port, setPort] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [devices, vulnerabilities, rules] = await Promise.all(['devices', 'vulnerabilities', 'policies'].map((name) => fetch(`${API}/${name}`).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`${name} failed`))))));
      const found = devices.find((device) => device._id === id);
      if (!found) { setState('missing'); return; }
      setRaw(found);
      setFindings(vulnerabilities.filter((finding) => finding.device_id?._id === id));
      setPolicies(rules || []);
      setState('ready');
    } catch (error) {
      console.error('Failed to load device:', error);
      setState((now) => (now === 'ready' ? now : 'error'));
    }
  }, [id]);
  useEffect(() => { setState('loading'); setPort(null); load(); }, [load]);

  useEffect(() => {
    if (state !== 'ready' || location.hash !== '#vulnerabilities') return undefined;
    const timer = setTimeout(() => document.getElementById('vulnerabilities')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
    return () => clearTimeout(timer);
  }, [state, location.hash]);

  const scan = usePortScan(raw ? { id: raw._id, ip: raw.ip_address } : null, load);
  const scanning = scan.status === 'Scanning';

  const device = useMemo(() => {
    if (!raw) return null;
    const os = raw.operating_system && !/^unknown( os)?$/i.test(raw.operating_system) ? raw.operating_system : UNKNOWN;
    return {
      id: raw._id,
      name: raw.hostname && raw.hostname !== 'Unknown' ? raw.hostname : raw.ip_address,
      ip: raw.ip_address || UNKNOWN,
      mac: raw.mac_address || UNKNOWN,
      os,
      type: deviceTypeFromOs(raw.operating_system),
      online: (raw.status || '').toLowerCase() === 'online',
      lastSeen: raw.last_seen,
      openPorts: raw.open_ports || [],
      risk: worstOpen(findings),
      vulnerabilities: findings,
    };
  }, [raw, findings]);

  // What is known about each open port: the rule it breaks and the findings on it.
  const jacks = useMemo(() => (device ? device.openPorts.map((item) => {
    const number = Number(item.port);
    const broken = policies.find((policy) => isBlockingPolicy(policy) && policyMatchesPort(policy, item));
    const allowed = policies.find((policy) => !isBlockingPolicy(policy) && policyMatchesPort(policy, item));
    const own = findings.filter((finding) => Number(finding.port) === number);
    const levels = [worstOpen(own), broken ? String(broken.violation_risk_level || 'High').toLowerCase() : 'none'];
    const level = levels.sort((a, b) => severityRank(b) - severityRank(a))[0];
    return { ...item, broken, allowed, level, findings: own.filter(isOpenFinding).length, verdict: broken ? 'breaks a policy' : level === 'none' ? 'nothing wrong known' : `${levelName(level)} finding` };
  }) : []), [device, policies, findings]);

  const setStatus = async (findingId, status) => {
    try {
      const res = await fetch(`${API}/vulnerabilities/${findingId}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      if (!res.ok) throw new Error('The finding could not be updated.');
      const updated = await res.json();
      setFindings((now) => now.map((finding) => (finding._id === findingId ? { ...finding, ...updated } : finding)));
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    }
  };

  const clearPorts = async () => {
    setBusy(true);
    try {
      const res = await fetch(`${API}/devices/${device.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ open_ports: [] }) });
      if (!res.ok) throw new Error('The ports could not be cleared.');
      setRaw((now) => ({ ...now, open_ports: [] }));
      setPort(null);
      setClearing(false);
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    } finally { setBusy(false); }
  };

  if (state === 'loading') return <div className="space-y-6"><Skeleton className="h-5 w-40" /><Skeleton className="h-10 w-72" /><Skeleton className="h-60" /><Skeleton className="h-80" /></div>;
  if (state !== 'ready') {
    return (
      <div className={SURFACE}>
        {state === 'missing'
          ? <EmptyState icon="device_unknown" title="Device not found" description="It may have been deleted, or it belongs to someone else." secondaryLabel="Back to device discovery" onSecondary={() => navigate('/discovery')} />
          : <EmptyState icon="sync_problem" title="The device could not be loaded" description="Check that the backend is running, then try again." secondaryLabel="Try again" onSecondary={() => { setState('loading'); load(); }} />}
      </div>
    );
  }

  const open = findings.filter(isOpenFinding).length;
  const picked = jacks.find((jack) => Number(jack.port) === port);
  const shown = [...findings].filter((finding) => port === null || Number(finding.port) === port).sort(bySeverity);
  const portRows = jacks.length ? jacks : [{ port: 'None' }];
  const stamp = new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
  const fileIp = device.ip.replace(/\./g, '_');

  return (
    <div className="space-y-6 animate-fade-in">
      <BackLink fallbackTo="/discovery" fallbackLabel="Device discovery" />

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-[28px]">{device.name}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            {device.risk !== 'none' && <SeverityMark severity={device.risk} />}
            {open ? `${open} open ${open === 1 ? 'finding' : 'findings'}, the worst is ${levelName(device.risk).toLowerCase()}` : 'No open findings'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportMenu items={[
            {
              label: 'Excel (.xlsx)', icon: 'table_chart', onClick: () => downloadExcel([{
                name: 'Device Details',
                rows: portRows.map((jack) => ({ 'Host Name': device.name, 'IP Address': device.ip, 'Device OS': device.os, 'Port Number': jack.port, Protocol: jack.protocol || '-', Service: jack.service || '-', Version: jack.version || '-', 'Port Risk': jack.level ? levelName(jack.level) : '-' })),
              }], `cyberguard_${fileIp}_details.xlsx`),
            },
            { label: 'Log (.txt)', icon: 'description', onClick: () => downloadText(deviceReport([device]), `cyberguard_${fileIp}_log_${stamp}.txt`) },
          ]} />
          {scanning
            ? <button type="button" className={DANGER} disabled={scan.busy || !scan.scanId} onClick={scan.cancel}>{scan.busy ? 'Please wait…' : 'Cancel scan'}</button>
            : <button type="button" className={PRIMARY} disabled={scan.busy} onClick={scan.start}>Scan ports</button>}
        </div>
      </header>

      {scan.error && <p role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-400"><span className="material-symbols-outlined text-[18px]">error</span>{scan.error}</p>}

      <section aria-label="Ports">
        <Faceplate device={device} jacks={jacks} scanned={jacks.length > 0} scanning={scanning} progress={scan.progress} selected={port} onSelect={setPort} />
        <div className="mx-4 flex min-h-[4.5rem] flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-b-xl border border-t-0 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 text-sm sm:mx-8" aria-live="polite">
          {picked ? (
            <>
              <p className="min-w-0 text-slate-600 dark:text-slate-300">
                <span className="font-mono text-base font-medium text-slate-900 dark:text-white">{picked.port}/{picked.protocol || 'tcp'}</span> {picked.service && picked.service !== 'unknown' ? picked.service : 'unknown service'}{picked.version ? `, ${picked.version}` : ', version not read'}, {picked.state || 'open'}
              </p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                {picked.level !== 'none' && <SeverityMark severity={picked.level} />}
                {picked.broken ? `Should be closed (${picked.broken.policy_id})` : picked.allowed ? `Allowed by ${picked.allowed.policy_id}` : 'No policy covers it'}, {picked.findings ? `${picked.findings} open ${picked.findings === 1 ? 'finding' : 'findings'}` : 'no findings'}
              </p>
            </>
          ) : (
            <>
              <p className="text-slate-500 dark:text-slate-400">
                {scanning ? 'All 65,535 ports are checked, with their services. This can take 5 to 30 minutes and continues if you leave.' : jacks.length ? 'Pick a lit port to see its service, its policy and its findings.' : 'Scan this device to see which of its ports answer.'}
              </p>
              {jacks.length > 0 && !scanning && <button type="button" className="min-h-9 text-sm font-medium text-slate-600 dark:text-slate-300 underline underline-offset-4 hover:text-slate-900 dark:hover:text-white" onClick={() => setClearing(true)}>Clear ports</button>}
            </>
          )}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section id="vulnerabilities" className={`${SURFACE} scroll-mt-6 overflow-hidden`}>
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4 sm:px-6">
            <h2 className="text-base font-medium text-slate-900 dark:text-white">{port === null ? 'What is wrong with it' : <>What is wrong on port <span className="font-mono">{port}</span></>}</h2>
            {port !== null && <button type="button" className={SECONDARY} onClick={() => setPort(null)}>Show all {findings.length}</button>}
          </header>
          {shown.length
            ? <DeviceFindings key={port} findings={shown} onStatus={setStatus} />
            : <EmptyState icon="check" title={findings.length ? 'Nothing found on this port' : 'No vulnerabilities detected'} description={findings.length ? 'Other ports on this device do have findings.' : 'No scan has reported a problem here. That is only as good as the last scan.'} />}
        </section>

        <aside className={`${SURFACE} p-5 sm:p-6`} aria-label="Identity">
          <h2 className="text-base font-medium text-slate-900 dark:text-white">Label on the back</h2>
          <dl className="mt-4 space-y-3.5 text-sm">
            {[['Host name', device.name], ['System', device.os], ['Kind', device.type], ['IP address', device.ip, true], ['MAC address', device.mac, true], ['Network', device.ip === UNKNOWN ? UNKNOWN : `${device.ip.split('.').slice(0, 3).join('.')}.0/24`, true], ['First seen', raw.created_at ? shortDate(raw.created_at) : UNKNOWN], ['Last seen', device.lastSeen ? timeAgo(device.lastSeen) : UNKNOWN]].map(([label, value, mono]) => (
              <div key={label}>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className={`mt-0.5 break-words text-slate-900 dark:text-white ${mono ? 'font-mono text-[13px]' : ''}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>

      {clearing && (
        <ConfirmDialog title="Clear the known ports?" confirmLabel="Clear ports" busyLabel="Clearing…" busy={busy} onConfirm={clearPorts} onClose={() => setClearing(false)}>
          The {jacks.length} open {jacks.length === 1 ? 'port' : 'ports'} on record for {device.name} will be forgotten until the next scan. Findings stay.
        </ConfirmDialog>
      )}
    </div>
  );
};

export default DeviceDetails;
