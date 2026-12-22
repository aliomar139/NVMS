import React from 'react';
import SeverityMark from '../ui/SeverityMark';
import { ipToInt } from '../../utils/ipRange';
import { levelName, severityRank } from '../../utils/risk';

// Devices per network while several networks are shown.
const preview = () => (window.innerWidth < 640 ? 3 : 8);

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const DeviceTile = ({ device, onOpen }) => (
  <li className="min-w-0">
    <button type="button" onClick={() => onOpen(device)} className="flex min-h-[3.75rem] w-full items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-primary/15">
      <span className="mt-[5px] flex w-2.5 shrink-0">
        {device.findings > 0 ? <SeverityMark severity={device.risk} /> : <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] border-2 border-slate-400 dark:border-slate-500" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-slate-900 dark:text-white">{device.name}</span>
          <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400"><span className="sr-only">{device.ip}</span><span aria-hidden="true">.{device.ip.split('.').pop()}</span></span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
          {device.isNew && <span className="font-medium text-primary dark:text-[#75b4ff]">New </span>}
          {!device.online && 'Offline. '}
          {device.findings ? `${levelName(device.risk)} risk, ${plural(device.findings, 'finding')}` : 'No open findings'}
        </span>
      </span>
    </button>
  </li>
);

/** The devices that were found, network by network, worst first. */
const NetworkGroups = ({ networks, devicesOf, single, scanRange, onOpen, onShow, onAim }) => (
  <div className="space-y-6">
    {networks.map((subnet) => {
      const all = [...devicesOf(subnet)].sort((a, b) => severityRank(b.risk) - severityRank(a.risk) || ipToInt(a.ip) - ipToInt(b.ip));
      const limit = preview();
      const shown = single || all.length <= limit + 1 ? all : all.slice(0, limit); // never hide just one
      const start = ipToInt(subnet);
      const scanning = scanRange && scanRange.start <= start + 255 && scanRange.end >= start;
      return (
        <section key={subnet} aria-label={`Network ${subnet}/24`}>
          <div className="mb-2 flex min-h-8 items-center justify-between gap-3">
            <h2 className="flex flex-wrap items-baseline gap-x-2.5 text-sm">
              <span className="font-mono font-medium text-slate-900 dark:text-white">{subnet}/24</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">{plural(all.length, 'device')}</span>
            </h2>
            {scanning ? <span className="text-xs font-medium text-primary dark:text-[#75b4ff]">Scanning</span>
              : !scanRange && <button type="button" onClick={() => onAim(`${subnet}/24`)} aria-label={`Scan ${subnet}/24 again`} className="min-h-8 rounded-md px-2 text-xs font-medium text-primary hover:bg-primary/5 dark:text-[#75b4ff] dark:hover:bg-primary/15">Scan again</button>}
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map((device) => <DeviceTile key={device.id} device={device} onOpen={onOpen} />)}
          </ul>
          {all.length > shown.length && (
            <button type="button" onClick={() => onShow(subnet)} className="mt-2 min-h-10 text-sm font-medium text-primary hover:underline dark:text-[#75b4ff]">Show {all.length - shown.length} more</button>
          )}
        </section>
      );
    })}
  </div>
);

export default NetworkGroups;
