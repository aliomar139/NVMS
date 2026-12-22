import React from 'react';
import { isOpenFinding, severityOf } from '../../utils/risk';

const STEP = 0.5;
const BINS = 10 / STEP;
const MAX_MARKS = 40;
const FILL = { critical: 'bg-severity-critical', high: 'bg-severity-high', medium: 'bg-severity-medium', low: 'bg-severity-low', info: 'bg-slate-400 dark:bg-slate-500' };
const LINE = { critical: 'border-severity-critical', high: 'border-severity-high', medium: 'border-severity-medium', low: 'border-severity-low', info: 'border-slate-400 dark:border-slate-500' };
// CVSS v3 rating bands, in half-point columns.
const BANDS = [['Low', 'below 4', 8, 'bg-severity-low'], ['Medium', '4 to 6.9', 6, 'bg-severity-medium'], ['High', '7 to 8.9', 4, 'bg-severity-high'], ['Critical', '9 and up', 2, 'bg-severity-critical']];

export const scoreOf = (finding) => {
  const score = Number(finding.cvss_score);
  return finding.cvss_score == null || finding.cvss_score === '' || !Number.isFinite(score) || score <= 0 ? null : Math.min(10, score);
};
/** Column a finding stands in, or -1 when the scanner gave no score. */
export const binOf = (finding) => {
  const score = scoreOf(finding);
  return score === null ? -1 : Math.min(BINS - 1, Math.floor(score / STEP));
};
export const binLabel = (bin) => {
  if (bin === -1) return 'no score';
  const from = bin * STEP;
  return bin === BINS - 1 ? 'score 9.5 to 10' : `score ${from.toFixed(1)} to ${(from + STEP - 0.1).toFixed(1)}`;
};

const Column = ({ bin, items, active, dimmed, currentId, onPick }) => {
  const shown = items.slice(0, MAX_MARKS);
  const body = (
    <span className="flex min-h-[2.75rem] w-full flex-wrap-reverse content-start justify-center gap-[3px]">
      {items.length > MAX_MARKS && <span className="order-last w-full text-center text-xs tabular-nums text-slate-600 dark:text-slate-300">+{items.length - MAX_MARKS}</span>}
      {shown.map((item) => {
        const level = severityOf(item);
        return <span key={item._id} aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm sm:h-4 sm:w-4 ${isOpenFinding(item) ? FILL[level] : `border-2 ${LINE[level]}`} ${item._id === currentId ? 'outline outline-2 outline-offset-1 outline-slate-900 dark:outline-white' : ''}`} />;
      })}
    </span>
  );
  if (!items.length) return <span className="flex h-full items-end px-px pb-1.5">{body}</span>;
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`${items.length} ${items.length === 1 ? 'finding' : 'findings'}, ${binLabel(bin)}`}
      title={`${items.length} with ${binLabel(bin)}`}
      onClick={() => onPick(active ? null : bin)}
      className={`flex h-full w-full items-end rounded-t-md px-px pb-1.5 pt-2 transition-[background-color,opacity] ${active ? 'bg-slate-200 dark:bg-slate-700' : 'hover:bg-slate-100 dark:hover:bg-slate-800'} ${dimmed ? 'opacity-40' : ''}`}
    >
      {body}
    </button>
  );
};

/** Every finding stands at its CVSS score, so the weight of the problem shows at once. */
const ScoreScale = ({ findings, bin, currentId, onBin }) => {
  const columns = Array.from({ length: BINS }, () => []);
  const unscored = [];
  [...findings].sort((a, b) => isOpenFinding(b) - isOpenFinding(a)).forEach((item) => {
    const index = binOf(item);
    (index === -1 ? unscored : columns[index]).push(item);
  });
  const column = (index, items) => <Column bin={index} items={items} active={bin === index} dimmed={bin !== null && bin !== index} currentId={currentId} onPick={onBin} />;

  return (
    <div className="flex items-end gap-4 sm:gap-6">
      <div className="min-w-0 flex-1">
        <div className="grid min-h-[5rem] grid-cols-[repeat(20,minmax(0,1fr))] items-stretch">
          {columns.map((items, index) => <React.Fragment key={index}>{column(index, items)}</React.Fragment>)}
        </div>
        <div aria-hidden="true" className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-x-0">
          {BANDS.map(([label, range, span, fill]) => (
            <div key={label} className="pr-0.5 last:pr-0 last:text-right sm:last:text-left" style={{ gridColumn: `span ${span}` }}>
              <span className={`block h-1.5 ${fill}`} />
              <span className="mt-2 flex text-xs font-medium text-slate-900 dark:text-white sm:text-sm [div:last-child>&]:justify-end sm:[div:last-child>&]:justify-start">{label}</span>
              <span className="hidden text-xs text-slate-600 dark:text-slate-300 sm:block">{range}</span>
            </div>
          ))}
        </div>
      </div>
      {unscored.length > 0 && (
        <div className="w-14 shrink-0 sm:w-20">
          <div className="min-h-[5rem] flex flex-col justify-end">{column(-1, unscored)}</div>
          <span aria-hidden="true" className="block h-1.5 bg-slate-300 dark:bg-slate-600" />
          <span aria-hidden="true" className="mt-2 block text-xs font-medium text-slate-900 dark:text-white sm:text-sm">No score</span>
          <span aria-hidden="true" className="hidden text-xs text-slate-600 dark:text-slate-300 sm:block">not rated</span>
        </div>
      )}
    </div>
  );
};

export default ScoreScale;
