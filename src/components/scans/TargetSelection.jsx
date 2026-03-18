import React from 'react';

const TargetSelection = ({
  devices,
  defaultNetwork,
  intensity,
  onIntensityChange,
  selectedDevices,
  onDeviceSelection
}) => {
  const intensities = [
    { value: 'light', label: 'Light (Nuclei Default)' },
    { value: 'standard', label: 'Standard (Comprehensive)' },
    { value: 'aggressive', label: 'Aggressive (Broad Depth)' }
  ];

  const handleDeviceToggle = (deviceId) => {
    if (selectedDevices.includes(deviceId)) {
      onDeviceSelection(selectedDevices.filter(id => id !== deviceId));
    } else {
      onDeviceSelection([...selectedDevices, deviceId]);
    }
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      onDeviceSelection(devices.map(d => d.id));
    } else {
      onDeviceSelection([]);
    }
  };

  const isAllSelected = devices.length > 0 && selectedDevices.length === devices.length;
  const isPartiallySelected = selectedDevices.length > 0 && selectedDevices.length < devices.length;

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-6">
      <h3 className="text-slate-900 dark:text-slate-100 text-lg font-bold flex items-center gap-2">
        <span className="material-symbols-outlined text-primary">lan</span>
        Target Configuration
      </h3>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="flex flex-col gap-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Default Scan Range</label>
          <div className="h-12 flex items-center px-4 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-mono text-sm">
            {defaultNetwork}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Scan Intensity</label>
          <div className="relative">
            <select
              value={intensity}
              onChange={(e) => onIntensityChange(e.target.value)}
              className="form-select w-full rounded-lg bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-primary h-12 pr-10"
            >
              {intensities.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Target Focus (Optional Device Selection)
          </label>
          <span className="text-xs text-slate-500 font-medium">
            {selectedDevices.length} of {devices.length} selected
          </span>
        </div>
        <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
          <div className="bg-slate-50 dark:bg-slate-900/50 px-4 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center gap-4">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-primary focus:ring-primary dark:bg-slate-900 dark:border-slate-700"
              checked={isAllSelected}
              ref={(input) => {
                if (input) input.indeterminate = isPartiallySelected;
              }}
              onChange={handleSelectAll}
            />
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Select All Assets</span>
          </div>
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
