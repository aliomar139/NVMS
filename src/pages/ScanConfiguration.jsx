import React, { useState, useEffect } from 'react';
import ScanTypeSelector from '../components/scans/ScanTypeSelector';
import TargetSelection from '../components/scans/TargetSelection';
import ScanSummary from '../components/scans/ScanSummary';
import OngoingActivity from '../components/scans/OngoingActivity';

const ScanConfiguration = () => {
  const [scanType, setScanType] = useState(localStorage.getItem('vscan_type') || 'quick');
  const [intensity, setIntensity] = useState(localStorage.getItem('vscan_intensity') || 'standard');
  const [engine, setEngine] = useState(localStorage.getItem('vscan_engine') || 'nuclei');
  // Which lab app the ffuf-only Content Discovery scan targets ('dvwa' | 'juice').
  const [ffufTarget, setFfufTarget] = useState(localStorage.getItem('vscan_ffuf_target') || 'dvwa');
  const [isSmartScan, setIsSmartScan] = useState(true);
  const [selectedDevices, setSelectedDevices] = useState([]);
  const [devices, setDevices] = useState([]);
  const [defaultNetwork, setDefaultNetwork] = useState(() => {
    try {
      const savedPreferences = JSON.parse(localStorage.getItem('scanPreferences') || '{}');
      return savedPreferences.targetRange || '192.168.0.0/24';
    } catch {
      return '192.168.0.0/24';
    }
  });

  useEffect(() => {
    localStorage.setItem('vscan_type', scanType);
    localStorage.setItem('vscan_intensity', intensity);
    localStorage.setItem('vscan_engine', engine);
    localStorage.setItem('vscan_ffuf_target', ffufTarget);
  }, [scanType, intensity, engine, ffufTarget]);

  useEffect(() => {
    const nucleiTypes = ['quick', 'web', 'network', 'exposures', 'cve', 'dvwa', 'juice', 'full'];
    const webTypes = ['webquick', 'content', 'passive', 'active', 'weblab', 'webfull'];
    if (engine === 'nuclei' && !nucleiTypes.includes(scanType)) setScanType('quick');
    if (engine === 'web' && !webTypes.includes(scanType)) setScanType('webfull');
  }, [engine, scanType]);

  useEffect(() => {
    fetch('http://localhost:5000/api/data/devices')
      .then(res => res.json())
      .then(data => {
        const mappedDevices = data.map(d => {
          const openPorts = d.open_ports || [];
          return {
            id: d._id,
            name: d.hostname || 'Unknown',
            ip: d.ip_address,
            os: d.operating_system || 'Unknown',
            status: d.status,
            openPorts: openPorts.map(p => p.port),
            openPortsCount: openPorts.length,
            fromDb: true
          };
        });
        
        // Sort by decreasing order of ports
        mappedDevices.sort((a, b) => b.openPortsCount - a.openPortsCount);
        setDevices(mappedDevices);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    fetch('http://localhost:5000/api/data/system/config')
      .then(res => (res.ok ? res.json() : null))
      .then(config => {
        const targetRange = config?.scanPreferences?.targetRange;
        if (targetRange) {
          setDefaultNetwork(targetRange);
          localStorage.setItem('scanPreferences', JSON.stringify(config.scanPreferences));
        }
      })
      .catch(console.error);
  }, []);

  const engineLabel = engine === 'web' ? 'ZAP + ffuf' : 'Nuclei';

  return (
    <div className="space-y-8 animate-fade-in">
      {/* ── page header ── */}
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
              Vulnerability Scan
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
              <span className="material-symbols-outlined text-[13px]">{engine === 'web' ? 'account_tree' : 'travel_explore'}</span>
              {engineLabel}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Configure the assessment engine and scope for your testing environment.
          </p>
        </div>
      </div>

      {/* ── engine selector ── */}
      <section className="space-y-3">
        <SectionLabel>Scan Engine</SectionLabel>
        <div className="bg-white dark:bg-slate-800/50 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex w-full max-w-xl">
          <button
            onClick={() => setEngine('nuclei')}
            className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
              engine === 'nuclei' ? 'bg-primary text-white shadow-sm shadow-primary/25' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/50'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">travel_explore</span>
            Nuclei
          </button>
          <button
            onClick={() => setEngine('web')}
            className={`flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
              engine === 'web' ? 'bg-primary text-white shadow-sm shadow-primary/25' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/50'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">account_tree</span>
            ZAP + ffuf
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 flex flex-col gap-6 min-w-0">
          <ScanTypeSelector
            scanType={scanType}
            onScanTypeChange={setScanType}
            devices={devices}
            selectedDevices={selectedDevices}
            engine={engine}
            ffufTarget={ffufTarget}
            onFfufTargetChange={setFfufTarget}
          />
          <TargetSelection
            devices={devices}
            defaultNetwork={defaultNetwork}
            intensity={intensity}
            onIntensityChange={setIntensity}
            selectedDevices={selectedDevices}
            onDeviceSelection={setSelectedDevices}
            isSmartScan={isSmartScan}
            onSmartScanChange={setIsSmartScan}
            engine={engine}
          />
        </div>

        <div className="flex flex-col gap-6">
          <ScanSummary
            scanType={scanType}
            intensity={intensity}
            selectedNetwork={defaultNetwork}
            selectedDevices={selectedDevices}
            devices={devices}
            isSmartScan={isSmartScan}
            engine={engine}
            ffufTarget={ffufTarget}
          />
          <OngoingActivity engine={engine} />
        </div>
      </div>
    </div>
  );
};

// Lightweight section divider, matching the dashboard/discovery scannable-zone pattern.
const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

export default ScanConfiguration;
