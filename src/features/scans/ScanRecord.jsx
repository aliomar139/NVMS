import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DeviceFindings from '../devices/DeviceFindings';
import Dialog from '../../ui/Dialog';
import SeverityMark, { SEVERITIES } from '../../ui/SeverityMark';
import { SECONDARY } from '../../ui/controls';
import { clock, duration, shortDate } from '../../lib/dates';
import { levelName, severityOf, severityRank } from '../../lib/risk';
import { isActive, kindOf, secondsOf } from './scanKinds';

import { isBlockingPolicy, policyMatchesPort } from '../../../shared/policyRules.js';
import { API_ORIGIN } from '../../lib/api';

const API = `${API_ORIGIN}/api/data`;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const Heading = ({ children }) => <h3 className="text-base font-semibold text-slate-900 dark:text-white">{children}</h3>;
const Quiet = ({ children }) => <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{children}</p>;

const Devices = ({ devices }) => (
  <section>
    <Heading>{plural(devices.length, 'device', 'devices')} found</Heading>
    <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
      {devices.map((device) => (
        <li key={device._id}>
          <Link to={`/discovery/${device._id}`} className="grid gap-x-4 rounded-lg px-2 py-3 text-sm transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
            <span className="font-mono text-slate-900 dark:text-white">{device.ip_address}</span>
            <span className="min-w-0 truncate text-slate-600 dark:text-slate-300">{[device.hostname, device.operating_system].filter((item) => item && item !== 'Unknown').join(', ') || 'No name yet'}</span>
            <span className="text-slate-600 dark:text-slate-300">{plural(device.open_ports?.length || 0, 'open port', 'open ports')}</span>
          </Link>
        </li>
      ))}
    </ul>
  </section>
);

