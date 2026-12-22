const UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export const timeAgo = (value) => {
  const time = new Date(value || NaN).getTime();
  if (Number.isNaN(time)) return 'Unknown';
  const seconds = (time - Date.now()) / 1000;
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size);
  return unit ? format.format(Math.round(seconds / unit[1]), unit[0]) : 'Just now';
};
