import React from 'react';

const ScanTypeSelector = ({ scanType, onScanTypeChange }) => {
  const types = [
    { value: 'quick', label: 'Quick Templates' },
    { value: 'cve', label: 'CVE Specific' },
    { value: 'exposures', label: 'Exposures' },
    { value: 'misconfig', label: 'Misconfig' },
    { value: 'fingerprint', label: 'Tech Detect' },
    { value: 'full', label: 'Full Nuclei Scan' }
  ];

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-800">
      <h3 className="text-slate-900 dark:text-slate-100 text-lg font-bold mb-4 flex items-center gap-2">
        <span className="material-symbols-outlined text-primary">psychology</span>
        Nuclei Scan Mode
      </h3>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 bg-slate-100 dark:bg-slate-900 p-2 rounded-lg">
        {types.map((type) => (
          <label key={type.value} className="flex">
            <input
              type="radio"
              name="scan-type"
              value={type.value}
              checked={scanType === type.value}
              onChange={(e) => onScanTypeChange(e.target.value)}
              className="peer sr-only"
            />
            <div className="w-full cursor-pointer text-center py-2.5 rounded-lg text-xs font-bold text-slate-500 dark:text-slate-400 peer-checked:bg-white dark:peer-checked:bg-slate-800 peer-checked:text-primary peer-checked:shadow-sm transition-all border border-transparent peer-checked:border-slate-200 dark:peer-checked:border-slate-700">
              {type.label}
            </div>
          </label>
        ))}
      </div>
    </div>
  );
};

export default ScanTypeSelector;
