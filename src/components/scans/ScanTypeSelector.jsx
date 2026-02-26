import React from 'react';

const ScanTypeSelector = ({ scanType, onScanTypeChange }) => {
  const types = [
    { value: 'network', label: 'Scan Network' },
    { value: 'single', label: 'Scan Single Device' },
    { value: 'multiple', label: 'Scan Multiple Devices' }
  ];

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-800">
      <h3 className="text-slate-900 dark:text-slate-100 text-lg font-bold mb-4 flex items-center gap-2">
        <span className="material-symbols-outlined text-primary">target</span>
        Scan Type
      </h3>
      <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-lg">
        {types.map((type) => (
          <label key={type.value} className="flex-1">
            <input
              type="radio"
              name="scan-type"
              value={type.value}
              checked={scanType === type.value}
              onChange={(e) => onScanTypeChange(e.target.value)}
              className="peer sr-only"
            />
            <div className="cursor-pointer text-center py-2.5 rounded-lg text-sm font-medium text-slate-500 dark:text-slate-400 peer-checked:bg-white dark:peer-checked:bg-slate-800 peer-checked:text-primary peer-checked:shadow-sm transition-all">
              {type.label}
            </div>
          </label>
        ))}
      </div>
    </div>
  );
};

export default ScanTypeSelector;
