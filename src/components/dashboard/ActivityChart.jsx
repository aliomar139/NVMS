import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../ui/EmptyState';

const RANGES = [
  { label: 'Last 7 Days', value: 7 },
  { label: 'Last 30 Days', value: 30 },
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
    const points = counts.map(c => 130 - (c / max) * 110); // y within a 0–150 viewBox
    const total = counts.reduce((a, b) => a + b, 0);
    const peak = Math.max(...counts, 0);
    const busiestIdx = counts.indexOf(peak);
    return { days, counts, dates, points, max, total, peak, busiestIdx };
  }, [scans, range]);

  const n = model ? model.points.length : 0;
  const xSpacing = n > 1 ? 500 / (n - 1) : 500;

  const generatePath = (points) => {
    let d = `M0 ${points[0]}`;
    for (let i = 1; i < points.length; i++) {
      const prevX = (i - 1) * xSpacing;
      const currX = i * xSpacing;
      const midX = (prevX + currX) / 2;
      d += ` C ${midX} ${points[i - 1]}, ${midX} ${points[i]}, ${currX} ${points[i]}`;
    }
    return d;
  };

  const hasData = model && model.total > 0;
  const linePath = hasData ? generatePath(model.points) : '';
  const fillPath = hasData ? `${linePath} V 150 H 0 Z` : '';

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
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
      <div className="flex justify-between items-start mb-6 gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Scan Coverage Trend</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Scans run per day over the selected period</p>
        </div>
        <select
          value={range}
          onChange={(e) => setRange(Number(e.target.value))}
          className="bg-slate-100 dark:bg-slate-800 border-none rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 focus:ring-1 focus:ring-primary px-2 py-1.5 cursor-pointer"
        >
          {RANGES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="h-48 w-full rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 flex items-center justify-center">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-400">
            <span className="material-symbols-outlined animate-spin text-[20px]">autorenew</span>
            Loading scan coverage
          </div>
        </div>
      ) : error ? (
        <EmptyState
          icon="sync_problem"
          title="Scan coverage unavailable"
          description="The scan history endpoint did not respond. Refresh telemetry or check the API connection."
        />
      ) : !scans || scans.length === 0 ? (
        <EmptyState
          icon="manage_search"
          title="No scan history yet"
          description="Run a scan to establish baseline coverage and populate the activity trend."
          actionLabel="Start Scan"
          onAction={() => navigate('/scans')}
        />
      ) : (
      <>
        {/* Summary stats — instantly readable numbers */}
        <div className="flex items-center gap-6 mb-4">
          <div>
            <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums leading-none">{model.total}</p>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-1">Total scans</p>
          </div>
          <div className="h-8 w-px bg-slate-200 dark:bg-slate-700" />
          <div>
            <p className="text-2xl font-black text-primary tabular-nums leading-none">{model.peak}</p>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-1">
              Peak / day{model.peak > 0 && model.dates[model.busiestIdx] ? ` · ${fmtDate(model.dates[model.busiestIdx])}` : ''}
            </p>
          </div>
        </div>

        <div className="h-40 w-full relative">
          {hasData ? (
            <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 150">
              <path d={fillPath} fill="url(#blue-gradient)" opacity="0.15" className="transition-all duration-700 ease-in-out" />
              <path d={linePath} fill="none" stroke="#137fec" strokeLinecap="round" strokeWidth="3" className="transition-all duration-700 ease-in-out" />
              {model.points.map((y, i) => (
                <circle key={i} cx={i * xSpacing} cy={y} r={n > 14 ? 2.5 : 4} fill="#137fec" stroke="#fff" strokeWidth="1.5">
                  <title>{`${model.dates[i].toLocaleDateString()}: ${model.counts[i]} scan${model.counts[i] === 1 ? '' : 's'}`}</title>
                </circle>
              ))}
              <defs>
                <linearGradient id="blue-gradient" x1="0%" x2="0%" y1="0%" y2="100%">
                  <stop offset="0%" stopColor="#137fec" />
                  <stop offset="100%" stopColor="#137fec" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <p className="text-sm font-semibold text-slate-400">No scans in the last {range} days</p>
            </div>
          )}
        </div>

        {/* Evenly-spaced date ticks aligned to their data points */}
        <div className="relative h-4 mt-2">
          {tickIndices.map((i) => (
            <span
              key={i}
              className="absolute text-[10px] text-slate-400 font-bold uppercase -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${n > 1 ? (i / (n - 1)) * 100 : 50}%` }}
            >
              {fmtDate(model.dates[i])}
            </span>
          ))}
        </div>
      </>
      )}
    </div>
  );
};

export default ActivityChart;
