import React, { useState, useEffect } from 'react';
import ScanTypeSelector from '../components/scans/ScanTypeSelector';
import TargetSelection from '../components/scans/TargetSelection';
import ScanSummary from '../components/scans/ScanSummary';
import OngoingActivity from '../components/scans/OngoingActivity';

const ScanConfiguration = () => {
  const [scanType, setScanType] = useState('quick');
  const [intensity, setIntensity] = useState('standard');
  const [selectedDevices, setSelectedDevices] = useState([]);
  const [devices, setDevices] = useState([]);

  const defaultNetwork = '192.168.0.0/24';

  useEffect(() => {
    fetch('http://localhost:5000/api/data/devices')
      .then(res => res.json())
      .then(data => {
        setDevices(data.map(d => ({
          id: d._id,
          name: d.hostname || 'Unknown',
          ip: d.ip_address,
          os: d.operating_system || 'Unknown',
          status: d.status,
          fromDb: true
        })));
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
          Configure Nuclei engine parameters and initiate automated vulnerability assessments across your testing environment.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <ScanTypeSelector scanType={scanType} onScanTypeChange={setScanType} />
          <TargetSelection
            devices={devices}
            defaultNetwork={defaultNetwork}
            intensity={intensity}
            onIntensityChange={setIntensity}
            selectedDevices={selectedDevices}
            onDeviceSelection={setSelectedDevices}
          />
        </div>

        <div className="flex flex-col gap-6">
          <ScanSummary
            scanType={scanType}
            intensity={intensity}
            selectedNetwork={defaultNetwork}
            selectedDevicesCount={selectedDevices.length}
            totalDevicesCount={devices.length}
          />
          <OngoingActivity />
        </div>
      </div>
    </div>
  );
};

export default ScanConfiguration;
