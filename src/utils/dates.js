const parse = (value) => {
  const date = new Date(value || NaN);
  return Number.isNaN(date.getTime()) ? null : date;
};
const maker = (options) => {
  const formatter = new Intl.DateTimeFormat('en-US', options);
  return (value) => {
    const date = parse(value);
    return date ? formatter.format(date) : 'Unknown';
  };
};

export const DAY_MS = 86400000;
export const clock = maker({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const shortDate = maker({ month: 'short', day: 'numeric', year: 'numeric' });
export const longDate = maker({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
export const monthShort = maker({ month: 'short' });
export const weekdayName = maker({ weekday: 'long' });

export const startOfDay = (value) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

/** Local calendar day as yyyy-mm-dd. */
export const dayKey = (value) => {
  const date = parse(value);
  if (!date) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export const addDays = (value, days) => {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
};

/** Whole calendar days from a to b, unaffected by clock changes. */
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS);

export const duration = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Unknown';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
};
