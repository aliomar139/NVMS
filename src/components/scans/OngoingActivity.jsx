import React, { useState, useEffect } from 'react';

const OngoingActivity = () => {
  const [scans, setScans] = useState([]);

  useEffect(() => {
    fetch('http://localhost:5000/api/data/scans')
      .then(res => res.json())
      .then(data => {
        setScans(data.filter(s => s.status === 'Running').map(s => ({
          ...s,
          fromDb: true
        })));
      })
      .catch(console.error);
  }, []);

  if (scans.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-slate-900 dark:text-slate-100 font-bold">Ongoing Activity</h3>
        </div>
        <p className="text-sm text-slate-500">No active scans currently running.</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-slate-900 dark:text-slate-100 font-bold">Ongoing Activity</h3>
        <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse"></span>
      </div>

      {scans.map((scan, idx) => (
        <div key={idx} className="flex flex-col gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0">
          <div className="flex justify-between text-sm">
            <span className={`text-slate-700 dark:text-slate-300 font-medium ${scan.fromDb ? 'underline decoration-primary' : ''}`}>
              {scan.scan_type} | Target: {scan.target}
            </span>
            <span className="text-primary font-bold">In Progress</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-900 rounded-full h-2 overflow-hidden">
            <div className="bg-primary h-full rounded-full w-1/2 animate-pulse"></div>
          </div>
          <p className={`text-[11px] text-slate-500 flex items-center gap-1 ${scan.fromDb ? 'underline decoration-primary' : ''}`}>
            <span className="material-symbols-outlined text-sm">schedule</span>
            Started: {new Date(scan.started_at).toLocaleString()} • Profile: {scan.scan_profile}
          </p>
        </div>
      ))}

      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Live Log</h4>
        <div className="font-mono text-[11px] space-y-1 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg overflow-hidden">
          <p><span className="text-emerald-500">[OK]</span> Port 443 scanning on 192.168.1.10</p>
          <p><span className="text-emerald-500">[OK]</span> SSH version identified on 192.168.1.25</p>
          <p><span className="text-amber-500">[WARN]</span> Potential CVE-2023-45866 on RT01</p>
          <p><span className="text-primary">[INFO]</span> Analyzing vulnerability data...</p>
        </div>
      </div>

      <div className="bg-slate-100 dark:bg-slate-800/30 p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">Settings Preview</h4>
        <ul className="space-y-2">
          <li className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="material-symbols-outlined text-sm text-primary">check_circle</span>
            Port range: Top 1000 common
          </li>
          <li className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="material-symbols-outlined text-sm text-primary">check_circle</span>
            Credentials: 'Domain Admin' vault
          </li>
          <li className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="material-symbols-outlined text-sm text-primary">check_circle</span>
            Post-scan: Email alert enabled
          </li>
        </ul>
      </div>
    </div>
  );
};

export default OngoingActivity;
