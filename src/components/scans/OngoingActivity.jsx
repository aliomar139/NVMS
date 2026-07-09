import React from 'react';
import { useScan } from '../../context/ScanContext';

const OngoingActivity = ({ engine = 'nuclei' }) => {
  const { activeAssessmentScans } = useScan();
  const activeScans = activeAssessmentScans || [];

  // Keep every engine reference in sync with the selected scanner.
  const engineLabel = engine === 'web' ? 'ZAP + ffuf' : 'Nuclei';
  const engineTag = engine === 'web' ? 'OWASP ZAP + ffuf' : 'Nuclei';
  const streamTitle = engine === 'web' ? 'ZAP + ffuf Output Stream' : 'Nuclei Output Stream';

  if (activeScans.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-slate-500/10 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-slate-400 text-[18px]">monitoring</span>
          </span>
          <h3 className="text-slate-900 dark:text-slate-100 font-bold">{engineLabel} Engine Activity</h3>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">Launch an assessment or check recent logs to see live engine output here.</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-slate-900 dark:text-slate-100 font-bold flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
          </span>
          Assessment In Progress
        </h3>
        <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">{engineLabel}</span>
      </div>

      {activeScans.map((scan, idx) => (
        <div key={idx} className="flex flex-col gap-2 pb-4 border-b border-slate-100 dark:border-slate-800 last:border-0">
          <div className="flex justify-between text-sm gap-3">
            <span className="text-slate-700 dark:text-slate-300 font-medium truncate">
              {scan.scan_type} · {scan.target}
            </span>
            <span className="text-primary font-semibold tabular-nums shrink-0">{scan.progress}%</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-900 rounded-full h-2 overflow-hidden">
            <div
              className="bg-primary h-full rounded-full transition-all duration-500 ease-in-out"
              style={{ width: `${scan.progress}%` }}
            ></div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <span className="material-symbols-outlined text-sm">timer</span>
            Active since {scan.started_at ? new Date(scan.started_at).toLocaleTimeString() : '—'} · Engine: {engineTag}
          </p>
        </div>
      ))}

      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
        <h4 className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">{streamTitle}</h4>
        <div className="font-mono text-[11px] space-y-1 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg overflow-hidden h-40 overflow-y-auto flex flex-col justify-end">
          {activeScans.length > 0 && activeScans[0].live_logs && activeScans[0].live_logs.length > 0 ? (
            activeScans[0].live_logs.slice(-50).map((log, i) => {
               let color = 'text-primary';

               // Default formatting for CLI Engine [INF] / [WRN] lines from stderr
               const sysMatch = log.match(/^\[(INF|WRN|ERR|SYS)\]\s*(.*)/i);
               if (sysMatch) {
                 const tag = sysMatch[1].toUpperCase();
                 const msg = sysMatch[2];
                 if (tag === 'WRN') color = 'text-amber-500';
                 if (tag === 'ERR') color = 'text-rose-500';
                 if (tag === 'INF' || tag === 'SYS') color = 'text-blue-500';
                 return <p key={i}><span className={color}>[{tag}]</span> {msg}</p>;
               }

               // Formatting for CLI Vulnerability Findings from stdout
               const sevMatch = log.match(/\[(critical|high|medium|low|info)\]/i);
               if (sevMatch) {
                 const sev = sevMatch[1].toUpperCase();
                 if (sev === 'CRITICAL' || sev === 'HIGH') color = 'text-rose-500';
                 else if (sev === 'MEDIUM') color = 'text-amber-500';
                 else if (sev === 'LOW' || sev === 'INFO') color = 'text-emerald-500';

                 const tagString = sevMatch[0]; // e.g. "[info]" (exact case match)
                 const parts = log.split(tagString);

                 return (
                   <p key={i}>{parts[0]}<span className={color}>{tagString}</span>{parts.slice(1).join(tagString)}</p>
                 );
               }

               return <p key={i}>{log}</p>;
            })
          ) : (
            <p className="opacity-50 italic">Waiting for engine output...</p>
          )}
        </div>
      </div>

      <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">Scan Profile Details</h4>
        <ul className="space-y-2">
          <li className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="material-symbols-outlined text-sm text-primary">verified_user</span>
            Mode: Fully Automated Assessment
          </li>
          <li className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="material-symbols-outlined text-sm text-primary">bolt</span>
            Engine: {engineLabel}
          </li>
          <li className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="material-symbols-outlined text-sm text-primary">report</span>
            Log Output: STDOUT + JSON Export
          </li>
        </ul>
      </div>
    </div>
  );
};

export default OngoingActivity;
