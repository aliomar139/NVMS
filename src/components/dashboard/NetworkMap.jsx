import React, { useMemo, useState } from 'react';
import SeverityMark, { SEVERITIES } from '../ui/SeverityMark';

// Solid = online, outline = offline. The number is the host part of the IP.
const SOLID = {
  critical: 'bg-severity-critical border-severity-critical text-white',
  high: 'bg-severity-high border-severity-high text-slate-950',
  medium: 'bg-severity-medium border-severity-medium text-slate-950',
  low: 'bg-severity-low border-severity-low text-slate-950',
  none: 'bg-slate-100 dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200',
};
const OUTLINE = {
  critical: 'border-severity-critical text-slate-700 dark:text-slate-200',
  high: 'border-severity-high text-slate-700 dark:text-slate-200',
  medium: 'border-severity-medium text-slate-700 dark:text-slate-200',
  low: 'border-severity-low text-slate-700 dark:text-slate-200',
  none: 'border-dashed border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400',
};

const LABEL = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', none: 'No open findings' };

const splitIp = (ip) => {
  const parts = String(ip || '').split('.');
  if (parts.length !== 4) return { subnet: 'Other addresses', host: '?', order: 0 };
  return { subnet: `${parts.slice(0, 3).join('.')}.0/24`, host: parts[3], order: Number(parts[3]) || 0 };
};

const isOnline = (device) => (device.status || '').toLowerCase() === 'online';

/**
 * Every known device, grouped by /24 and coloured by its worst open finding.
 * `risk` maps device id -> { severity, count }.
 */
const NetworkMap = ({ devices, risk, onSelect }) => {
  const [focused, setFocused] = useState(null);

  const subnets = useMemo(() => {
    const groups = new Map();
    devices.forEach((device) => {
      const { subnet, host, order } = splitIp(device.ip_address);
      const entry = risk[String(device._id)];
      if (!groups.has(subnet)) groups.set(subnet, []);
      groups.get(subnet).push({ device, host, order, severity: entry?.severity || 'none', count: entry?.count || 0 });
    });
    return [...groups.entries()]
      .map(([subnet, nodes]) => ({ subnet, nodes: nodes.sort((a, b) => a.order - b.order) }))
      .sort((a, b) => a.subnet.localeCompare(b.subnet, undefined, { numeric: true }));
  }, [devices, risk]);

  const describe = ({ device, severity, count }) => {
    const finding = count ? `${count} open ${count === 1 ? 'finding' : 'findings'}, worst is ${LABEL[severity].toLowerCase()}` : 'no open findings';
    return `${device.hostname || 'Unknown host'}, ${device.ip_address}, ${isOnline(device) ? 'online' : 'offline'}, ${finding}`;
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 max-h-96 overflow-y-auto">
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {subnets.map(({ subnet, nodes }) => (
            <li key={subnet} className="flex flex-col gap-2 px-6 py-3 sm:flex-row sm:items-center sm:gap-6">
              <div className="flex shrink-0 items-baseline gap-3 whitespace-nowrap sm:block sm:w-40">
                <p className="font-mono text-sm text-slate-900 dark:text-slate-100">{subnet}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{nodes.length} {nodes.length === 1 ? 'device' : 'devices'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {nodes.map((node) => (
                  <button
                    key={node.device._id}
                    type="button"
                    aria-label={describe(node)}
                    onClick={() => onSelect(node.device)}
                    onMouseEnter={() => setFocused(node)}
                    onMouseLeave={() => setFocused(null)}
                    onFocus={() => setFocused(node)}
                    onBlur={() => setFocused(null)}
                    className={`h-11 w-12 rounded-lg border-2 font-mono text-sm font-medium transition-opacity duration-150 hover:opacity-80 ${(isOnline(node.device) ? SOLID : OUTLINE)[node.severity]}`}
                  >
                    {node.host}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* The readout keeps its height, so hovering never moves the page. */}
      <div className="flex min-h-12 flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-200 dark:border-slate-800 px-6 py-3 text-xs text-slate-600 dark:text-slate-400">
        {focused ? (
          <>
            <span className="text-sm font-medium text-slate-900 dark:text-white">{focused.device.hostname || 'Unknown host'}</span>
            <span className="font-mono">{focused.device.ip_address}</span>
            <span>{focused.device.operating_system || 'Unknown OS'}</span>
            <span>{isOnline(focused.device) ? 'Online' : 'Offline'}</span>
            <span className="inline-flex items-center gap-2">
              <SeverityMark severity={focused.severity} />
              {focused.count ? `${focused.count} open, worst ${LABEL[focused.severity].toLowerCase()}` : 'No open findings'}
            </span>
          </>
        ) : (
          <>
            {SEVERITIES.map((severity) => (
              <span key={severity} className="inline-flex items-center gap-2"><SeverityMark severity={severity} />{LABEL[severity]}</span>
            ))}
            <span className="inline-flex items-center gap-2"><SeverityMark />No open findings</span>
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-3 rounded-sm border border-dashed border-slate-500" />Outline means offline
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export default NetworkMap;
