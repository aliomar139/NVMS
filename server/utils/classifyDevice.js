/**
 * classifyDevice.js
 * ------------------
 * Rule-based device classification for NVMS.
 * 
 * Uses a scoring system: each matching rule adds points to a category.
 * The category with the highest score wins. This avoids long if/else chains
 * and makes it easy to add or adjust rules later.
 * 
 * Categories: Workstation | Phone | Server | Network | IoT | Unknown
 */

// ─── Helper ────────────────────────────────────────────────────────────────────

/**
 * Check if a string contains any of the given keywords (case-insensitive).
 * @param {string} str - The string to check
 * @param {string[]} keywords - Keywords to look for
 * @returns {string|null} - The matched keyword, or null
 */
function matchesAny(str, keywords) {
  if (!str) return null;
  const lower = str.toLowerCase();
  return keywords.find(kw => lower.includes(kw)) || null;
}

// ─── Main Classifier ───────────────────────────────────────────────────────────

/**
 * Classify a device based on Nmap scan results using a score-based heuristic.
 *
 * @param {Object} info
 * @param {string} [info.hostname]       - Device hostname from Nmap
 * @param {string} [info.vendor]         - MAC vendor (from Nmap OUI lookup)
 * @param {string} [info.os]             - OS guess string
 * @param {number[]} [info.ports]        - Array of open port numbers
 * @param {string[]} [info.services]     - Array of service name strings
 * @param {string} [info.nmapDeviceType] - Nmap device type hint if present
 *
 * @returns {{ device_type: string, classification_reason: string, confidence: string }}
 */
