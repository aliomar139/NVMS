import React from 'react';

const KPICard = ({ title, value, icon, iconColor, trend }) => {
  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
      <div className="flex justify-between items-start mb-4">
        <p className="text-slate-500 dark:text-slate-400 text-sm font-semibold uppercase tracking-wider">
          {title}
        </p>
        <span className={`material-symbols-outlined ${iconColor}`}>{icon}</span>
      </div>
      <p className="text-slate-900 dark:text-white text-2xl font-bold leading-tight flex items-center gap-2">
        {value}
        {title === 'Network Status' && (
          <span className="inline-block size-2 rounded-full bg-green-500 animate-pulse"></span>
        )}
      </p>
      <p className={`${trend.color} text-sm font-medium mt-1 flex items-center gap-1`}>
        <span className="material-symbols-outlined text-xs">{trend.icon}</span>
        {trend.value}
      </p>
    </div>
  );
};

export default KPICard;
