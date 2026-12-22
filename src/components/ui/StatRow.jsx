import React from 'react';
import SeverityMark from './SeverityMark';

// One quiet row of figures. A severity marker appears only when the figure is
// about severity, so colour keeps its meaning.
const StatRow = ({ items }) => (
  <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800 lg:grid-cols-4">
    {items.map(({ label, value, severity }) => (
      <div key={label} className="min-w-0 bg-white dark:bg-slate-900 px-5 py-4">
        <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
        <dd className={`mt-1 flex items-center gap-2.5 font-medium text-slate-900 dark:text-white tabular-nums ${String(value).length > 12 ? 'text-base leading-8' : 'text-2xl'}`}>
          {severity && <SeverityMark severity={severity} />}
          <span className="min-w-0 break-words">{value}</span>
        </dd>
      </div>
    ))}
  </dl>
);

export default StatRow;
