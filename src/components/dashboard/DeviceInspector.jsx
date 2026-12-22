import React from 'react';
import SeverityMark from '../ui/SeverityMark';
import { deviceTypeFromOs } from '../../utils/deviceType';
import { isOnline, RANK } from './networkModel';
import { timeAgo } from '../../utils/timeAgo';

const ICON = { Server: 'dns', Network: 'router', Workstation: 'desktop_windows', Unknown: 'device_unknown' };

/** What is known about the device picked on the map. */
const DeviceInspector = ({ device, issues, onOpen, onFinding }) => {
  if (!device) return null;
  const type = deviceTypeFromOs(device.operating_system);
  const ports = [...(device.open_ports || [])].sort((a, b) => Number(a.port) - Number(b.port));
  const sorted = [...issues].sort((a, b) => RANK[b.severity] - RANK[a.severity]);

  return (
    <div className="flex h-full flex-col p-6" aria-live="polite">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300" aria-hidden="true"><span className="material-symbols-outlined text-[22px]">{ICON[type]}</span></span>
        <div className="min-w-0">
          <h2 className="truncate text-base font-medium text-slate-900 dark:text-white">{device.hostname || 'Unknown host'}</h2>
          <p className="font-mono text-sm text-slate-500 dark:text-slate-400">{device.ip_address}</p>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-slate-500 dark:text-slate-400">State</dt>
        <dd className="flex items-center gap-2 text-slate-900 dark:text-white">
          <span className={`h-2 w-2 rounded-full ${isOnline(device) ? 'bg-emerald-500' : 'border-2 border-slate-400'}`} aria-hidden="true" />{isOnline(device) ? 'Online' : 'Offline'}
        </dd>
        <dt className="text-slate-500 dark:text-slate-400">System</dt>
        <dd className="truncate text-slate-900 dark:text-white">{device.operating_system || 'Unknown'}</dd>
        <dt className="text-slate-500 dark:text-slate-400">Last seen</dt>
        <dd className="text-slate-900 dark:text-white">{timeAgo(device.last_seen)}</dd>
      </dl>

      <h3 className="mt-6 text-sm font-medium text-slate-900 dark:text-white">{sorted.length ? `${sorted.length} open ${sorted.length === 1 ? 'finding' : 'findings'}` : 'No open findings'}</h3>
      {sorted.length > 0 && (
        <ul className="-mx-3 mt-1">
          {sorted.slice(0, 3).map((issue) => (
            <li key={issue.id}>
              <button type="button" onClick={() => onFinding(issue)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                <SeverityMark severity={issue.severity} className="mt-1.5" /><span className="line-clamp-2">{issue.title}</span>
              </button>
            </li>
          ))}
          {sorted.length > 3 && <li className="px-3 py-1 text-sm text-slate-500 dark:text-slate-400">and {sorted.length - 3} more</li>}
        </ul>
      )}

      <h3 className="mt-5 text-sm font-medium text-slate-900 dark:text-white">Open ports</h3>
      {ports.length ? (
        <p className="mt-2 flex flex-wrap gap-1.5">
          {ports.slice(0, 8).map((port) => (
            <span key={`${port.port}-${port.protocol}`} title={port.service || undefined} className="rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 font-mono text-xs text-slate-700 dark:text-slate-200">{port.port}</span>
          ))}
          {ports.length > 8 && <span className="py-0.5 text-xs text-slate-500 dark:text-slate-400">+{ports.length - 8}</span>}
        </p>
      ) : <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">None recorded</p>}

      <div className="mt-auto pt-6" data-html2canvas-ignore="true">
        <button type="button" onClick={() => onOpen(device)} className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">Open device</button>
      </div>
    </div>
  );
};

export default DeviceInspector;
