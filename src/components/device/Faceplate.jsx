import React from 'react';

// Names for common ports, used when the scan could not tell the service.
const NAMES = new Map([
  [21, 'ftp'], [22, 'ssh'], [23, 'telnet'], [25, 'smtp'], [53, 'dns'], [80, 'http'], [110, 'pop3'], [135, 'msrpc'],
  [139, 'netbios'], [143, 'imap'], [443, 'https'], [445, 'smb'], [554, 'rtsp'], [1433, 'mssql'], [3306, 'mysql'], [3389, 'rdp'],
  [5432, 'postgres'], [5900, 'vnc'], [6379, 'redis'], [8080, 'http-alt'], [8443, 'https-alt'], [9100, 'printer'], [9200, 'elastic'], [27017, 'mongodb'],
]);
const LIGHT = { critical: 'bg-severity-critical', high: 'bg-severity-high', medium: 'bg-severity-medium', low: 'bg-severity-low', none: 'bg-emerald-500' };

/**
 * The device drawn as the front of a switch, with one jack per open port. Its
 * light takes the worst thing known about that port.
 */
const Faceplate = ({ device, jacks, scanned, scanning, progress, selected, onSelect }) => {
  const known = new Map(jacks.map((jack) => [Number(jack.port), jack]));
  const numbers = [...known.keys()].sort((a, b) => a - b);

  return (
    <div className="relative rounded-xl border border-slate-900 bg-slate-800 px-5 pb-6 pt-5 text-white dark:border-slate-600 sm:px-9">
      {['left-2.5 top-2.5', 'right-2.5 top-2.5', 'left-2.5 bottom-2.5', 'right-2.5 bottom-2.5'].map((spot) => (
        <span key={spot} aria-hidden="true" className={`absolute hidden h-2.5 w-2.5 items-center justify-center rounded-full bg-slate-600 sm:flex ${spot}`}><span className="h-px w-2 rotate-45 bg-slate-900" /></span>
      ))}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${device.online ? 'bg-emerald-400' : 'border-2 border-slate-400'}`} />
          <p className="min-w-0 truncate font-mono text-sm">{device.ip}</p>
          <p className="text-sm text-slate-300">{device.online ? 'Online' : 'Offline'}</p>
        </div>
        <p className="text-sm text-slate-300" role="status">
          {scanning ? `Reading every port, ${Math.round(progress)}% done` : scanned ? `${known.size} of 65,535 ports ${known.size === 1 ? 'is' : 'are'} open` : 'No open ports on record'}
        </p>
      </div>
      {numbers.length ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-x-3 gap-y-4 sm:grid-cols-[repeat(auto-fill,5.25rem)]">
          {numbers.map((port) => {
            const jack = known.get(port);
            const active = selected === port;
            const name = jack.service && jack.service !== 'unknown' ? jack.service : NAMES.get(port) || 'unknown';
            return (
              <li key={port} className="min-w-0">
                <button type="button" aria-pressed={active} onClick={() => onSelect(active ? null : port)} aria-label={`Port ${port}, ${name}, open, ${jack.verdict}`} className="flex w-full flex-col items-center gap-1 rounded-md transition-transform hover:-translate-y-0.5 focus-visible:outline-white">
                  <span className="flex w-full items-center justify-between px-0.5">
                    <span className="font-mono text-xs font-medium text-white">{port}</span>
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${LIGHT[jack.level]}`} />
                  </span>
                  {/* the jack: a socket with its contacts and a plug */}
                  <span aria-hidden="true" className={`relative block h-10 w-full overflow-hidden rounded-[4px] border-2 bg-slate-900 dark:bg-slate-950 ${active ? 'border-white' : 'border-slate-400'}`}>
                    <span className="absolute inset-x-1.5 top-0 flex justify-between">{[0, 1, 2, 3, 4, 5].map((pin) => <span key={pin} className="h-1.5 w-px bg-slate-300" />)}</span>
                    <span className={`absolute inset-x-[22%] bottom-0 top-3 rounded-t-[3px] ${LIGHT[jack.level]}`}><span className="absolute inset-x-[30%] top-0 h-2 rounded-b-sm bg-slate-950/35" /></span>
                  </span>
                  <span className="w-full truncate text-center text-[11px] leading-4 text-white">{name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-slate-300">{scanning ? 'Open ports will appear here.' : 'Scan the ports to see what this device offers on the network.'}</p>
      )}
    </div>
  );
};

export default Faceplate;
