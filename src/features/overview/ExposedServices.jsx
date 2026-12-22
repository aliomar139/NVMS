import React from 'react';
import Panel from '../../ui/Panel';

import { isBlockingPolicy, policyMatchesPort } from '../../../shared/policyRules.js';

/** Which ports are open, and on how many devices. */
const ExposedServices = ({ devices, policies, loading, onScan }) => {
  const services = new Map();
  devices.forEach((device) => (device.open_ports || []).forEach((port) => {
    const key = `${port.port}/${(port.protocol || 'tcp').toLowerCase()}`;
    const entry = services.get(key) || { key, port: port.port, name: port.service, ids: new Set(), forbidden: false };
    entry.ids.add(device._id);
    entry.name = entry.name || port.service;
    entry.forbidden = entry.forbidden || policies.some((policy) => isBlockingPolicy(policy) && policyMatchesPort(policy, port));
    services.set(key, entry);
  }));
  const rows = [...services.values()].sort((a, b) => Number(b.forbidden) - Number(a.forbidden) || b.ids.size - a.ids.size || a.port - b.port);
  const max = Math.max(...rows.map((row) => row.ids.size), 1);

  return (
    <Panel title="Exposed services" description={loading ? 'Loading' : rows.length ? `${rows.length} open ${rows.length === 1 ? 'port' : 'ports'}, by number of devices` : 'Open ports across your devices'}>
      {!loading && rows.length === 0 ? (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-400">No open ports recorded yet. Open a device and scan its ports to fill this in.</p>
          <button type="button" onClick={onScan} className="mt-4 h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" data-html2canvas-ignore="true">Choose a device</button>
        </>
      ) : (
        <ul className="space-y-3">
          {rows.slice(0, 6).map((row) => (
            <li key={row.key} className="grid grid-cols-[48px_1fr_24px] items-center gap-3 text-sm">
              <span className="font-mono text-slate-900 dark:text-white">{row.port}</span>
              <span className="min-w-0">
                <span className="flex justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="truncate">{row.name || 'Unknown service'}</span>
                  {row.forbidden && <span className="shrink-0 text-red-700 dark:text-red-400">Against policy</span>}
                </span>
                <span className="mt-1.5 block h-1.5 rounded-sm bg-slate-100 dark:bg-slate-800"><span className={`block h-full rounded-sm ${row.forbidden ? 'bg-severity-critical' : 'bg-slate-400 dark:bg-slate-500'}`} style={{ width: `${(row.ids.size / max) * 100}%` }} /></span>
              </span>
              <span className="text-right font-mono text-slate-900 dark:text-white">{row.ids.size}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

export default ExposedServices;
