import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../ui/EmptyState';
import Panel from '../ui/Panel';

const RANGES = [
  { label: 'Last 7 days', value: 7 },
  { label: 'Last 30 days', value: 30 },
];

const ActivityChart = ({ refreshKey = 0 }) => {
  const navigate = useNavigate();
  const [scans, setScans] = useState(null);
  const [range, setRange] = useState(7);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (scans === null) setLoading(true);
    setError(false);

    fetch('http://localhost:5000/api/data/scans')
      .then(res => {
        if (!res.ok) throw new Error('Failed to load scans');
        return res.json();
      })
      .then(data => {
        setScans(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setError(true);
        setLoading(false);
      });
    // Only refetch on refreshKey — switching range recomputes from cached scans.
  }, [refreshKey]);

  // Bucket scans into one count per day for the selected range. Recomputes
  // instantly when the range changes (no refetch), so 7 vs 30 genuinely differ.
  const model = useMemo(() => {
    if (!scans) return null;
    const days = range;
    const counts = new Array(days).fill(0);
    const dates = [];
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      dates.push(d);
    }

    scans.forEach(scan => {
      const sd = new Date(scan.started_at || scan.scheduled_at || scan.ended_at);
      if (isNaN(sd.getTime())) return;
      const target = new Date(sd.getFullYear(), sd.getMonth(), sd.getDate());
      const diffDays = Math.floor((today - target) / 86400000);
      if (diffDays >= 0 && diffDays < days) counts[days - 1 - diffDays]++;
    });

    const max = Math.max(...counts, 1);
    const total = counts.reduce((a, b) => a + b, 0);
    const peak = Math.max(...counts, 0);
    const busiestIdx = counts.indexOf(peak);
    return { counts, dates, max, total, peak, busiestIdx };
  }, [scans, range]);

  const n = model ? model.counts.length : 0;
  // Choose ~6 evenly-spaced x-axis ticks so 30-day labels don't overlap.
  const tickIndices = useMemo(() => {
    if (!n) return [];
    const desired = Math.min(n, 6);
    const step = (n - 1) / (desired - 1 || 1);
    const idx = [];
    for (let i = 0; i < desired; i++) idx.push(Math.round(i * step));
    return [...new Set(idx)];
  }, [n]);

  const fmtDate = (d) =>
    range <= 7
      ? d.toLocaleDateString('en-US', { weekday: 'short' })
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return (
    <Panel
      className="h-full"
      title="Scans per day"
      description={!loading && !error && model?.total > 0
        ? `${model.total} in total, busiest was ${fmtDate(model.dates[model.busiestIdx])} with ${model.peak}`
        : undefined}
      action={(
        <select
          aria-label="Period"
          value={range}
          onChange={(e) => setRange(Number(e.target.value))}
          className="h-9 rounded-lg border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-0 pl-3 pr-9 text-sm text-slate-700 dark:text-slate-200"
        >
          {RANGES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      )}
    >
      {loading ? (
        <div className="h-52 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      ) : error ? (
        <EmptyState icon="sync_problem" title="Scan history could not be loaded" description="Check the API connection, then refresh." />
      ) : !scans || scans.length === 0 ? (
        <EmptyState icon="manage_search" title="No scans yet" description="Scans you run will be counted here by day." actionLabel="Run scan" onAction={() => navigate('/scans')} />
      ) : (
        <>
          <div className="relative h-44 border-b border-slate-200 dark:border-slate-700">
            {model.total === 0 && (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">No scans in the last {range} days</p>
            )}
            <ul className="flex h-full items-end">
              {model.counts.map((count, i) => {
                const text = `${model.dates[i].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${count} ${count === 1 ? 'scan' : 'scans'}`;
                return (
                  <li key={i} className="group relative flex h-full flex-1 items-end justify-center" aria-label={text}>
                    {count > 0 && (
                      <>
                        <span className="w-3/5 max-w-6 rounded-t bg-primary group-hover:opacity-80" style={{ height: `${(count / model.max) * 82}%` }} />
                        <span className="pointer-events-none absolute left-1/2 top-0 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-100 px-2 py-1 text-xs text-white dark:text-slate-950 group-hover:block">{text}</span>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="relative mt-2 h-4">
            {tickIndices.map((i) => (
              <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400" style={{ left: `${((i + 0.5) / n) * 100}%` }}>
                {fmtDate(model.dates[i])}
              </span>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
};

export default ActivityChart;
