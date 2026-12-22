// Scans record the OS or hardware vendor but not what kind of device it is, so
// the type is only stated when the OS makes it clear.
export const deviceTypeFromOs = (os) => {
  const value = String(os || '').toLowerCase();
  if (/cisco|pfsense|mikrotik|ubiquiti|fortinet|juniper/.test(value)) return 'Network';
  if (/server|ubuntu|debian|centos|red hat|rhel/.test(value)) return 'Server';
  if (/windows|macos|mac os/.test(value)) return 'Workstation';
  return 'Unknown';
};
