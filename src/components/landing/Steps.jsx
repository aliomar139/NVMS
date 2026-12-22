import React from 'react';
import SeverityMark from '../ui/SeverityMark';
import { MUTED, Reveal } from './parts';

const ROW = 'flex items-center justify-between gap-3 rounded-lg bg-slate-100 px-3 py-2 dark:bg-slate-800';

// Small pictures of each step, using entries from the sample network.
const Range = () => (
  <>
    <p className={`caption-2 ${MUTED}`}>Addresses to scan</p>
    <p className="mono title-2 rounded-lg border-2 border-primary px-3 py-2 text-slate-900 dark:text-white">192.168.1.0/24</p>
    <p className={`caption-2 ${MUTED}`}>256 addresses</p>
  </>
);
const Found = () => [['front desk pc', '.14', '445 3389'], ['print server', '.51', '445 3389 9100'], ['core switch', '.10', '22 23']].map(([name, host, ports]) => (
  <p key={name} className={ROW}><span className="body-6 truncate">{name} <span className={`mono ${MUTED}`}>{host}</span></span><span className={`mono caption-2 shrink-0 ${MUTED}`}>{ports}</span></p>
));
const Order = () => [['critical', 'Print Spooler remote code execution', '9.8'], ['high', 'OpenSSH signal handler race', '8.1'], ['medium', 'SMB signing is not required', '5.9']].map(([level, title, score]) => (
  <p key={title} className={ROW}><span className="flex min-w-0 items-center gap-2"><SeverityMark severity={level} /><span className="body-6 truncate">{title}</span></span><span className="mono caption-2">{score}</span></p>
));

const STEPS = [
  ['Enter your range', 'Type the addresses you look after. One device, a few, or the whole network.', Range],
  ['Let it look', 'CyberGuard lists what answers, with the system it runs and the ports it leaves open.', Found],
  ['Fix from the top', 'Each weakness gets a severity and the device it sits on. Close the worst, then scan again.', Order],
];

const Steps = () => (
  <ol className="grid gap-10 md:grid-cols-3 md:gap-6">
    {STEPS.map(([title, text, Picture], index) => (
      <Reveal as="li" key={title} style={{ transitionDelay: `${index * 80}ms` }}>
        <div aria-hidden="true" className="flex h-48 flex-col justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><Picture /></div>
        <h3 className="heading-6 mt-6 text-slate-900 dark:text-white"><span className="text-primary">{index + 1}.</span> {title}</h3>
        <p className={`body-3 mt-2 ${MUTED}`}>{text}</p>
      </Reveal>
    ))}
  </ol>
);

export default Steps;
