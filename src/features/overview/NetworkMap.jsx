import React, { useState } from 'react';
import SeverityMark, { SEVERITIES } from '../../ui/SeverityMark';
import { SOLID, OUTLINE, LABEL, describe, isOnline } from './networkModel';

const LegendItems = () => (
  <>
    {SEVERITIES.map((severity) => (
      <span key={severity} className="inline-flex items-center gap-2"><SeverityMark severity={severity} />{LABEL[severity]}</span>
    ))}
    <span className="inline-flex items-center gap-2"><SeverityMark />No open findings</span>
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="h-3 w-3 rounded-sm border border-dashed border-slate-500" />Offline
    </span>
  </>
);

export const MapLegend = () => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 dark:border-slate-800 px-6 py-4 text-xs text-slate-600 dark:text-slate-400"><LegendItems /></div>
);

/** Every known device in rows, one row per /24. Holds networks of any size. */
const NetworkMap = ({ subnets, selectedId, onSelect }) => {
  const [focused, setFocused] = useState(null);

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 md:max-h-[480px] md:overflow-y-auto">
        <ul className="py-1 divide-y divide-slate-100 dark:divide-slate-800">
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
                    aria-pressed={String(node.device._id) === selectedId}
                    onClick={() => onSelect(node.device)}
                    onMouseEnter={() => setFocused(node)}
                    onMouseLeave={() => setFocused(null)}
                    onFocus={() => setFocused(node)}
                    onBlur={() => setFocused(null)}
                    className={`h-11 w-12 rounded-lg border-2 font-mono text-sm font-medium transition-opacity duration-150 hover:opacity-80 ${(isOnline(node.device) ? SOLID : OUTLINE)[node.severity]} ${String(node.device._id) === selectedId ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-slate-900' : ''}`}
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
      <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 dark:border-slate-800 px-6 py-3 text-xs text-slate-600 dark:text-slate-400">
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
          <LegendItems />
        )}
      </div>
    </div>
  );
};

export default NetworkMap;
