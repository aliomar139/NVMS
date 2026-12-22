import React, { useMemo, useState } from 'react';
import Panel from '../../ui/Panel';
import SeverityMark, { SEVERITIES } from '../../ui/SeverityMark';

const RANGES = [
  { key: '7d', label: '7 days', count: 7, unit: 'day' },
  { key: '30d', label: '30 days', count: 30, unit: 'day' },
  { key: '12w', label: '12 weeks', count: 12, unit: 'week' },
  { key: '12m', label: '12 months', count: 12, unit: 'month' },
];
const FILL = { critical: 'bg-severity-critical', high: 'bg-severity-high', medium: 'bg-severity-medium', low: 'bg-severity-low' };
const LABEL = { critical: 'critical', high: 'high', medium: 'medium', low: 'low' };

const bucketStarts = ({ count, unit }) => {
  const now = new Date();
  return Array.from({ length: count + 1 }, (_, i) => {
    const back = count - 1 - i; // the last entry is the end of the current bucket
    if (unit === 'month') return new Date(now.getFullYear(), now.getMonth() - back, 1);
    if (unit === 'week') return new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - back * 7);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  });
};

const build = (range, findings, scans) => {
  const starts = bucketStarts(range);
  const buckets = starts.slice(0, -1).map((start) => ({ start, critical: 0, high: 0, medium: 0, low: 0, total: 0, scans: 0 }));
  const find = (value) => {
    const time = new Date(value || NaN).getTime();
    if (Number.isNaN(time) || time < starts[0].getTime() || time >= starts[starts.length - 1].getTime()) return null;
    let index = buckets.length - 1;
    while (buckets[index].start.getTime() > time) index -= 1;
    return buckets[index];
  };
  findings.forEach((finding) => {
    const bucket = find(finding.date);
    if (bucket) { bucket[finding.severity] += 1; bucket.total += 1; }
  });
  scans.forEach((scan) => {
    const bucket = find(scan.started_at || scan.ended_at);
    if (bucket) bucket.scans += 1;
  });
  return buckets;
};

