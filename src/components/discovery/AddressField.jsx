import React, { useRef, useState } from 'react';
import { ipToInt, toIp } from '../../utils/ipRange';
import { levelName } from '../../utils/risk';

const ONLINE = {
  critical: 'bg-severity-critical text-white',
  high: 'bg-severity-high text-slate-950',
  medium: 'bg-severity-medium text-slate-950',
  low: 'bg-severity-low text-slate-950',
  none: 'bg-slate-700 text-white dark:bg-slate-300 dark:text-slate-950',
};
const OFFLINE = {
  critical: 'border-severity-critical', high: 'border-severity-high', medium: 'border-severity-medium', low: 'border-severity-low', none: 'border-slate-500',
};

/**
 * One /24 drawn address by address: 16 columns, 256 cells. A filled cell
 * answered, an outlined one used to answer, an empty one never has.
 */
const AddressField = ({ subnet, devices, target, scan, selected, onSelect, onOpen }) => {
  const [focus, setFocus] = useState(null);
  const cells = useRef([]);
  const base = ipToInt(subnet);
  const byHost = new Map(devices.map((device) => [ipToInt(device.ip) - base, device]));
  const tabStop = focus ?? (selected !== null ? selected : byHost.keys().next().value ?? 0);
  const swept = scan ? scan.start + ((scan.end - scan.start + 1) * scan.progress) / 100 : 0;

  const onKeyDown = (event, host) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -16, ArrowDown: 16 }[event.key];
    if (!step || host + step < 0 || host + step > 255) return;
    event.preventDefault();
    setFocus(host + step);
    onSelect(host + step);
    cells.current[host + step]?.focus();
  };

  return (
    <div className="grid grid-cols-[2.25rem_repeat(16,minmax(0,1fr))] gap-[3px]" role="group" aria-label={`Addresses ${subnet} to ${toIp(base + 255)}. Use the arrow keys to move.`}>
      {Array.from({ length: 256 }, (_, host) => {
        const device = byHost.get(host);
        const address = base + host;
        const inTarget = !target || (address >= target.start && address <= target.end);
        const isSwept = scan && address >= scan.start && address < swept;
        const active = selected === host;
        const look = device
          ? device.online ? ONLINE[device.risk] : `border-2 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 ${OFFLINE[device.risk]}`
          : isSwept ? 'bg-primary/25 dark:bg-primary/40' : inTarget ? 'bg-slate-200 dark:bg-slate-700/80 hover:bg-slate-300 dark:hover:bg-slate-600' : 'bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-300 dark:hover:bg-slate-600';
        const cell = (
          <button
            key={host}
            ref={(node) => { cells.current[host] = node; }}
            type="button"
            tabIndex={host === tabStop ? 0 : -1}
            aria-pressed={active}
            aria-label={device ? `${toIp(address)}, ${device.name}, ${device.online ? 'online' : 'offline'}, ${device.risk === 'none' ? 'no open findings' : `${levelName(device.risk)} risk`}` : `${toIp(address)}, nothing found`}
            title={device ? `${toIp(address)}  ${device.name}` : toIp(address)}
            onFocus={() => setFocus(host)}
            onClick={() => onSelect(host)}
            onDoubleClick={() => device && onOpen(device)}
            onKeyDown={(event) => onKeyDown(event, host)}
            className={`relative flex h-6 min-w-0 items-center justify-center rounded-[3px] font-mono text-xs leading-none transition-colors duration-300 sm:h-[29px] ${look} ${active ? 'z-10 ring-2 ring-primary ring-offset-2 ring-offset-white dark:ring-[#75b4ff] dark:ring-offset-slate-900' : ''}`}
          >
            {device && <span className="hidden sm:inline">{host}</span>}
            {device?.isNew && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900 bg-primary" />}
          </button>
        );
        return host % 16 ? cell : (
          <React.Fragment key={`row-${host}`}>
            <span aria-hidden="true" className="self-center pr-1 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">.{host}</span>
            {cell}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default AddressField;
