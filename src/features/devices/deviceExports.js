import { levelName } from '../../lib/risk';

const RULE = '='.repeat(49);
const status = (device) => (device.online ? 'Online' : 'Offline');
const seen = (device) => (device.lastSeen ? new Date(device.lastSeen).toLocaleString() : 'Unknown');
const oneLine = (finding) => String(finding.description || finding.title || 'No description').replace(/\s+/g, ' ').slice(0, 80);

/** Plain-text report. Each device carries its findings in `vulnerabilities`. */
export const deviceReport = (devices) => [
  '=== CYBERGUARD DEVICE DISCOVERY REPORT ===',
  `Generated: ${new Date().toLocaleString()}`,
  `Devices: ${devices.length}`,
  ...devices.flatMap((device, index) => [
    '',
    RULE,
    `DEVICE [${index + 1}/${devices.length}]: ${device.name}`,
    RULE,
    `Status: ${status(device)}`,
    `Risk level: ${levelName(device.risk)}`,
    `Last seen: ${seen(device)}`,
    `IP address: ${device.ip}`,
    `MAC address: ${device.mac}`,
    `Device type: ${device.type}`,
    `Operating system: ${device.os}`,
    '',
    '--- OPEN PORTS AND SERVICES ---',
    ...(device.openPorts.length
      ? ['Port\tProtocol\tService\tVersion\tState', ...device.openPorts.map((port) => [port.port, port.protocol, port.service, port.version || '-', port.state].join('\t'))]
      : ['No open ports recorded.']),
    '',
    '--- FINDINGS ---',
    ...(device.vulnerabilities.length
      ? ['ID | Severity | Status | Description', ...device.vulnerabilities.map((finding) => [finding.cve_id || 'No CVE', finding.severity_level || 'Unknown', finding.status || 'Open', oneLine(finding)].join(' | '))]
      : ['No vulnerabilities detected.']),
  ]),
  '',
].join('\n');

export const deviceSheets = (devices) => [
  {
    name: 'Devices',
    rows: devices.map((device) => ({
      'Device Name': device.name, 'IP Address': device.ip, 'MAC Address': device.mac, 'Device Type': device.type, OS: device.os,
      Status: status(device), 'Risk Level': levelName(device.risk), 'Last Seen': seen(device), 'Total Open Ports': device.openPorts.length,
    })),
  },
  {
    name: 'Open Ports',
    rows: devices.flatMap((device) => device.openPorts.map((port) => ({
      'Device Name': device.name, 'IP Address': device.ip, Port: port.port, Protocol: port.protocol, Service: port.service, Version: port.version || '', State: port.state,
    }))),
  },
];