/** Open findings by when they were found, with scans on the same time axis. */
const FindingsTimeline = ({ findings, scans, loading, className = '' }) => {
  const [picked, setPicked] = useState(null);
  const [active, setActive] = useState(null);

  // Until someone chooses, show the shortest period that holds most of the findings.
  const automatic = useMemo(() => {
    const totals = RANGES.map((item) => build(item, findings, []).reduce((sum, bucket) => sum + bucket.total, 0));
    const most = Math.max(...totals);
    return most === 0 ? RANGES[1] : RANGES[totals.findIndex((count) => count >= most * 0.6)];
  }, [findings]);
  const range = RANGES.find((item) => item.key === picked) || automatic;
  const buckets = useMemo(() => build(range, findings, scans), [range, findings, scans]);

  const max = Math.max(...buckets.map((bucket) => bucket.total), 1);
  const top = Math.ceil(max / 2) * 2; // even, so the middle line is a whole number
  const total = buckets.reduce((sum, bucket) => sum + bucket.total, 0);
  const scanTotal = buckets.reduce((sum, bucket) => sum + bucket.scans, 0);
  const every = Math.ceil(buckets.length / (range.unit === 'day' && range.count > 7 ? 5 : 7));
  const name = (date) => range.unit === 'month'
    ? date.toLocaleDateString('en-US', { month: 'short' })
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const full = (bucket) => `${range.unit === 'week' ? 'Week of ' : ''}${name(bucket.start)}`;
  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const current = active !== null ? buckets[active] : null;

  return (
    <Panel
      className={className}
      title="When findings appeared"
      description={loading ? 'Loading' : `${plural(total, 'open finding')} and ${plural(scanTotal, 'scan')} in the last ${range.label}`}
      action={(
        <div role="group" aria-label="Period" className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1" data-html2canvas-ignore="true">
          {RANGES.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={range.key === item.key}
              onClick={() => { setPicked(item.key); setActive(null); }}
              className={`h-8 whitespace-nowrap rounded-md px-2 text-xs font-medium transition-colors sm:px-3 ${range.key === item.key ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    >
      {loading ? <div className="h-72 rounded-lg bg-slate-100 dark:bg-slate-800" /> : (
        <>
          {/* Keeps its height, so moving across the chart never shifts it. */}
          <p className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 sm:min-h-6">
            {current ? (
              <>
                <span className="font-medium text-slate-900 dark:text-white">{full(current)}</span>
                {SEVERITIES.filter((key) => current[key] > 0).map((key) => <span key={key} className="inline-flex items-center gap-1.5"><SeverityMark severity={key} />{current[key]} {LABEL[key]}</span>)}
                {current.total === 0 && <span>No findings</span>}
                <span>{plural(current.scans, 'scan')}</span>
              </>
            ) : (
              <>
                {SEVERITIES.map((key) => <span key={key} className="inline-flex items-center gap-1.5 capitalize"><SeverityMark severity={key} />{LABEL[key]}</span>)}
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-slate-500 dark:bg-slate-400" aria-hidden="true" />Scan</span>
              </>
            )}
          </p>
          <div className="mt-3 grid grid-cols-[24px_1fr] gap-x-3">
            <div className="relative h-52 text-right font-mono text-xs text-slate-500 dark:text-slate-400" aria-hidden="true">
              {[0, 0.5, 1].map((step) => <span key={step} className="absolute right-0 translate-y-1/2" style={{ bottom: `${step * 100}%` }}>{top * step}</span>)}
            </div>
            <div className="relative h-52">
              {[0, 0.5, 1].map((step) => <span key={step} aria-hidden="true" className={`absolute inset-x-0 border-t ${step ? 'border-slate-100 dark:border-slate-800' : 'border-slate-300 dark:border-slate-600'}`} style={{ bottom: `${step * 100}%` }} />)}
              {total === 0 && <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">No open findings from this period</p>}
              <ul className="absolute inset-0 flex" onMouseLeave={() => setActive(null)}>
                {buckets.map((bucket, index) => (
                  <li
                    key={bucket.start.getTime()}
                    aria-label={`${full(bucket)}: ${plural(bucket.total, 'finding')}, ${plural(bucket.scans, 'scan')}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => setActive(index)}
                    className={`flex h-full flex-1 flex-col justify-end px-px sm:px-0.5 ${active === index ? 'bg-slate-100/80 dark:bg-slate-800/60' : ''}`}
                  >
                    <span className="mx-auto flex w-full max-w-9 flex-col gap-0.5 overflow-hidden rounded-t" style={{ height: `${(bucket.total / top) * 100}%` }}>
                      {SEVERITIES.filter((key) => bucket[key] > 0).map((key) => <span key={key} className={FILL[key]} style={{ flexGrow: bucket[key], flexBasis: 0 }} />)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <span />
            <div className="flex h-7 items-center" aria-hidden="true">
              {buckets.map((bucket) => (
                <span key={bucket.start.getTime()} className="flex flex-1 justify-center">
                  {bucket.scans > 0 && <span className="rounded-full bg-slate-500 dark:bg-slate-400" style={{ width: Math.min(6 + bucket.scans * 2, 14), height: Math.min(6 + bucket.scans * 2, 14) }} />}
                </span>
              ))}
            </div>
            <span />
            <div className="flex h-4 text-xs text-slate-500 dark:text-slate-400" aria-hidden="true">
              {buckets.map((bucket, index) => (
                <span key={bucket.start.getTime()} className="relative flex-1">
                  {(buckets.length - 1 - index) % every === 0 && <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{range.key === '7d' ? bucket.start.toLocaleDateString('en-US', { weekday: 'short' }) : name(bucket.start)}</span>}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </Panel>
  );
};

export default FindingsTimeline;