const Ports = ({ devices, policies }) => {
  const open = devices.filter((device) => device.open_ports?.length);
  if (!open.length) return <section><Heading>Ports</Heading><Quiet>No open ports were found.</Quiet></section>;
  return (
    <section>
      <Heading>{plural(open.reduce((sum, device) => sum + device.open_ports.length, 0), 'open port', 'open ports')}</Heading>
      {open.map((device) => (
        <div key={device._id || device.ip_address} className="mt-4">
          <p className="text-sm"><Link to={`/discovery/${device._id}`} className="font-mono font-medium text-primary hover:underline">{device.ip_address}</Link>{device.hostname && device.hostname !== 'Unknown' && <span className="ml-2 text-slate-600 dark:text-slate-300">{device.hostname}</span>}</p>
          <ul className="mt-1 divide-y divide-slate-100 border-l-2 border-slate-300 pl-3 dark:divide-slate-800 dark:border-slate-700">
            {device.open_ports.map((port, index) => {
              const rules = policies.filter((policy) => policyMatchesPort(policy, port));
              const broken = rules.find(isBlockingPolicy);
              const rule = broken || rules[0];
              return (
                <li key={`${port.port}-${index}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-0.5 py-2.5 text-sm sm:grid-cols-[4.5rem_minmax(0,1fr)_14rem]">
                  <span className="font-mono text-slate-900 dark:text-white">{port.port}/{port.protocol || 'tcp'}</span>
                  <span className="min-w-0 break-words text-slate-900 dark:text-white">{port.service || 'Unknown service'}{port.version && port.version !== 'Unknown' && <span className="text-slate-600 dark:text-slate-300">, {port.version}</span>}</span>
                  <span className="col-start-2 flex items-center gap-2 text-slate-600 dark:text-slate-300 sm:col-start-auto">
                    {broken && <SeverityMark severity={broken.violation_risk_level || 'high'} />}
                    {broken ? <>Should be closed ({broken.policy_id})</> : rule ? `${rule.status} by ${rule.policy_id}` : 'No rule covers it'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
};

const Findings = ({ findings, onStatus }) => {
  if (!findings.length) return <section><Heading>Findings</Heading><Quiet>This scan found nothing wrong.</Quiet></section>;
  const counts = [...SEVERITIES, 'info'].map((level) => [level, findings.filter((item) => severityOf(item) === level).length]).filter(([, count]) => count);
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <Heading>{plural(findings.length, 'finding', 'findings')}</Heading>
        <Link to="/findings" className="text-sm font-medium text-primary hover:underline">Open findings</Link>
      </div>
      <div aria-hidden="true" className="mt-3 flex h-2 gap-0.5">{counts.map(([level, count]) => <SeverityMark key={level} severity={level} className="!h-2 !w-auto" style={{ flexGrow: count }} />)}</div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">{counts.map(([level, count]) => <span key={level} className="flex items-center gap-1.5"><SeverityMark severity={level} />{count} {levelName(level).toLowerCase()}</span>)}</p>
      <div className="-mx-6 mt-3 border-y border-slate-100 dark:border-slate-800">
        <DeviceFindings showDevice findings={[...findings].sort((a, b) => severityRank(severityOf(b)) - severityRank(severityOf(a)))} onStatus={onStatus} />
      </div>
    </section>
  );
};

const ScanRecord = ({ scanId, onClose }) => {
  const [record, setRecord] = useState(null);
  const [problem, setProblem] = useState('');
  const [saveProblem, setSaveProblem] = useState('');

  const load = useCallback(async () => {
    setProblem('');
    setRecord(null);
    try {
      const response = await fetch(`${API}/scans/${scanId}/details`);
      if (response.status === 404 || response.status === 403) { setProblem('This scan was deleted, or you do not have access to it.'); return; }
      if (!response.ok) throw new Error('details');
      setRecord(await response.json());
    } catch {
      setProblem('The results could not be loaded.');
    }
  }, [scanId]);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (id, status) => {
    setSaveProblem('');
    try {
      const response = await fetch(`${API}/vulnerabilities/${id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      if (!response.ok) throw new Error('save');
      const updated = await response.json();
      setRecord((now) => ({ ...now, vulnerabilities: now.vulnerabilities.map((item) => (item._id === id ? { ...item, ...updated } : item)) }));
    } catch {
      setSaveProblem('That change was not saved. Try again.');
    }
  };

  const scan = record?.scan;
  const devices = scan?.devices || [];
  const findings = record?.vulnerabilities || [];
  const kind = scan && kindOf(scan);
  const seconds = scan ? secondsOf(scan) : null;
  const facts = scan ? [
    ['Target', <span className="break-all font-mono">{scan.target || 'Unknown'}</span>],
    ['Started', `${shortDate(scan.started_at)}, ${clock(scan.started_at)}`],
    ['Took', seconds === null ? (isActive(scan) ? 'Still running' : 'Unknown') : duration(seconds)],
    ['Started by', scan.triggered_by?.name || 'The schedule'],
    ['Profile', scan.scan_profile || 'Standard'],
    ['Outcome', scan.status],
  ] : [];

  return (
    <Dialog title={scan?.scan_type || 'Scan results'} onClose={onClose} width="max-w-4xl">
      {!record && !problem && <div role="status" aria-label="Loading results" className="mt-5 space-y-3"><div className="h-14 animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800" /><div className="h-48 animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800" /></div>}
      {problem && <p role="alert" className="mt-4 text-sm text-slate-700 dark:text-slate-200">{problem} {problem.startsWith('The results') && <button type="button" onClick={load} className="min-h-9 font-medium text-primary underline underline-offset-2">Try again</button>}</p>}
      {scan && (
        <div className="mt-5 space-y-8">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-slate-200 py-4 text-sm dark:border-slate-800 sm:grid-cols-3">
            {facts.map(([term, value]) => <div key={term} className="min-w-0"><dt className="text-xs text-slate-600 dark:text-slate-300">{term}</dt><dd className="mt-0.5 font-medium text-slate-900 dark:text-white">{value}</dd></div>)}
          </dl>
          {scan.error_message && <p className="text-sm text-red-700 dark:text-red-400">{scan.error_message}</p>}
          {saveProblem && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{saveProblem}</p>}
          {(kind === 'vulnerability' || findings.length > 0) && <Findings findings={findings} onStatus={setStatus} />}
          {kind === 'ports' && <Ports devices={devices} policies={record.policies || []} />}
          {devices.length > 0 ? (kind !== 'ports' || devices.length > 1) && <Devices devices={devices} /> : kind === 'discovery' && <section><Heading>Devices</Heading><Quiet>No device answered in this range.</Quiet></section>}
        </div>
      )}
      <div className="mt-6 flex justify-end"><button type="button" onClick={onClose} className={SECONDARY}>Close</button></div>
    </Dialog>
  );
};

export default ScanRecord;
