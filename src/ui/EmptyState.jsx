import React from 'react';

const EmptyState = ({ icon = 'inbox', title, description, actionLabel, onAction, secondaryLabel, onSecondary }) => (
  <div className="flex flex-col items-center justify-center gap-4 px-6 py-14 text-center">
    <div className="size-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700">
      <span className="material-symbols-outlined text-3xl">{icon}</span>
    </div>
    <div className="max-w-md">
      <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
      {description && <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">{description}</p>}
    </div>
    {(actionLabel || secondaryLabel) && (
      <div className="flex flex-wrap items-center justify-center gap-2">
        {actionLabel && (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary/90"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            {actionLabel}
          </button>
        )}
        {secondaryLabel && (
          <button
            type="button"
            onClick={onSecondary}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
    )}
  </div>
);

export default EmptyState;