function classifyDevice({ hostname = '', vendor = '', os = '', ports = [], services = [], nmapDeviceType = '' } = {}) {

  // Score buckets — higher score = stronger classification signal
  const scores = {
    Workstation: 0,
    Phone:       0,
    Server:      0,
    Network:     0,
    IoT:         0,
  };

  // Track the reasons that matched (for explanation)
  const reasons = [];

  // ── 1. Nmap Device Type Hint (strongest signal) ──────────────────────────────
  if (nmapDeviceType) {
    const dt = nmapDeviceType.toLowerCase();
    if (dt.includes('phone') || dt.includes('mobile'))      { scores.Phone += 10;       reasons.push('Nmap device type: phone'); }
    if (dt.includes('router') || dt.includes('switch') ||
        dt.includes('firewall') || dt.includes('bridge'))   { scores.Network += 10;     reasons.push('Nmap device type: network'); }
    if (dt.includes('printer'))                              { scores.IoT += 10;         reasons.push('Nmap device type: printer'); }
    if (dt.includes('server'))                              { scores.Server += 10;       reasons.push('Nmap device type: server'); }
    if (dt.includes('general purpose'))                     { scores.Workstation += 5;  reasons.push('Nmap device type: general purpose'); }
    if (dt.includes('media device') || dt.includes('webcam')
        || dt.includes('power') || dt.includes('camera'))   { scores.IoT += 10;         reasons.push('Nmap device type: IoT'); }
  }

  // ── 2. Hostname Rules ─────────────────────────────────────────────────────────
  const hostnameMatch = {
    Phone:       matchesAny(hostname, ['iphone', 'android', 'pixel', 'galaxy', 'mobile', 'phone', 'ipad']),
    Network:     matchesAny(hostname, ['router', 'gateway', 'gw', '-ap', 'switch', 'sw-', 'fw-', 'firewall', 'mikrotik', 'ubnt', 'tplink']),
    IoT:         matchesAny(hostname, ['cam', 'camera', 'iot', 'sensor', 'printer', 'epson', 'brother', 'tv', 'smart-', 'ring', 'nest', 'hue']),
    Server:      matchesAny(hostname, ['srv', 'server', 'db', 'nas', 'storage', 'dc-', 'ldap', 'mail', 'smtp', 'ftp']),
    Workstation: matchesAny(hostname, ['desktop', 'laptop', 'win-', 'mac-', 'pc-', 'workstation', 'ws-', 'imac', 'macbook']),
  };

  for (const [category, match] of Object.entries(hostnameMatch)) {
    if (match) {
      scores[category] += 4;
      reasons.push(`Hostname matches "${match}" → ${category}`);
    }
  }

  // ── 3. MAC Vendor Rules ───────────────────────────────────────────────────────
  const vendorMatch = {
    Phone:       matchesAny(vendor, ['samsung', 'xiaomi', 'huawei', 'oneplus', 'google', 'apple', 'oppo', 'vivo', 'motorola']),
    Network:     matchesAny(vendor, ['cisco', 'mikrotik', 'ubiquiti', 'juniper', 'tp-link', 'netgear', 'd-link', 'zyxel', 'fortinet', 'aruba', 'meraki']),
    IoT:         matchesAny(vendor, ['hikvision', 'dahua', 'wyze', 'ring', 'epson', 'brother', 'canon', 'samsung smartthings', 'philips', 'shelly']),
    Server:      matchesAny(vendor, ['supermicro', 'dell', 'hewlett packard enterprise', 'hpe', 'ibm']),
    Workstation: matchesAny(vendor, ['dell', 'lenovo', 'hp inc', 'acer', 'asus', 'microsoft', 'intel', 'giga-byte', 'gigabyte']),
  };

  for (const [category, match] of Object.entries(vendorMatch)) {
    if (match) {
      scores[category] += 5;
      reasons.push(`Vendor "${vendor}" matches → ${category}`);
    }
  }

  // ── 4. Operating System Rules ─────────────────────────────────────────────────
  const osMatch = {
    Phone:       matchesAny(os, ['android', 'ios', 'iphone os', 'watchos']),
    Network:     matchesAny(os, ['routeros', 'openwrt', 'pfsense', 'cisco ios', 'junos', 'airos', 'vyos']),
    IoT:         matchesAny(os, ['embedded', 'busybox', 'vxworks', 'rtos', 'uclinux']),
    Server:      matchesAny(os, ['windows server', 'ubuntu server', 'centos', 'debian', 'red hat', 'fedora server', 'freebsd', 'esxi', 'vmware']),
    Workstation: matchesAny(os, ['windows 10', 'windows 11', 'macos', 'mac os x', 'ubuntu', 'linux mint', 'windows 7', 'windows 8']),
  };

  for (const [category, match] of Object.entries(osMatch)) {
    if (match) {
      scores[category] += 5;
      reasons.push(`OS "${os}" matches → ${category}`);
    }
  }

  // ── 5. Open Port Rules ────────────────────────────────────────────────────────
  const portSets = {
    Server:      [22, 80, 443, 3306, 5432, 8080, 8580, 8443, 21, 25, 110, 143, 389, 636, 3389],
    Network:     [53, 67, 68, 161, 162, 830, 179], // DNS, DHCP, SNMP, NETCONF, BGP
    IoT:         [554, 1883, 8883, 9100, 5683, 502], // RTSP, MQTT, printer, CoAP, Modbus
    Workstation: [135, 139, 445, 5900, 3389], // Windows SMB/RDP/VNC
  };

  for (const [category, targetPorts] of Object.entries(portSets)) {
    const matched = ports.filter(p => targetPorts.includes(p));
    if (matched.length > 0) {
      scores[category] += matched.length * 2;
      reasons.push(`Ports ${matched.join(', ')} → ${category}`);
    }
  }

  // ── 6. Determine Winner ───────────────────────────────────────────────────────
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [topCategory, topScore] = sorted[0];
  const [, secondScore] = sorted[1] || [null, 0];

  // If no signal at all → Unknown
  if (topScore === 0) {
    return {
      device_type: 'Unknown',
      classification_reason: 'No matching classification signals found.',
      confidence: 'None',
    };
  }

  // Confidence: based on margin between top and second score
  const margin = topScore - secondScore;
  let confidence;
  if (margin >= 8)      confidence = 'High';
  else if (margin >= 4) confidence = 'Medium';
  else                  confidence = 'Low';

  return {
    device_type: topCategory,
    classification_reason: reasons.slice(0, 3).join('; '), // Top 3 reasons
    confidence,
  };
}

module.exports = { classifyDevice };
