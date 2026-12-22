import React from 'react';

// One marker for severity everywhere: fill = severity, always next to text.
const FILL = {
  critical: 'bg-severity-critical',
  high: 'bg-severity-high',
  medium: 'bg-severity-medium',
  low: 'bg-severity-low',
  info: 'bg-severity-low',
};

export const SEVERITIES = ['critical', 'high', 'medium', 'low'];

const SeverityMark = ({ severity, className = '', style }) => (
  <span
    aria-hidden="true"
    style={style}
    className={`inline-block h-2.5 w-2.5 shrink-0 rounded-sm ${FILL[String(severity || '').toLowerCase()] || 'bg-slate-300 dark:bg-slate-600'} ${className}`}
  />
);

export default SeverityMark;
