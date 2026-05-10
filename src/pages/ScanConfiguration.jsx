import React, { useState, useEffect } from 'react';
import ScanTypeSelector from '../components/scans/ScanTypeSelector';
import TargetSelection from '../components/scans/TargetSelection';
import ScanSummary from '../components/scans/ScanSummary';
import OngoingActivity from '../components/scans/OngoingActivity';

const ScanConfiguration = () => {
  const [scanType, setScanType] = useState(localStorage.getItem('vscan_type') || 'quick');
  const [intensity, setIntensity] = useState(localStorage.getItem('vscan_intensity') || 'standard');
  const [engine, setEngine] = useState(localStorage.getItem('vscan_engine') || 'nuclei');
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
  }, [scanType, intensity, engine]);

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

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-slate-900 dark:text-slate-100 text-3xl font-black tracking-tight">
          Vulnerability Scan Configuration
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-base">
          Configure vulnerability assessment engines across your testing environment.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-800/50 p-1 rounded-xl border border-slate-200 dark:border-slate-800 flex w-full max-w-xl">
        <button
          onClick={() => setEngine('nuclei')}
          className={`flex-1 px-4 py-3 rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2 ${
            engine === 'nuclei' ? 'bg-primary text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">travel_explore</span>
          Nuclei
        </button>
        <button
          onClick={() => setEngine('web')}
          className={`flex-1 px-4 py-3 rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2 ${
            engine === 'web' ? 'bg-primary text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">account_tree</span>
          ZAP + ffuf
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <ScanTypeSelector 
            scanType={scanType} 
            onScanTypeChange={setScanType} 
            devices={devices}
            selectedDevices={selectedDevices}
            engine={engine}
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
          />
          <OngoingActivity />
        </div>
      </div>
    </div>
  );
};

export default ScanConfiguration;
