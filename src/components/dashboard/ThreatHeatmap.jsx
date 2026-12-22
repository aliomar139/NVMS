import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../ui/EmptyState';
import Panel from '../ui/Panel';
import SeverityMark from '../ui/SeverityMark';

// Severity rows, strongest first. rgb tints the day cells by count.
const ROWS = [
  { key: 'critical', label: 'Critical', rgb: '217 45 50' },
  { key: 'high', label: 'High', rgb: '236 122 28' },
  { key: 'medium', label: 'Medium', rgb: '229 179 42' },
  { key: 'low', label: 'Low and info', rgb: '111 159 216' },
];

const emptyMatrix = () => ({ critical: [0,0,0,0,0,0,0], high: [0,0,0,0,0,0,0], medium: [0,0,0,0,0,0,0], low: [0,0,0,0,0,0,0] });

const ThreatHeatmap = ({ refreshKey = 0 }) => {
  const navigate = useNavigate();
  const [matrix, setMatrix] = useState(emptyMatrix());
  const [totals, setTotals] = useState({ critical: 0, high: 0, medium: 0, low: 0 });
  const [days, setDays] = useState([]);
  const [olderCount, setOlderCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [hasFindings, setHasFindings] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    if (!hasLoaded) setLoading(true);
    setError(false);

    fetch('http://localhost:5000/api/data/vulnerabilities')
      .then(res => {
        if (!res.ok) throw new Error('Failed to load vulnerabilities');
        return res.json();
      })
      .then(data => {
        // Build the current calendar week, Sunday → Saturday, at local midnight.
        // weekStart is this week's Sunday; the grid naturally "resets" each week
        // when Saturday ends and a new Sunday begins.
        const weekStart = new Date();
        weekStart.setHours(0, 0, 0, 0);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay()); // getDay(): 0 = Sunday
        const dayList = [];
        for (let i = 0; i <= 6; i++) {
          const d = new Date(weekStart);
          d.setDate(weekStart.getDate() + i);
          dayList.push(d);
        }

        const nextMatrix = emptyMatrix();
        const nextTotals = { critical: 0, high: 0, medium: 0, low: 0 };
        let older = 0;

        // Threat pressure only counts issues that are still open.
        const openFindings = (data || []).filter(v => (v.status || 'Open').toLowerCase() === 'open');
        setHasFindings(openFindings.length > 0);

        openFindings.forEach((vuln) => {
          const severity = (vuln.severity_level || '').toLowerCase();
          const row = ['critical', 'high', 'medium'].includes(severity) ? severity : 'low';
          nextTotals[row] += 1; // running total across ALL open findings (the headline number)

          const detected = new Date(vuln.detected_at || vuln.last_seen || Date.now());
          if (isNaN(detected.getTime())) { older += 1; return; }
          detected.setHours(0, 0, 0, 0);
          const dayIndex = Math.round((detected - weekStart) / 86400000); // 0 = Sun … 6 = Sat
          if (dayIndex >= 0 && dayIndex <= 6) {
            nextMatrix[row][dayIndex] += 1;
          } else {
            older += 1; // detected in an earlier/later week (outside this Sun–Sat window)
          }
        });

        setMatrix(nextMatrix);
        setTotals(nextTotals);
        setDays(dayList);
        setOlderCount(older);
        setHasLoaded(true);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setError(true);
        setHasLoaded(true);
        setLoading(false);
      });
  }, [refreshKey]);

  const maxCell = Math.max(...Object.values(matrix).flat(), 1);
  const isToday = (d) => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return d.getTime() === t.getTime();
  };

  const columns = 'grid grid-cols-[minmax(96px,1.4fr)_repeat(7,minmax(28px,1fr))] sm:grid-cols-[152px_repeat(7,1fr)] gap-1 items-center';

  return (
    <Panel className="h-full" title="Open findings this week" description={!loading && !error && hasFindings && olderCount > 0 ? `${olderCount} more found before this week` : 'By severity and day found'}>
      {loading ? (
        <div className="h-52 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      ) : error ? (
        <EmptyState icon="sync_problem" title="Findings could not be loaded" description="Check the API connection, then refresh." />
      ) : !hasFindings ? (
        <EmptyState icon="verified_user" title="No open findings" description="Vulnerabilities and policy violations from your scans will appear here." actionLabel="Run scan" onAction={() => navigate('/scans')} />
      ) : (
        <div className="space-y-1">
          <div className={columns}>
            <span className="text-xs text-slate-500 dark:text-slate-400">Total open</span>
            {days.map((d, i) => (
              <span key={i} className={`pb-1 text-center text-xs ${isToday(d) ? 'font-medium text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                {isToday(d) ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' })}
              </span>
            ))}
          </div>
          {ROWS.map((row) => (
            <div key={row.key} className={columns}>
              <div className="flex min-w-0 items-center gap-2.5 pr-3 text-sm text-slate-700 dark:text-slate-300">
                <SeverityMark severity={row.key} />
                <span className="truncate">{row.label}</span>
                <span className="ml-auto font-mono">{totals[row.key]}</span>
              </div>
              {matrix[row.key].map((value, index) => (
                <div
                  key={index}
                  title={`${row.label}, ${days[index]?.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${value} ${value === 1 ? 'finding' : 'findings'}`}
                  className={`flex h-10 items-center justify-center rounded font-mono text-sm ${value ? 'text-slate-900 dark:text-white' : 'bg-slate-100/80 dark:bg-slate-800/60'}`}
                  style={value ? { backgroundColor: `rgb(${row.rgb} / ${(0.2 + (value / maxCell) * 0.25).toFixed(2)})` } : undefined}
                >
                  {value || <span className="sr-only">0</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
};

export default ThreatHeatmap;
