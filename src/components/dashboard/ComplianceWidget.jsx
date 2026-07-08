import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const ComplianceWidget = ({ refreshKey = 0 }) => {
  const navigate = useNavigate();
  const [data, setData] = useState({ score: 100, compliantDevices: 0, nonCompliantDevices: 0, totalDevices: 0, activePolicies: 0, violations: [] });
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
        setData({ activePolicies: 0, violations: [], ...result });
        setHasLoaded(true);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to fetch compliance score', err);
        setHasLoaded(true);
        setLoading(false);
      });
  }, [refreshKey]);

  const noPolicies = !loading && (data.activePolicies || 0) === 0;

  let colorClass = 'text-emerald-500';
  let bgClass = 'bg-emerald-500';
  let label = 'Excellent';
  if (loading) { colorClass = 'text-slate-400 dark:text-slate-500'; bgClass = 'bg-slate-300 dark:bg-slate-600'; label = 'Calculating'; }
  if (!loading && data.score < 90) { colorClass = 'text-amber-500'; bgClass = 'bg-amber-500'; label = 'Warning'; }
  if (!loading && data.score < 70) { colorClass = 'text-red-500'; bgClass = 'bg-red-500'; label = 'Critical'; }

  const dashArray = 283; // 2 * pi * 45
  const dashOffset = loading ? dashArray : dashArray - (dashArray * data.score) / 100;

  const complianceRule = 'A device is compliant when it breaks no port policy — no port open that a "Closed" policy forbids, and no required "Open" port missing.';

  return (
    <div className="bg-white dark:bg-slate-800/50 rounded-xl p-6 shadow-sm border border-slate-200 dark:border-slate-700/60 flex flex-col h-full relative overflow-hidden">
      <div className={`absolute -right-10 -top-10 w-40 h-40 rounded-full opacity-10 blur-2xl transition-colors duration-500 ${bgClass}`}></div>

      <div className="flex items-center justify-between mb-1 relative z-10">
        <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <span className={`material-symbols-outlined ${colorClass}`}>{loading ? 'pending' : 'policy'}</span>
          Policy Compliance
        </h3>
        <span className="material-symbols-outlined text-[18px] text-slate-400 cursor-help" title={complianceRule}>info</span>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 relative z-10">Share of devices that obey every port policy</p>

      {noPolicies ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 relative z-10 py-6">
          <span className="material-symbols-outlined text-4xl text-slate-300 dark:text-slate-600">rule</span>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">No port policies defined</p>
          <p className="text-xs text-slate-400 max-w-[220px]">Compliance can't be measured until you define at least one port policy.</p>
          <button onClick={() => navigate('/policies')} className="text-xs font-bold text-primary hover:underline">Define policies →</button>
        </div>
      ) : (
      <>
      <div className="flex items-center justify-center relative z-10 mb-4">
        <div className="relative size-32">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="45" className="text-slate-100 dark:text-slate-700 stroke-current" strokeWidth="8" fill="none" />
            <circle
              cx="50" cy="50" r="45"
              className={`${colorClass} stroke-current transition-all duration-1000 ease-out`}
              strokeWidth="8" fill="none" strokeLinecap="round"
              strokeDasharray={dashArray} strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-3xl font-bold ${colorClass}`}>{loading ? '--' : data.score}%</span>
            <span className="text-[11px] font-semibold text-slate-400">
              {loading ? '' : `${data.compliantDevices}/${data.totalDevices} devices`}
            </span>
          </div>
        </div>
      </div>

      <div className="relative z-10">
        <div className="flex items-center justify-between text-sm mb-2">
          <span className="text-slate-500 dark:text-slate-400 font-medium">
            {loading ? 'Checking…' : `Checked against ${data.activePolicies} ${data.activePolicies === 1 ? 'policy' : 'policies'}`}
          </span>
          <span className={`font-bold uppercase tracking-wider text-xs ${colorClass} px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700`}>
            {loading ? 'CALCULATING' : label}
          </span>
        </div>

        <div className="w-full flex h-2 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-700/50">
           <div className="bg-emerald-500 h-full transition-all duration-1000" style={{ width: `${(data.compliantDevices / Math.max(1, data.totalDevices)) * 100}%` }}></div>
           <div className="bg-red-500 h-full transition-all duration-1000" style={{ width: `${(data.nonCompliantDevices / Math.max(1, data.totalDevices)) * 100}%` }}></div>
        </div>
        <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mt-2 font-medium">
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-500" />{loading ? '--' : data.compliantDevices} Compliant</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-red-500" />{loading ? '--' : data.nonCompliantDevices} Non-compliant</span>
        </div>

        {/* What's actually non-compliant, and why */}
        {!loading && (data.violations || []).length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Non-compliant devices</p>
            <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1 custom-scrollbar">
              {data.violations.map((v) => (
                <button
                  key={v.deviceId}
                  onClick={() => navigate(`/discovery/${v.deviceId}`, { state: { from: '/dashboard', fromLabel: 'Dashboard' } })}
                  className="w-full text-left flex items-start gap-2 p-2 rounded-lg bg-red-50/60 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 hover:border-red-300 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px] text-red-500 mt-0.5 shrink-0">gpp_bad</span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {v.ip}{v.hostname ? ` · ${v.hostname}` : ''}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {v.reasons[0]?.detail}{v.reasons.length > 1 ? ` (+${v.reasons.length - 1} more)` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {!loading && data.nonCompliantDevices === 0 && data.totalDevices > 0 && (
          <p className="mt-3 text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">verified</span>
            All devices comply with current policies
          </p>
        )}
      </div>
      </>
      )}
    </div>
  );
};

export default ComplianceWidget;
