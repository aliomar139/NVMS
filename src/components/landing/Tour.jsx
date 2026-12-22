import React, { useRef, useState } from 'react';
import { MUTED, Shot } from './parts';

const SCREENS = [
  ['devices', 'Every device, by network', 'Names, addresses and risk, worst first. Nothing is drawn that was not found.', 'Devices page with devices grouped by network, each marked with its risk'],
  ['device', 'One device, up close', 'Its open ports drawn like the back of a switch, each lit by the worst thing known about it.', 'Page of a file server with three open ports and its open findings'],
  ['findings', 'What is wrong, by score', 'All findings on one scale. Open one for the evidence, then mark it solved.', 'Findings page with findings placed on a severity scale and one opened beside the list'],
  ['policies', 'Your own port rules', 'Say which ports may be open. Devices that break a rule show up at the gate.', 'Policies page showing which devices push against closed ports'],
];

const Tour = () => {
  const [current, setCurrent] = useState(0);
  const tabs = useRef([]);
  const onKeyDown = (event) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (current + step + SCREENS.length) % SCREENS.length;
    setCurrent(next);
    tabs.current[next].focus();
  };
  const [name, , , alt] = SCREENS[current];
  return (
    <div className="grid items-center gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-12">
      <div role="tablist" aria-label="Screens" className="grid gap-1">
        {SCREENS.map(([id, title, text], index) => {
          const on = index === current;
          return (
            <button key={id} ref={(node) => { tabs.current[index] = node; }} id={`tab-${id}`} type="button" role="tab" aria-selected={on} aria-controls="screen" tabIndex={on ? 0 : -1} onClick={() => setCurrent(index)} onKeyDown={onKeyDown} className={`rounded-xl border px-4 py-3 text-left transition-colors duration-300 ${on ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900' : 'border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/60'}`}>
              <span className={`title-2 block ${on ? 'text-primary' : 'text-slate-900 dark:text-white'}`}>{title}</span>
              <span className={`body-6 mt-1 ${on ? 'block' : 'hidden lg:block'} ${MUTED}`}>{text}</span>
            </button>
          );
        })}
      </div>
      <div id="screen" role="tabpanel" aria-labelledby={`tab-${name}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div key={name} className="animate-fade-in"><Shot name={name} alt={alt} /></div>
      </div>
    </div>
  );
};

export default Tour;
