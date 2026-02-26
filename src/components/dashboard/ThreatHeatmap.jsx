import React from 'react';

const ThreatHeatmap = () => {
  const bars = [
    { height: 60, className: 'bg-primary/20' },
    { height: 40, className: 'bg-primary/40' },
    { height: 90, className: 'bg-primary' },
    { height: 30, className: 'bg-primary/60' },
    { height: 70, className: 'bg-primary/30' },
    { height: 50, className: 'bg-primary/80' },
  ];

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Threat Detection Heatmap</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Detected anomalies by time of day</p>
        </div>
        <span className="text-[10px] bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-1 rounded-full font-bold uppercase">
          Live Monitoring
        </span>
      </div>

      <div className="grid grid-cols-6 gap-3 items-end h-48 px-2">
        {bars.map((bar, index) => (
          <div
            key={index}
            className={`${bar.className} rounded-t w-full`}
            style={{ height: `${bar.height}%` }}
          />
        ))}
      </div>

      <div className="flex justify-between mt-4">
        <span className="text-[10px] text-slate-400 font-bold">00:00</span>
        <span className="text-[10px] text-slate-400 font-bold">04:00</span>
        <span className="text-[10px] text-slate-400 font-bold">08:00</span>
        <span className="text-[10px] text-slate-400 font-bold">12:00</span>
        <span className="text-[10px] text-slate-400 font-bold">16:00</span>
        <span className="text-[10px] text-slate-400 font-bold">20:00</span>
      </div>
    </div>
  );
};

export default ThreatHeatmap;
