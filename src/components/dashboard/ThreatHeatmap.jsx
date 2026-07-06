import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../ui/EmptyState';

const ThreatHeatmap = ({ refreshKey = 0 }) => {
  const navigate = useNavigate();
  const [matrix, setMatrix] = useState({
    critical: [0, 0, 0, 0, 0, 0],
    high: [0, 0, 0, 0, 0, 0],
    medium: [0, 0, 0, 0, 0, 0],
    low: [0, 0, 0, 0, 0, 0],
  });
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
        const nextMatrix = {
          critical: [0, 0, 0, 0, 0, 0],
          high: [0, 0, 0, 0, 0, 0],
          medium: [0, 0, 0, 0, 0, 0],
          low: [0, 0, 0, 0, 0, 0],
        };

        // Only count open issues in threat pressure
        const openFindings = (data || []).filter(v => (v.status || 'Open').toLowerCase() === 'open');
        setHasFindings(openFindings.length > 0);

        openFindings.forEach((vuln) => {
          const date = new Date(vuln.detected_at || vuln.last_seen || Date.now());
          const hour = isNaN(date.getTime()) ? 12 : date.getHours();
          const bucketIndex = Math.min(5, Math.floor(hour / 4)); // 0-23 maps to 0-5
          
          const severity = (vuln.severity_level || '').toLowerCase();
          const row = ['critical', 'high', 'medium'].includes(severity) ? severity : 'low';
          nextMatrix[row][bucketIndex] += 1;
        });

        setMatrix(nextMatrix);
        setHasLoaded(true);
        setLoading(false);
      })
      .catch(error => {
        console.error(error);
        setError(true);
        setHasLoaded(true);
        setLoading(false);
      });
  }, [refreshKey]);

  const rows = [
    { key: 'critical', label: 'Critical', color: 'bg-red-500', soft: 'bg-red-100 dark:bg-red-900/20' },
    { key: 'high', label: 'High', color: 'bg-orange-500', soft: 'bg-orange-100 dark:bg-orange-900/20' },
    { key: 'medium', label: 'Medium', color: 'bg-amber-500', soft: 'bg-amber-100 dark:bg-amber-900/20' },
    { key: 'low', label: 'Low', color: 'bg-primary', soft: 'bg-primary/10' },
  ];
  const maxCell = Math.max(...Object.values(matrix).flat(), 1);

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Threat Pressure</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Severity distribution across the operating day</p>
        </div>
        <span className="text-[10px] bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-1 rounded-full font-bold uppercase tracking-wider">
          Live Monitoring
        </span>
      </div>

      {loading ? (
        <div className="h-48 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 flex items-center justify-center">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-400">
            <span className="material-symbols-outlined animate-spin text-[20px]">autorenew</span>
            Loading threat pressure
          </div>
        </div>
      ) : error ? (
        <EmptyState
          icon="sync_problem"
          title="Threat pressure unavailable"
          description="Findings could not be loaded. Refresh telemetry or check the API connection."
        />
      ) : !hasFindings ? (
        <EmptyState
          icon="verified_user"
          title="No active findings"
          description="Threat pressure will appear here once scans report vulnerabilities or policy violations."
          actionLabel="Run Scan"
          onAction={() => navigate('/scans')}
        />
      ) : (
      <>
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[76px_1fr] gap-3 items-center">
            <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {row.label}
            </span>
            <div className="grid grid-cols-6 gap-2">
              {matrix[row.key].map((value, index) => {
                const opacity = value === 0 ? 0 : 0.25 + (value / maxCell) * 0.75;
                return (
                  <div
                    key={`${row.key}-${index}`}
                    className={`h-9 rounded ${value ? row.color : row.soft} transition-all duration-700`}
                    style={{ opacity: value ? opacity : 1 }}
                    title={`${row.label}: ${value}`}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[76px_1fr] gap-3 mt-4">
        <span />
        <div className="flex justify-between">
        <span className="text-[10px] text-slate-400 font-bold">00:00</span>
        <span className="text-[10px] text-slate-400 font-bold">04:00</span>
        <span className="text-[10px] text-slate-400 font-bold">08:00</span>
        <span className="text-[10px] text-slate-400 font-bold">12:00</span>
        <span className="text-[10px] text-slate-400 font-bold">16:00</span>
        <span className="text-[10px] text-slate-400 font-bold">20:00</span>
        </div>
      </div>
      </>
      )}
    </div>
  );
};

export default ThreatHeatmap;
