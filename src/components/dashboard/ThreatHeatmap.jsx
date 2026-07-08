import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../ui/EmptyState';

// Severity rows, strongest first, with the colours used for the count in each cell.
const ROWS = [
  { key: 'critical', label: 'Critical', dot: 'bg-red-500', text: 'text-red-600 dark:text-red-400', cell: 'bg-red-500' },
  { key: 'high', label: 'High', dot: 'bg-orange-500', text: 'text-orange-600 dark:text-orange-400', cell: 'bg-orange-500' },
  { key: 'medium', label: 'Medium', dot: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-500', cell: 'bg-amber-500' },
  { key: 'low', label: 'Low / Info', dot: 'bg-primary', text: 'text-primary', cell: 'bg-primary' },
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

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Open Findings by Severity</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Detections this week (Sun–Sat, resets weekly)</p>
        </div>
        <span className="text-[10px] bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-1 rounded-full font-bold uppercase tracking-wider">
          Live
        </span>
      </div>

      {loading ? (
        <div className="h-48 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 flex items-center justify-center">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-400">
            <span className="material-symbols-outlined animate-spin text-[20px]">autorenew</span>
            Loading findings
          </div>
        </div>
      ) : error ? (
        <EmptyState
          icon="sync_problem"
          title="Findings unavailable"
          description="Findings could not be loaded. Refresh telemetry or check the API connection."
        />
      ) : !hasFindings ? (
        <EmptyState
          icon="verified_user"
          title="No open findings"
          description="This chart fills in once scans report vulnerabilities or policy violations."
          actionLabel="Run Scan"
          onAction={() => navigate('/scans')}
        />
      ) : (
      <>
      {/* Column header: day-of-week + date, today highlighted */}
      <div className="grid grid-cols-[120px_repeat(7,1fr)] gap-2 mb-2">
        <span />
        {days.map((d, i) => (
          <div key={i} className="flex flex-col items-center">
            <span className={`text-[10px] font-bold uppercase ${isToday(d) ? 'text-primary' : 'text-slate-400 dark:text-slate-500'}`}>
              {d.toLocaleDateString(undefined, { weekday: 'short' })}
            </span>
            <span className={`text-[10px] font-semibold ${isToday(d) ? 'text-primary' : 'text-slate-400 dark:text-slate-500'}`}>
              {d.getDate()}
            </span>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        {ROWS.map((row) => (
          <div key={row.key} className="grid grid-cols-[120px_repeat(7,1fr)] gap-2 items-center">
            {/* Row label with the true total open count for that severity */}
            <div className="flex items-center gap-2 min-w-0">
              <span className={`size-2.5 rounded-full shrink-0 ${row.dot}`} />
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 truncate">{row.label}</span>
              <span className={`ml-auto text-xs font-black tabular-nums ${totals[row.key] > 0 ? row.text : 'text-slate-300 dark:text-slate-600'}`}>
                {totals[row.key]}
              </span>
            </div>
            {matrix[row.key].map((value, index) => {
              const opacity = value === 0 ? 0 : 0.3 + (value / maxCell) * 0.7;
              return (
                <div
                  key={`${row.key}-${index}`}
                  title={`${row.label} — ${days[index]?.toLocaleDateString()}: ${value} finding${value === 1 ? '' : 's'}`}
                  className={`h-9 rounded flex items-center justify-center text-xs font-black tabular-nums transition-all duration-500 ${
                    value ? `${row.cell} text-white` : 'bg-slate-100 dark:bg-slate-800/60 text-slate-300 dark:text-slate-600'
                  }`}
                  style={value ? { opacity } : undefined}
                >
                  {value || '·'}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between mt-4 text-[11px] text-slate-400 dark:text-slate-500">
        <span>Numbers on the left are total open findings; cells show detections per day this week.</span>
        {olderCount > 0 && (
          <span className="font-semibold">{olderCount} outside this week</span>
        )}
      </div>
      </>
      )}
    </div>
  );
};

export default ThreatHeatmap;
