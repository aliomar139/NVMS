import React, { useEffect, useRef } from 'react';
import { clock } from '../../utils/dates';

const TAG = { WRN: 'text-severity-medium', ERR: 'text-red-300', INF: 'text-[#75b4ff]', SYS: 'text-[#75b4ff]' };
const LEVEL = { critical: 'text-red-300', high: 'text-severity-high', medium: 'text-severity-medium', low: 'text-severity-low', info: 'text-slate-300' };

const Line = ({ text }) => {
  const system = text.match(/^\[(INF|WRN|ERR|SYS)\]\s*(.*)/i);
  if (system) return <><span className={TAG[system[1].toUpperCase()]}>{system[1].toLowerCase()}</span> {system[2]}</>;
  const level = text.match(/\[(critical|high|medium|low|info)\]/i);
  if (!level) return text;
  const [before, ...after] = text.split(level[0]);
  return <>{before}<span className={LEVEL[level[1].toLowerCase()]}>{level[0]}</span>{after.join(level[0])}</>;
};

const Shell = ({ title, status, children, footer }) => (
  <section aria-label={title} className="flex flex-col overflow-hidden rounded-xl border border-slate-900 bg-slate-800 text-white dark:border-slate-600">
    <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {status}
    </header>
    {children}
    <div className="p-5 pt-4">{footer}</div>
  </section>
);

const Screen = React.forwardRef(({ children, label, empty = false }, ref) => (
  <div ref={ref} data-lenis-prevent tabIndex={0} role="region" aria-label={label} className={`mx-3 ${empty ? 'h-24' : 'h-56'} overflow-auto rounded-lg bg-slate-900 p-4 dark:bg-slate-950 font-mono text-xs leading-6 text-slate-200 focus-visible:outline-white lg:h-64`}>{children}</div>
));

const BUTTON = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-white disabled:cursor-not-allowed';

/** Before launch: every address the scan will contact. After: the scanner's own output. */
const LaunchConsole = ({ running, queued, plan, targets, skipped, deviceCount, starting, stopping, error, onLaunch, onStop }) => {
  const screen = useRef(null);
  const logs = running?.live_logs || [];
  const follow = useRef(true);

  useEffect(() => {
    if (running && follow.current && screen.current) screen.current.scrollTop = screen.current.scrollHeight;
  }, [running, logs.length]);
  useEffect(() => {
    const node = screen.current;
    if (!node || !running) return undefined;
    const onScroll = () => { follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 32; };
    node.addEventListener('scroll', onScroll, { passive: true });
    return () => node.removeEventListener('scroll', onScroll);
  }, [running?._id]);

  const problem = error && <p role="alert" className="mb-3 text-sm text-red-300">{error}</p>;

  if (running) {
    const progress = Math.max(0, Math.min(100, Number(running.progress) || 0));
    return (
      <Shell
        title={running.status === 'Pending' ? 'Starting' : 'Scan running'}
        status={<p className="font-mono text-sm tabular-nums">{progress}%</p>}
        footer={<>{problem}<button type="button" disabled={stopping} onClick={onStop} className={`${BUTTON} border border-slate-500 text-white hover:bg-slate-700 disabled:opacity-60`}>{stopping ? 'Stopping…' : 'Stop this scan'}</button></>}
      >
        <div className="px-5 pb-3">
          <div role="progressbar" aria-label="Scan progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-1 overflow-hidden rounded-full bg-slate-600"><span className="block h-full origin-left bg-[#75b4ff] transition-transform duration-500" style={{ transform: `scaleX(${progress / 100})` }} /></div>
          <p className="mt-2.5 text-sm text-slate-300">{running.scan_type}{running.started_at ? `, started at ${clock(running.started_at)}` : ''}{queued ? `. ${queued} more running` : ''}</p>
        </div>
        <Screen ref={screen} label="Scanner output">
          {logs.length ? logs.slice(-80).map((line, index) => <p key={index} className="break-words"><Line text={String(line)} /></p>) : <p className="text-slate-300">Waiting for the first line from the scanner…</p>}
        </Screen>
      </Shell>
    );
  }

  const ready = targets.length > 0;
  return (
    <Shell
      title="Launch"
      status={<p className="text-sm text-slate-300">{ready ? 'Ready' : deviceCount ? 'Nothing to test' : 'Waiting for targets'}</p>}
      footer={(
        <>
          {problem}
          <button type="button" disabled={!ready || starting} onClick={onLaunch} className={`${BUTTON} ${ready ? 'bg-primary text-white hover:bg-primary/90' : 'border border-slate-600 text-slate-300'}`}>
            {starting ? 'Starting…' : 'Launch scan'}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-slate-300">Only scan devices you own or have permission to test.</p>
        </>
      )}
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-5 pb-4 text-sm">
        {plan.map(([term, value]) => <React.Fragment key={term}><dt className="text-slate-300">{term}</dt><dd className="font-medium">{value}</dd></React.Fragment>)}
      </dl>
      <Screen ref={screen} label="Addresses this scan will contact" empty={!ready}>
        {ready ? (
          <ol>
            {targets.map((address, index) => <li key={address} className="flex gap-3"><span aria-hidden="true" className="w-6 shrink-0 text-right text-slate-400">{index + 1}</span><span className="break-all">{address}</span></li>)}
          </ol>
        ) : (
          <p className="text-slate-300">{deviceCount ? 'The chosen devices have no open port that this check can use. Pick another check, or scan their ports again from Discovery.' : 'Choose devices and the exact addresses this scan will contact are listed here.'}</p>
        )}
        {ready && skipped > 0 && <p className="mt-3 text-slate-300">{skipped} chosen {skipped === 1 ? 'device has' : 'devices have'} no port for this check.</p>}
      </Screen>
    </Shell>
  );
};

export default LaunchConsole;
