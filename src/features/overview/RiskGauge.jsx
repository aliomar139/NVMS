import React from 'react';
import SeverityMark, { SEVERITIES } from '../../ui/SeverityMark';

const R = 80;
const ARC = Math.PI * R; // half circle
const TONE = { Critical: 'stroke-severity-critical', Elevated: 'stroke-severity-high', Stable: 'stroke-emerald-500' };
const FILL = { critical: 'bg-severity-critical', high: 'bg-severity-high', medium: 'bg-severity-medium', low: 'bg-severity-low' };
const LABEL = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
const HELP = 'Score from 0 to 100, higher is riskier. Critical findings count most, then high, medium and low. Each policy violation adds to it.';

/** Risk score as a dial, then what it is made of. */
const RiskGauge = ({ score, level, counts, violations, atRisk, deviceCount, onSeverity, onViolations, onAtRisk }) => {
  const known = score !== null;
  const total = SEVERITIES.reduce((sum, key) => sum + counts[key], 0);
  const row = 'flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors';
  const figure = (value) => `ml-auto font-mono ${known && value > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`;

  return (
    <div className="flex h-full flex-col p-6">
      <h2 className="text-base font-medium text-slate-900 dark:text-white">Current risk</h2>
      <div className="relative mx-auto mt-4 w-full max-w-56" title={HELP}>
        <svg viewBox="0 0 200 112" className="block w-full" role="img" aria-label={known ? `Risk score ${score} of 100, ${level}` : `Risk ${level}`}>
          <path d="M20 100 A80 80 0 0 1 180 100" fill="none" strokeWidth="12" strokeLinecap="round" className="stroke-slate-200 dark:stroke-slate-800" />
          {known && score > 0 && (
            <path
              d="M20 100 A80 80 0 0 1 180 100"
              fill="none"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${(score / 100) * ARC} ${ARC * 2}`}
              className={`gauge-sweep ${TONE[level] || 'stroke-slate-400'}`}
            />
          )}
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="text-5xl font-medium leading-none tabular-nums text-slate-900 dark:text-white">{known ? score : '–'}</p>
        </div>
      </div>
      <p className="mt-3 text-center text-sm text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-900 dark:text-white">{level}</span>{known && ', out of 100'}
      </p>

      <div className="mt-6 flex h-2 gap-0.5" aria-hidden="true">
        {known && total > 0
          ? SEVERITIES.filter((key) => counts[key] > 0).map((key) => (
            <span key={key} className={`rounded-sm ${FILL[key]}`} style={{ flexGrow: counts[key], flexBasis: 0 }} />
          ))
          : <span className="flex-1 rounded-sm bg-slate-200 dark:bg-slate-800" />}
      </div>
      <ul className="-mx-3 mt-2 grid grid-cols-2 lg:grid-cols-1">
        {SEVERITIES.map((key) => (
          <li key={key}>
            <button type="button" className={row} onClick={() => onSeverity(LABEL[key])}>
              <SeverityMark severity={key} />{LABEL[key]}
              <span className={figure(counts[key])}>{known ? counts[key] : '–'}</span>
            </button>
          </li>
        ))}
      </ul>
      <ul className="-mx-3 mt-2 grid border-t sm:grid-cols-2 lg:grid-cols-1 border-slate-200 dark:border-slate-800 pt-2">
        <li><button type="button" className={row} onClick={onAtRisk}>Devices at risk<span className={figure(atRisk)}>{known ? `${atRisk} of ${deviceCount}` : '–'}</span></button></li>
        <li><button type="button" className={row} onClick={onViolations}>Policy violations<span className={figure(violations)}>{known ? violations : '–'}</span></button></li>
      </ul>
    </div>
  );
};

export default RiskGauge;
