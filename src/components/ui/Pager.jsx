import React from 'react';

const buildPageList = (current, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('gap-left');
  for (let i = left; i <= right; i += 1) pages.push(i);
  if (right < total - 1) pages.push('gap-right');
  pages.push(total);
  return pages;
};

const STEP = 'flex h-10 min-w-10 items-center justify-center rounded-lg px-2 text-sm tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-40';
const QUIET = 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800';

const Pager = ({ page, pageSize, total, noun, onPage }) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (!total) return null;
  return (
    <nav aria-label="Pages" className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-5 py-3 sm:flex-row sm:px-6">
      <p className="text-sm tabular-nums text-slate-500 dark:text-slate-400">{(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total} {noun}</p>
      {pages > 1 && (
        <div className="flex items-center">
          <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)} className={`${STEP} ${QUIET}`}><span className="material-symbols-outlined text-[20px]">chevron_left</span></button>
          {buildPageList(page, pages).map((item) => (typeof item === 'string'
            ? <span key={item} className="w-6 text-center text-sm text-slate-500 dark:text-slate-400">…</span>
            : <button key={item} type="button" aria-current={item === page ? 'page' : undefined} onClick={() => onPage(item)} className={`${STEP} ${item === page ? 'bg-slate-900 dark:bg-white font-medium text-white dark:text-slate-900' : QUIET}`}>{item}</button>))}
          <button type="button" aria-label="Next page" disabled={page === pages} onClick={() => onPage(page + 1)} className={`${STEP} ${QUIET}`}><span className="material-symbols-outlined text-[20px]">chevron_right</span></button>
        </div>
      )}
    </nav>
  );
};

export default Pager;
