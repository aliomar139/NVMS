import React, { useCallback, useEffect, useRef, useState } from 'react';
import LaunchConsole from '../components/scans/LaunchConsole';
import MissingToolsNotice from '../components/scans/MissingToolsNotice';
import ScanResult from '../components/scans/ScanResult';
import { EnginePicker, ProfilePicker, Step, TargetPicker } from '../components/scans/ScanSteps';
import PageHeader from '../components/ui/PageHeader';
import { useScan } from '../context/ScanContext';
import { DEFAULT_PROFILE, ENGINES, profileOf, targetsOf } from '../utils/scanProfiles';

const API = 'http://localhost:5000/api/data';
const POLL_MS = 2000;
const idOf = (value) => (value ? String(value._id || value.id || value) : null);
const saved = (key, allowed, fallback) => {
  const value = localStorage.getItem(key);
  return allowed(value) ? value : fallback;
};

const readDevice = (device) => {
  if (!device || typeof device !== 'object' || !device.ip_address) return null;
  return {
    id: idOf(device),
    ip: device.ip_address,
    name: device.hostname && device.hostname !== 'Unknown' ? device.hostname : device.ip_address,
    os: device.operating_system || '',
    status: device.status || 'Unknown',
    ports: (device.open_ports || []).map((entry) => (typeof entry === 'object' ? { port: Number(entry.port), service: entry.service || '' } : { port: Number(entry), service: '' })).filter(({ port }) => port),
  };
};

