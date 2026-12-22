// Which ports count as web, and the web assessment profiles.
const WEB_SCAN_PORTS = [80, 443, 8080, 8580, 8443, 8000, 8888, 3000, 3001, 5000];

function isWebPort(port, service) {
  const portNum = parseInt(port, 10);
  return WEB_SCAN_PORTS.includes(portNum) || /^(http|https|http-proxy)$/i.test(service || '');
}

function buildWebTargetUrl(ip, port, service) {
  const portNum = parseInt(port, 10);
  const proto = portNum === 443 || portNum === 8443 || /^https$/i.test(service || '') ? 'https' : 'http';
  return `${proto}://${ip}:${portNum}`;
}

function parseTargetPort(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.port) return parseInt(parsed.port, 10);
    return parsed.protocol === 'https:' ? 443 : 80;
  } catch (err) {
    return null;
  }
}

// Selectable lab targets for the ffuf-only Content Discovery profile. The UI
// switch sends one of these keys; the backend maps it to the container's port.
const FFUF_LAB_TARGETS = {
  dvwa: { port: 8580, label: 'DVWA (port 8580)' },
  juice: { port: 3001, label: 'OWASP Juice Shop (port 3001)' }
};

const WEB_ASSESSMENT_PROFILES = {
  'Quick Web Check': {
    profile: 'ZAP Quick Spider + Passive Alerts',
    ffuf: false,
    zapAccess: true,
    zapSpider: true,
    zapActive: false,
    includeFfufFindings: false,
    urlLimit: 15,
    spiderChildren: 5
  },
  'Content Discovery': {
    profile: 'ffuf Content Discovery',
    ffuf: true,
    zapAccess: false,
    zapSpider: false,
    zapActive: false,
    includeFfufFindings: true,
    urlLimit: 0,
    spiderChildren: 0,
    // ffuf-only discovery is tuned for DVWA (a classic multi-page app that
    // returns real 200/301/403 responses per path). SPAs like Juice Shop
    // answer 200 for every route, so restricting to DVWA's port keeps ffuf
    // returning meaningful hits instead of noise or nothing.
    restrictPorts: [8580],
    restrictLabel: 'DVWA (port 8580)'
  },
  'Passive Web Review': {
    profile: 'ZAP Spider + Passive Alerts',
    ffuf: false,
    zapAccess: true,
    zapSpider: true,
    zapActive: false,
    includeFfufFindings: false,
    urlLimit: 25,
    spiderChildren: 10
  },
  'Active Web Scan': {
    profile: 'ZAP Spider + Active Scan',
    ffuf: false,
    zapAccess: true,
    zapSpider: true,
    zapActive: true,
    includeFfufFindings: false,
    urlLimit: 25,
    spiderChildren: 10
  },
  'Lab Web Assessment': {
    profile: 'ffuf + ZAP Lab Active Scan',
    ffuf: true,
    zapAccess: true,
    zapSpider: true,
    zapActive: true,
    includeFfufFindings: true,
    urlLimit: 35,
    spiderChildren: 12,
    // The combined ffuf + ZAP lab demo targets OWASP Juice Shop only.
    restrictPorts: [3001],
    restrictLabel: 'OWASP Juice Shop (port 3001)'
  },
  'Full Web Assessment': {
    profile: 'ffuf Discovery + OWASP ZAP Active Scan',
    ffuf: true,
    zapAccess: true,
    zapSpider: true,
    zapActive: true,
    includeFfufFindings: true,
    urlLimit: 80,
    spiderChildren: 20
  }
};

module.exports = { WEB_ASSESSMENT_PROFILES, FFUF_LAB_TARGETS, isWebPort, buildWebTargetUrl, parseTargetPort };
