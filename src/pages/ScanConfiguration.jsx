import React, { useState } from 'react';
import ScanTypeSelector from '../components/scans/ScanTypeSelector';
import TargetSelection from '../components/scans/TargetSelection';
import ScanSummary from '../components/scans/ScanSummary';
import OngoingActivity from '../components/scans/OngoingActivity';

const ScanConfiguration = () => {
  const [scanType, setScanType] = useState('network');
  const [selectedNetwork, setSelectedNetwork] = useState('corporate');
  const [sensitivity, setSensitivity] = useState('standard');
  const [selectedDevices, setSelectedDevices] = useState([]);

  const devices = [
    { id: 1, name: 'DC-SRV-01', ip: '192.168.1.10', os: 'Windows Server 2022', status: 'Online' },
    { id: 2, name: 'SQL-PROD-DB', ip: '192.168.1.25', os: 'Ubuntu 22.04 LTS', status: 'Online' },
    { id: 3, name: 'Cisco-Edge-RT01', ip: '192.168.1.1', os: 'Cisco IOS-XE', status: 'Offline' },
    { id: 4, name: 'Workstation-144', ip: '192.168.1.144', os: 'Windows 11', status: 'Online' }
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-slate-900 dark:text-slate-100 text-3xl font-black tracking-tight">
          Scan Configuration & Actions
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-base">
          Configure parameters and initiate real-time vulnerability assessments across your infrastructure.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <ScanTypeSelector scanType={scanType} onScanTypeChange={setScanType} />
          <TargetSelection
            devices={devices}
            selectedNetwork={selectedNetwork}
            onNetworkChange={setSelectedNetwork}
            sensitivity={sensitivity}
            onSensitivityChange={setSensitivity}
            selectedDevices={selectedDevices}
            onDeviceSelection={setSelectedDevices}
          />
        </div>

        <div className="flex flex-col gap-6">
          <ScanSummary
            scanType={scanType}
            networkCount={selectedNetwork ? 1 : 0}
            sensitivity={sensitivity}
          />
          <OngoingActivity />
        </div>
      </div>
    </div>
  );
};

export default ScanConfiguration;