const ScanConfiguration = () => {
  const { addScan, activeAssessmentScans = [] } = useScan();
  const [engine, setEngine] = useState(() => saved('vscan_engine', (value) => ENGINES.some(({ id }) => id === value), 'nuclei'));
  const [scanType, setScanType] = useState(() => saved('vscan_type', (value) => Boolean(profileOf(engine, value)), DEFAULT_PROFILE[engine]));
  const [labApp, setLabApp] = useState(() => saved('vscan_ffuf_target', (value) => ['dvwa', 'juice'].includes(value), 'dvwa'));
  const [intensity] = useState(() => localStorage.getItem('vscan_intensity') || 'standard');
  const [selected, setSelected] = useState([]);
  const [devices, setDevices] = useState([]);
  const [state, setState] = useState('loading');
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState('');
  const [launched, setLaunched] = useState(null);
  const [result, setResult] = useState(null);
  const [step, setStep] = useState(1);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    localStorage.setItem('vscan_type', scanType);
    localStorage.setItem('vscan_intensity', intensity);
    localStorage.setItem('vscan_engine', engine);
    localStorage.setItem('vscan_ffuf_target', labApp);
  }, [scanType, intensity, engine, labApp]);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [devicesRes, scansRes] = await Promise.all([fetch(`${API}/devices`), fetch(`${API}/scans`)]);
      if (!devicesRes.ok) throw new Error('devices');
      const known = new Map((await devicesRes.json()).map(readDevice).filter(Boolean).map((device) => [device.id, device]));
      // Scans can hold ports that the device record has since lost.
      const scans = scansRes.ok ? await scansRes.json() : [];
      scans.flatMap((scan) => scan.devices || []).map(readDevice).filter(Boolean).forEach((device) => {
        const current = known.get(device.id);
        if (!current) known.set(device.id, device);
        else if (!current.ports.length) current.ports = device.ports;
      });
      if (!alive.current) return;
      const list = [...known.values()].sort((a, b) => b.ports.length - a.ports.length || a.ip.localeCompare(b.ip, undefined, { numeric: true }));
      setDevices(list);
      setSelected((current) => current.filter((id) => known.has(id)));
      setState('ready');
    } catch {
      if (alive.current) setState('failed');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Follow the scan this page started, then show what it found.
  useEffect(() => {
    if (!launched) return undefined;
    let done = false;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`${API}/scans/${launched.id}/status`);
        if (!response.ok || done) return;
        const scan = await response.json();
        if (done || !['Completed', 'Failed', 'Cancelled'].includes(scan.status)) return;
        done = true;
        clearInterval(timer);
        addScan(launched.id);
        if (scan.status === 'Failed') setError(`The scan failed. ${scan.error_message || 'Its record in scan history has the details.'}`);
        if (scan.status === 'Completed') {
          const details = await fetch(`${API}/scans/${launched.id}/details`);
          if (!details.ok) throw new Error('details');
          const { vulnerabilities = [] } = await details.json();
          const fresh = vulnerabilities.filter((item) => launched.deviceIds.includes(idOf(item.device_id)) && idOf(item.first_seen_scan_id) === launched.id);
          if (alive.current) setResult({ findings: fresh, deviceIds: launched.deviceIds });
        }
        if (alive.current) setLaunched(null);
      } catch {
        if (done && alive.current) { setError('The scan finished, but its results could not be loaded. Open scan history to see them.'); setLaunched(null); }
      }
    }, POLL_MS);
    return () => { done = true; clearInterval(timer); };
  }, [launched]);

  const profile = profileOf(engine, scanType);
  const chosen = devices.filter(({ id }) => selected.includes(id));
  const perDevice = chosen.map((device) => targetsOf(device, engine, profile, labApp));
  const targets = [...new Set(perDevice.flat().map(({ address }) => address))];
  const running = activeAssessmentScans[0] || null;

  const chooseEngine = (next) => {
    setEngine(next);
    if (!profileOf(next, scanType)) setScanType(DEFAULT_PROFILE[next]);
  };

  const launch = async () => {
    setStarting(true);
    setError('');
    try {
      const user = JSON.parse(localStorage.getItem('user') || 'null');
      const response = await fetch(`${API}/scans/${engine === 'web' ? 'web-assessment' : 'nuclei'}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: 'Targeted Discovered Assets',
          scanType: profile.serverName,
          intensity,
          deviceCount: selected.length,
          triggeredBy: idOf(user),
          triggeredByEmail: user?.email || null,
          smartMode: true,
          selectedDeviceIds: selected,
          ffufTarget: labApp,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.scanId) throw new Error(data.error || 'The scan could not be started.');
      addScan(data.scanId);
      setLaunched({ id: String(data.scanId), deviceIds: selected });
    } catch (problem) {
      setError(problem.message === 'Failed to fetch' ? 'The server did not answer. Check that it is running and try again.' : problem.message);
    } finally {
      setStarting(false);
    }
  };

  const stop = async () => {
    setStopping(true);
    setError('');
    try {
      const response = await fetch(`${API}/scans/${running._id}/cancel`, { method: 'POST' });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'The scan could not be stopped.');
      addScan(running._id);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setStopping(false);
    }
  };

  const goTo = (number) => {
    setStep(number);
    requestAnimationFrame(() => document.getElementById(`step-${number}`)?.focus({ preventScroll: true }));
  };

  const engineLabel = ENGINES.find(({ id }) => id === engine).label;

  return (
    <div className="space-y-7 animate-fade-in">
      <PageHeader title="New scan" description="Three short choices. Nothing is sent until you press launch." />
      <MissingToolsNotice key={engine} requires={engine === 'web' ? ['zap-online', 'ffuf'] : ['nuclei']} />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <ol>
          <Step number={1} title="Scanner" answer={step === 1 ? null : engineLabel} done open={step === 1} onOpen={() => setStep(1)} next="Next: the check" onNext={() => goTo(2)}><EnginePicker engine={engine} onChange={chooseEngine} /></Step>
          <Step number={2} title="Check" answer={step === 2 ? null : profile.label} done open={step === 2} onOpen={() => setStep(2)} next="Next: the devices" onNext={() => goTo(3)}><ProfilePicker engine={engine} value={scanType} onChange={setScanType} labApp={labApp} onLabApp={setLabApp} /></Step>
          <Step number={3} title="Devices" last done={targets.length > 0} open={step === 3} onOpen={() => setStep(3)} answer={devices.length > 0 ? `${selected.length} of ${devices.length} chosen` : null}>
            <TargetPicker devices={devices} loading={state === 'loading'} failed={state === 'failed'} onRetry={load} selected={selected} onChange={setSelected} engine={engine} profile={profile} labApp={labApp} />
          </Step>
        </ol>
        <div className="lg:sticky lg:top-6">
          <LaunchConsole
            running={running}
            queued={activeAssessmentScans.length - 1}
            plan={[['Scanner', engineLabel], ['Check', profile.label], ['Reach', `${chosen.length} ${chosen.length === 1 ? 'device' : 'devices'}, ${targets.length} ${targets.length === 1 ? 'address' : 'addresses'}`], ['Pace', <span className="capitalize">{intensity}</span>]]}
            targets={targets}
            skipped={perDevice.filter((list) => !list.length).length}
            deviceCount={chosen.length}
            starting={starting}
            stopping={stopping}
            error={error}
            onLaunch={launch}
            onStop={stop}
          />
        </div>
      </div>
      {result && <ScanResult {...result} onClose={() => setResult(null)} />}
    </div>
  );
};

export default ScanConfiguration;
