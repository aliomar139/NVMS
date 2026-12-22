// Shared by the map, the list and the inspector.
export const SOLID = {
  critical: 'bg-severity-critical border-severity-critical text-white',
  high: 'bg-severity-high border-severity-high text-slate-950',
  medium: 'bg-severity-medium border-severity-medium text-slate-950',
  low: 'bg-severity-low border-severity-low text-slate-950',
  none: 'bg-slate-100 dark:bg-slate-700 border-slate-300 dark:border-slate-500 text-slate-700 dark:text-slate-100',
};
export const OUTLINE = {
  critical: 'border-severity-critical text-slate-700 dark:text-slate-200',
  high: 'border-severity-high text-slate-700 dark:text-slate-200',
  medium: 'border-severity-medium text-slate-700 dark:text-slate-200',
  low: 'border-severity-low text-slate-700 dark:text-slate-200',
  none: 'border-dashed border-slate-400 dark:border-slate-500 text-slate-600 dark:text-slate-400',
};
export const LABEL = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', none: 'No open findings' };
export const RANK = { critical: 4, high: 3, medium: 2, low: 1, none: 0 };

export const isOnline = (device) => (device.status || '').toLowerCase() === 'online';

const splitIp = (ip) => {
  const parts = String(ip || '').split('.');
  if (parts.length !== 4) return { subnet: 'Other addresses', host: '?', order: 0 };
  return { subnet: `${parts.slice(0, 3).join('.')}.0/24`, host: parts[3], order: Number(parts[3]) || 0 };
};

/** Devices grouped by /24. `risk` maps device id -> { severity, count }. */
export const groupBySubnet = (devices, risk) => {
  const groups = new Map();
  devices.forEach((device) => {
    const { subnet, host, order } = splitIp(device.ip_address);
    const entry = risk[String(device._id)];
    if (!groups.has(subnet)) groups.set(subnet, []);
    groups.get(subnet).push({ device, host, order, severity: entry?.severity || 'none', count: entry?.count || 0 });
  });
  return [...groups.entries()]
    .map(([subnet, nodes]) => ({ subnet, nodes: nodes.sort((a, b) => a.order - b.order) }))
    .sort((a, b) => a.subnet.localeCompare(b.subnet, undefined, { numeric: true }));
};

export const describe = ({ device, severity, count }) => {
  const finding = count ? `${count} open ${count === 1 ? 'finding' : 'findings'}, worst is ${LABEL[severity].toLowerCase()}` : 'no open findings';
  return `${device.hostname || 'Unknown host'}, ${device.ip_address}, ${isOnline(device) ? 'online' : 'offline'}, ${finding}`;
};
