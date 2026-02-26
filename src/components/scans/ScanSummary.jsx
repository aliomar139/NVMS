import React from 'react';

const ScanSummary = ({ scanType, networkCount, sensitivity }) => {
  const typeLabel = scanType === 'network' ? 'network' : scanType === 'single' ? 'single device' : 'multiple devices';

  return (
    <div className="bg-primary p-6 rounded-xl text-white shadow-xl shadow-primary/20 flex flex-col gap-6">
      <div>
        <h3 className="text-xl font-bold mb-2">Ready to Scan</h3>
        <p className="text-primary-100 text-sm opacity-90">
          Scanning {typeLabel}. Target networks: {networkCount}. Sensitivity: {sensitivity}. Estimated time: 14 minutes.
        </p>
      </div>
      <button className="w-full bg-white text-primary hover:bg-slate-100 font-bold py-4 rounded-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02] active:scale-[0.98]">
        <span className="material-symbols-outlined">rocket_launch</span>
        Trigger Scan
      </button>
    </div>
  );
};

export default ScanSummary;
