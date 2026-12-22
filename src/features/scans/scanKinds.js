// What a scan sets out to learn. Older records use the short names.
const DEVICES = new Set(['Quick Scan (Ping Sweep)', 'Full Discovery Scan', 'Scheduled Scan', 'Quick Scan']);
const PORTS = new Set(['Full Scan (Ports & OS)', 'Deep Discovery (Aggressive)', 'Port Scan', 'Full Scan']);

export const SCAN_KINDS = [
  { id: 'discovery', label: 'Devices', icon: 'radar', about: 'Which devices are on the network' },
  { id: 'ports', label: 'Ports', icon: 'lan', about: 'Which ports those devices leave open' },
  { id: 'vulnerability', label: 'Weaknesses', icon: 'bug_report', about: 'What is wrong with those services' },
];
export const kindOf = (scan) => (DEVICES.has(scan.scan_type) ? 'discovery' : PORTS.has(scan.scan_type) ? 'ports' : 'vulnerability');
export const isActive = (scan) => scan.status === 'Running' || scan.status === 'Pending';

export const secondsOf = (scan) => {
  if (typeof scan.duration_seconds === 'number' && scan.duration_seconds >= 0) return scan.duration_seconds;
  if (scan.started_at && scan.ended_at) return Math.max(0, (new Date(scan.ended_at) - new Date(scan.started_at)) / 1000);
  return null;
};

const count = (value, one, many) => ({ value, text: `${value} ${value === 1 ? one : many}` });
const portsOf = (scan) => (scan.devices || []).reduce((sum, device) => sum + (device.open_ports?.length || 0), 0);
export const resultOf = (scan) => {
  const kind = kindOf(scan);
  const devices = count(scan.devices?.length || 0, 'device', 'devices');
  const ports = count(portsOf(scan), 'open port', 'open ports');
  const findings = count(scan.vulnerability_count || 0, 'finding', 'findings');
  // Older records do not always hold what their kind suggests, so show what is there.
  const [main, ...rest] = { discovery: [devices, findings], ports: [ports, findings, devices], vulnerability: [findings] }[kind];
  return main.value ? main : rest.find(({ value }) => value) || main;
};

/** Default scan type as Settings stores it, and the scan it stands for. */
export const DEFAULT_SCANS = { Quick: 'Quick Scan (Ping Sweep)', Full: 'Full Discovery Scan', Deep: 'Deep Discovery (Aggressive)' };
