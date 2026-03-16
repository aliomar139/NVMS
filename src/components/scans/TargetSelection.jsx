import React from 'react';

const TargetSelection = ({
  devices,
  selectedNetwork,
  onNetworkChange,
  sensitivity,
  onSensitivityChange,
  selectedDevices,
  onDeviceSelection
}) => {
  const networks = [
    { value: 'corporate', label: 'Corporate Main Office (192.168.1.0/24)' },
    { value: 'dmz', label: 'DMZ External (10.0.5.0/24)' },
    { value: 'aws', label: 'Cloud Infrastructure (AWS-East-1)' },
    { value: 'guest', label: 'Guest WiFi (172.16.0.0/16)' }
  ];

  const sensitivities = [
    { value: 'standard', label: 'Standard (Recommended)' },
    { value: 'aggressive', label: 'Aggressive (Thorough)' },
    { value: 'stealth', label: 'Stealth (Quiet)' }
  ];

  const handleDeviceToggle = (deviceId) => {
    if (selectedDevices.includes(deviceId)) {
      onDeviceSelection(selectedDevices.filter(id => id !== deviceId));
    } else {
      onDeviceSelection([...selectedDevices, deviceId]);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-6">
      <h3 className="text-slate-900 dark:text-slate-100 text-lg font-bold flex items-center gap-2">
        <span className="material-symbols-outlined text-primary">lan</span>
        Target Selection
      </h3>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="flex flex-col gap-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Select Network</label>
          <div className="relative">
            <select
              value={selectedNetwork}
              onChange={(e) => onNetworkChange(e.target.value)}
              className="form-select w-full rounded-lg bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-primary h-12 pr-10"
            >
              {networks.map((network) => (
                <option key={network.value} value={network.value}>{network.label}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Scan Sensitivity</label>
          <div className="relative">
            <select
              value={sensitivity}
              onChange={(e) => onSensitivityChange(e.target.value)}
              className="form-select w-full rounded-lg bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-primary h-12 pr-10"
            >
              {sensitivities.map((sens) => (
                <option key={sens.value} value={sens.value}>{sens.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          Device Selection (Only for Multi-Device scans)
        </label>
        <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {devices.map((device) => (
              <div
                key={device.id}
                className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <input
                  type="checkbox"
                  checked={selectedDevices.includes(device.id)}
                  onChange={() => handleDeviceToggle(device.id)}
                  className="rounded border-slate-300 text-primary focus:ring-primary dark:bg-slate-900 dark:border-slate-700"
                />
                <div className="flex-1">
                  <p className={`text-sm font-bold text-slate-900 dark:text-slate-100 ${device.fromDb ? 'underline decoration-primary underline-offset-2' : ''}`}>{device.name}</p>
                  <p className={`text-xs text-slate-500 ${device.fromDb ? 'underline decoration-primary' : ''}`}>{device.ip} • {device.os}</p>
                </div>
                <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                  device.status === 'Online'
                    ? 'bg-emerald-500/10 text-emerald-500'
                    : 'bg-slate-500/10 text-slate-500'
                }`}>
                  {device.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TargetSelection;
