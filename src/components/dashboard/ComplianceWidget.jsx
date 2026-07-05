import React, { useState, useEffect } from 'react';

const ComplianceWidget = ({ refreshKey = 0 }) => {
  const [data, setData] = useState({ score: 100, compliantDevices: 0, nonCompliantDevices: 0, totalDevices: 0 });
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);

  useEffect(() => {
    if (!hasLoaded) setLoading(true);
    fetch('http://localhost:5000/api/data/dashboard/compliance')
      .then(res => {
        if (!res.ok) throw new Error('Failed to load compliance score');
        return res.json();
      })
      .then(result => {
        setData(result);
        setHasLoaded(true);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to fetch compliance score', err);
        setHasLoaded(true);
        setLoading(false);
      });
  }, [refreshKey]);

  let colorClass = 'text-emerald-500';
  let bgClass = 'bg-emerald-500';
  let label = 'Excellent';

  if (loading) {
    colorClass = 'text-slate-400 dark:text-slate-500';
    bgClass = 'bg-slate-300 dark:bg-slate-600';
    label = 'Calculating';
  }
  
  if (!loading && data.score < 90) { colorClass = 'text-amber-500'; bgClass = 'bg-amber-500'; label = 'Warning'; }
  if (!loading && data.score < 70) { colorClass = 'text-red-500'; bgClass = 'bg-red-500'; label = 'Critical'; }

  const dashArray = 283; // 2 * pi * 45 (radius)
  const dashOffset = loading ? dashArray : dashArray - (dashArray * data.score) / 100;

  return (
    <div className="bg-white dark:bg-slate-800/50 rounded-xl p-6 shadow-sm border border-slate-200 dark:border-slate-700/60 flex flex-col justify-between h-full relative overflow-hidden group">
      
      {/* Background decoration */}
      <div className={`absolute -right-10 -top-10 w-40 h-40 rounded-full opacity-10 blur-2xl transition-colors duration-500 ${bgClass}`}></div>
      
      <div className="flex items-center justify-between mb-4 relative z-10">
        <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <span className={`material-symbols-outlined ${colorClass}`}>{loading ? 'pending' : 'policy'}</span>
          Policy Compliance
        </h3>
      </div>
      
      <div className="flex-1 flex items-center justify-center relative z-10 my-4">
        {/* SVG Circular Gauge */}
        <div className="relative size-32">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            {/* Background Circle */}
            <circle
              cx="50" cy="50" r="45"
              className="text-slate-100 dark:text-slate-700 stroke-current"
              strokeWidth="8" fill="none"
            />
            {/* Progress Circle */}
            <circle
              cx="50" cy="50" r="45"
              className={`${colorClass} stroke-current transition-all duration-1000 ease-out`}
              strokeWidth="8" fill="none"
              strokeLinecap="round"
              strokeDasharray={dashArray}
              strokeDashoffset={dashOffset}
            />
          </svg>
          
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-3xl font-bold ${colorClass}`}>
              {loading ? '--' : data.score}%
            </span>
          </div>
        </div>
      </div>
      
      <div className="relative z-10">
        <div className="flex items-center justify-between text-sm mb-2">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Network Grade</span>
          <span className={`font-bold uppercase tracking-wider text-xs ${colorClass} px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700`}>
            {loading ? 'CALCULATING' : label}
          </span>
        </div>
        <div className="w-full flex h-2 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-700/50">
           <div className="bg-emerald-500 h-full transition-all duration-1000" style={{ width: `${(data.compliantDevices / Math.max(1, data.totalDevices)) * 100}%` }}></div>
           <div className="bg-red-500 h-full transition-all duration-1000" style={{ width: `${(data.nonCompliantDevices / Math.max(1, data.totalDevices)) * 100}%` }}></div>
        </div>
        <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mt-2 font-medium">
          <span>{loading ? '--' : data.compliantDevices} Compliant</span>
          <span>{loading ? '--' : data.nonCompliantDevices} Violations</span>
        </div>
      </div>
    </div>
  );
};

export default ComplianceWidget;
