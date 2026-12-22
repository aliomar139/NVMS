import React from 'react';

const Panel = ({ title, description, action, children, className = '', bodyClassName = 'px-6 pb-6' }) => (
  <section className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${className}`}>
    <header className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5 pb-4">
      <div className="min-w-0">
        <h2 className="text-base font-medium text-slate-900 dark:text-white">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {action}
    </header>
    <div className={`flex-1 ${bodyClassName}`}>{children}</div>
  </section>
);

export default Panel;
