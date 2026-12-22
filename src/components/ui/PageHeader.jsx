import React from 'react';

const PageHeader = ({ title, description, children }) => (
  <header className="flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      <h1 className="text-2xl sm:text-[28px] font-semibold leading-tight tracking-tight text-slate-900 dark:text-white">{title}</h1>
      {description && <p className="mt-1.5 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{description}</p>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </header>
);

export default PageHeader;
