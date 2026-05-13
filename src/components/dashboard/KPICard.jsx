import React from 'react';

const KPICard = ({ title, value, icon, iconColor, trend, state, progress = 0, accent = 'border-l-primary', loading = false }) => {
  const clampedProgress = Math.max(0, Math.min(100, progress));

  return (
    <div className={`bg-white dark:bg-slate-800/50 p-5 rounded-lg border border-slate-200 dark:border-slate-700 border-l-4 ${loading ? 'border-l-slate-300 dark:border-l-slate-600' : accent} shadow-sm`}>
      <div className="flex justify-between items-start mb-4">
        <div>
          <p className="text-slate-500 dark:text-slate-400 text-xs font-black uppercase tracking-wider">
            {title}
          </p>
          {state && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500 font-semibold mt-1 uppercase tracking-wider">
              {state}
            </p>
          )}
        </div>
        <span className={`material-symbols-outlined ${loading ? 'text-slate-400 dark:text-slate-500' : iconColor} text-[24px]`}>
          {loading ? 'pending' : icon}
        </span>
      </div>
      <p className="text-slate-900 dark:text-white text-2xl font-bold leading-tight flex items-center gap-2">
        {value}
        {title === 'Network Status' && (
          <span className="inline-block size-2 rounded-full bg-green-500 animate-pulse"></span>
        )}
      </p>
      <div className="mt-4 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
        <div
          className={`h-full transition-all duration-700 ${loading ? 'w-1/3 animate-pulse bg-slate-300 dark:bg-slate-600' : clampedProgress < 50 ? 'bg-red-500' : clampedProgress < 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
          style={loading ? undefined : { width: `${clampedProgress}%` }}
        />
      </div>
      <p className={`${trend.color} text-sm font-medium mt-1 flex items-center gap-1`}>
        <span className="material-symbols-outlined text-xs">{trend.icon}</span>
        {trend.value}
      </p>
    </div>
  );
};

export default KPICard;
