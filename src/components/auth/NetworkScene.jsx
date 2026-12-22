import React from 'react';
import { Database } from '@phosphor-icons/react/dist/csr/Database';
import { DesktopTower } from '@phosphor-icons/react/dist/csr/DesktopTower';
import { DeviceMobile } from '@phosphor-icons/react/dist/csr/DeviceMobile';
import { HardDrives } from '@phosphor-icons/react/dist/csr/HardDrives';
import { Laptop } from '@phosphor-icons/react/dist/csr/Laptop';
import { Printer } from '@phosphor-icons/react/dist/csr/Printer';
import { SecurityCamera } from '@phosphor-icons/react/dist/csr/SecurityCamera';
import { WifiHigh } from '@phosphor-icons/react/dist/csr/WifiHigh';

// Where each device sits, in percent of the square. Not a real network.
const DEVICES = [
  [WifiHigh, 50, 21], [Laptop, 76, 38, 'low'], [HardDrives, 87, 57], [Database, 64, 74, 'medium'],
  [DeviceMobile, 41, 90], [SecurityCamera, 13, 68, 'high'], [Printer, 27, 42, 'critical'], [DesktopTower, 80, 9],
];
const BADGE = { critical: 'bg-severity-critical', high: 'bg-severity-high', medium: 'bg-severity-medium', low: 'bg-severity-low' };
const RINGS = [29, 54, 79, 104];
const delay = (x, y) => ({ animationDelay: `${200 + Math.hypot(x - 50, y - 50) * 14}ms` });

const COPY = {
  login: ['Your network, with the worst problem first', 'Print server', 'Critical, port 445 is open'],
  signup: ['Find out what is on your network', 'Print server', 'Found by your first scan'],
};

/** The picture beside the sign in and sign up forms. Decorative. */
const NetworkScene = ({ mode }) => {
  const isNew = mode === 'signup';
  const [title, name, note] = COPY[mode];
  return (
    <div className="sticky top-4 flex h-[calc(100dvh-6rem)] min-h-[34rem] flex-col overflow-hidden rounded-2xl bg-primary p-8 text-white dark:bg-[#0b3f7d] xl:p-12">
      <p className="relative z-10 max-w-md text-balance text-3xl font-semibold leading-tight tracking-tight xl:text-4xl xl:leading-tight">{title}</p>
      <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
        <div key={mode} className="relative aspect-square w-[min(100cqw,100cqh)]">
          {RINGS.map((size, index) => (
            <span key={size} className="scene-ring absolute left-1/2 top-1/2 rounded-full border border-white/25" style={{ width: `${size}%`, height: `${size}%`, margin: `-${size / 2}% 0 0 -${size / 2}%`, animationDelay: `${index * 110}ms` }} />
          ))}
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
            {DEVICES.map(([, x, y, level]) => <line key={`${x}-${y}`} x1="50" y1="50" x2={x} y2={y} stroke="#fff" strokeOpacity={level === 'critical' ? 1 : 0.45} strokeWidth={level === 'critical' ? 0.6 : 0.3} className="scene-node" style={delay(x, y)} />)}
          </svg>
          <span className="absolute left-1/2 top-1/2 flex aspect-square w-[17%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl bg-white">
            <img src="/favicon.svg" alt="" className="w-3/5" />
          </span>
          {DEVICES.map(([Icon, x, y, level]) => (
            <span key={`${x}-${y}`} className="absolute aspect-square w-[12%] -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
              <span className={`scene-node relative flex h-full w-full items-center justify-center rounded-xl bg-white text-[#0e1e3a] ${!isNew && level === 'critical' ? 'ring-4 ring-severity-critical' : ''}`} style={delay(x, y)}>
                <Icon className="h-3/5 w-3/5" />
                {!isNew && level && <span className={`absolute -right-1.5 -top-1.5 h-4 w-4 rounded-full border-2 border-white ${BADGE[level]}`} />}
              </span>
            </span>
          ))}
          <span className="absolute left-[2%] top-[20%]">
            <span className="scene-node block whitespace-nowrap rounded-xl bg-white px-3.5 py-2.5 text-[#0e1e3a]" style={{ animationDelay: '900ms' }}>
              <span className="flex items-baseline gap-2 text-sm font-semibold">{name}<span className="font-mono text-xs font-normal text-[#4e5c74]">.51</span></span>
              <span className="mt-0.5 block text-xs text-[#3d4c66]">{note}</span>
            </span>
          </span>
        </div>
      </div>
    </div>
  );
};

export default NetworkScene;
