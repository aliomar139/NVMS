import React from 'react';
import { useNavigate } from 'react-router-dom';

// Soft tint chip behind the icon, derived from the passed icon color so each
// KPI keeps its semantic color without a separate prop.
const CHIP_BG = {
  'text-green-500': 'bg-green-500/10',
  'text-emerald-500': 'bg-emerald-500/10',
  'text-red-500': 'bg-red-500/10',
  'text-amber-500': 'bg-amber-500/10',
  'text-primary': 'bg-primary/10',
  'text-slate-500': 'bg-slate-500/10'
};

const KPICard = ({ title, value, icon, iconColor, trend, state, progress = 0, loading = false, link, linkLabel, linkState }) => {
  const navigate = useNavigate();
  const clampedProgress = Math.max(0, Math.min(100, progress));
  const chipBg = loading ? 'bg-slate-500/10' : (CHIP_BG[iconColor] || 'bg-slate-500/10');

  return (
    <div className="group rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm p-5 transition-colors duration-150 hover:border-slate-300 dark:hover:border-slate-600">
      <div className="flex items-start justify-between gap-3">
        <span className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center ${chipBg}`}>
          <span className={`material-symbols-outlined text-[22px] ${loading ? 'text-slate-400 dark:text-slate-500' : iconColor}`}>
            {loading ? 'pending' : icon}
          </span>
        </span>
        <div className="flex items-center gap-2 pt-1">
          {state && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-semibold uppercase tracking-wider text-right">
              {state}
            </span>
          )}
          {link && (
            <button
              type="button"
              onClick={() => navigate(link, linkState ? { state: linkState } : undefined)}
              aria-label={linkLabel || `Open ${title}`}
              title={linkLabel || `Open ${title}`}
              className="shrink-0 flex items-center justify-center h-7 w-7 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-4">
        <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">{title}</p>
        <p className="text-slate-900 dark:text-white text-2xl font-bold leading-tight mt-1">
          {value}
        </p>
      </div>

      <div className="mt-4 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700/60 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${loading ? 'w-1/3 animate-pulse bg-slate-300 dark:bg-slate-600' : clampedProgress < 50 ? 'bg-red-500' : clampedProgress < 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
          style={loading ? undefined : { width: `${clampedProgress}%` }}
        />
      </div>

      <p className={`${trend.color} text-xs font-medium mt-2.5 flex items-center gap-1`}>
        <span className="material-symbols-outlined text-[14px]">{trend.icon}</span>
        {trend.value}
      </p>
    </div>
  );
};

export default KPICard;
