import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

/**
 * Contextual back link. When a page is reached via a navigation that passed
 * `state: { from, fromLabel }` (e.g. the dashboard arrows), this renders
 * "← Back to {fromLabel}" and returns there. Otherwise it falls back to the
 * provided fallbackTo/fallbackLabel, or renders nothing if no fallback is given.
 */
const BackLink = ({ fallbackTo, fallbackLabel, className = '' }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const to = location.state?.from || fallbackTo;
  const label = location.state?.fromLabel || fallbackLabel;
  if (!to) return null;

  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      className={`inline-flex items-center gap-2 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-primary transition-colors w-fit ${className}`}
    >
      <span className="material-symbols-outlined text-[18px]">arrow_back</span>
      Back to {label}
    </button>
  );
};

export default BackLink;
