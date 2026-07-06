import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../ui/EmptyState';

const ActivityChart = ({ refreshKey = 0 }) => {
  const navigate = useNavigate();
  const [dataPoints, setDataPoints] = useState(null);
  const [labels, setLabels] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (dataPoints === null) setLoading(true);
    setError(false);

    fetch('http://localhost:5000/api/data/scans')
      .then(res => {
        if (!res.ok) throw new Error('Failed to load scans');
        return res.json();
      })
      .then(data => {
        if (!data || data.length === 0) {
          setDataPoints([]);
          setLoading(false);
          return;
        }
        
        const scansByDay = [0, 0, 0, 0, 0, 0, 0];
        const daysOfWeek = [];
        const now = new Date();
        
        for (let i = 6; i >= 0; i--) {
          const d = new Date();
          d.setDate(now.getDate() - i);
          daysOfWeek.push(d.toLocaleDateString('en-US', { weekday: 'short' }));
        }

        data.forEach(scan => {
          const scanDate = new Date(scan.started_at || scan.scheduled_at || scan.ended_at);
          if (isNaN(scanDate.getTime())) return;
          
          // Clear time parts to compare only dates
          const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          const target = new Date(scanDate.getFullYear(), scanDate.getMonth(), scanDate.getDate());
          
          const diffTime = today - target;
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
          
          if (diffDays >= 0 && diffDays < 7) {
            const index = 6 - diffDays;
            scansByDay[index]++;
          }
        });

        const maxScans = Math.max(...scansByDay, 1);
        const newPoints = scansByDay.map(count => {
          return 130 - (count / maxScans) * 100;
        });

        setDataPoints(newPoints);
        setLabels(daysOfWeek);
        setLoading(false);
      })
      .catch(error => {
        console.error(error);
        setError(true);
        setLoading(false);
      });
  }, [refreshKey]);

  const xSpacing = 500 / 6;

  const generatePath = (points) => {
    let d = `M0 ${points[0]}`;
    for (let i = 1; i < points.length; i++) {
      const prevX = (i - 1) * xSpacing;
      const currX = i * xSpacing;
      const midX = (prevX + currX) / 2;
      d += ` C ${midX} ${points[i-1]}, ${midX} ${points[i]}, ${currX} ${points[i]}`;
    }
    return d;
  };

  const linePath = dataPoints?.length ? generatePath(dataPoints) : '';
  const fillPath = dataPoints?.length ? `${linePath} V 150 H 0 Z` : '';
  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Scan Coverage Trend</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Automated assessment activity across protected assets</p>
        </div>
        <select className="bg-slate-100 dark:bg-slate-800 border-none rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 focus:ring-1 focus:ring-primary">
          <option>Last 7 Days</option>
          <option>Last 30 Days</option>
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
      ) : dataPoints.length === 0 ? (
        <EmptyState
          icon="manage_search"
          title="No scan history yet"
          description="Run a scan to establish baseline coverage and populate the activity trend."
          actionLabel="Start Scan"
          onAction={() => navigate('/scans')}
        />
      ) : (
      <div className="h-48 w-full relative">
        <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 150">
          <path d={linePath} fill="none" stroke="#137fec" strokeLinecap="round" strokeWidth="4" className="transition-all duration-1000 ease-in-out" />
          <path d={fillPath} fill="url(#blue-gradient)" opacity="0.1" className="transition-all duration-1000 ease-in-out" />
          <defs>
            <linearGradient id="blue-gradient" x1="0%" x2="0%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="#137fec" />
              <stop offset="100%" stopColor="#137fec" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
        <div className="flex justify-between mt-4">
          {labels.map((label, index) => (
            <span key={index} className="text-[10px] text-slate-400 font-bold uppercase">{label}</span>
          ))}
        </div>
      </div>
      )}
    </div>
  );
};

export default ActivityChart;
