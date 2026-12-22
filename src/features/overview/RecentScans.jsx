import React from 'react';
import Panel from '../../ui/Panel';
import { timeAgo } from '../../lib/timeAgo';

const TONE = { completed: 'bg-emerald-500', running: 'bg-primary', failed: 'bg-severity-critical' };
const length = (seconds) => !seconds ? '' : seconds < 60 ? `${Math.round(seconds)}s` : seconds < 3600 ? `${Math.round(seconds / 60)}m` : `${Math.floor(seconds / 3600)}h ${Math.round((seconds % 3600) / 60)}m`;
const when = (scan) => scan.started_at || scan.ended_at || scan.scheduled_at;

const RecentScans = ({ scans, loading, onAll, onRun }) => {
  const recent = [...scans].filter(when).sort((a, b) => new Date(when(b)) - new Date(when(a))).slice(0, 5);
  return (
    <Panel
      title="Recent scans"
      description={loading ? 'Loading' : recent.length ? `Last one ${timeAgo(when(recent[0])).toLowerCase()}` : 'None yet'}
      bodyClassName="px-6 pb-4"
      action={recent.length > 0 && <button type="button" onClick={onAll} className="text-sm font-medium text-primary hover:underline underline-offset-4" data-html2canvas-ignore="true">History</button>}
    >
      {!loading && recent.length === 0 && <button type="button" onClick={onRun} className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">Run the first scan</button>}
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {recent.map((scan) => {
          const status = String(scan.status || '').toLowerCase();
          return (
            <li key={scan._id} className="flex items-start gap-3 py-2.5 first:pt-0">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[status] || 'bg-slate-400'}`} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{scan.scan_type}</span>
                <span className="block truncate font-mono text-xs text-slate-500 dark:text-slate-400">{scan.target}</span>
              </span>
              <span className="shrink-0 text-right text-xs text-slate-500 dark:text-slate-400">
                <span className="block text-slate-700 dark:text-slate-200">{status === 'running' ? `${scan.progress || 0}%` : scan.status}</span>
                {[timeAgo(when(scan)), length(scan.duration_seconds)].filter(Boolean).join(', ')}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
};

export default RecentScans;
