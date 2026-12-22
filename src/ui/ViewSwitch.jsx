import React from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON } from './controls';

/** Which part of a page is open, kept in the address so a reload, a link and Back all land on it. */
export const useView = (allowed, fallback = allowed[0]) => {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const asked = params.get('view');
  const view = allowed.includes(asked) ? asked : fallback;
  const setView = (next) => setParams((now) => {
    const copy = new URLSearchParams(now);
    copy.set('view', next);
    return copy;
  }, { replace: true, state });
  return [view, setView];
};

const ViewSwitch = ({ label, value, options, onChange }) => (
  <div role="group" aria-label={label} className="flex w-fit max-w-full overflow-x-auto rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
    {options.map(([id, text, count]) => (
      <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`${SEGMENT} shrink-0 whitespace-nowrap ${value === id ? SEGMENT_ON : SEGMENT_OFF}`}>{text}{count != null && <span className="ml-1.5 font-normal tabular-nums text-slate-500 dark:text-slate-400">{count}</span>}</button>
    ))}
  </div>
);

export default ViewSwitch;
