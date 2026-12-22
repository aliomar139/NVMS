// What each scan does, and which open ports it will send requests to.
// The port rules mirror the target builders in server/routes/api.js.
const WEB_PORTS = [80, 443, 8080, 8580, 8443, 8000, 8888, 3000, 3001, 5000];
export const LAB_PORTS = { dvwa: 8580, juice: 3001 };

export const ENGINES = [
  { id: 'nuclei', label: 'Nuclei', icon: 'travel_explore', text: 'Compares services with a library of known weaknesses. Works on web and network ports.' },
  { id: 'web', label: 'ZAP + ffuf', icon: 'account_tree', text: 'Walks through a web application page by page and tests what it finds. Web ports only.' },
];

// serverName is the scan type the API expects, so it must not be reworded.
export const PROFILES = {
  nuclei: [
    { id: 'quick', serverName: 'Smart Quick Scan', label: 'Quick scan', text: 'The most relevant checks for the ports that are open.', web: true, net: true },
    { id: 'web', serverName: 'Web Validation', label: 'Web validation', text: 'Web checks only: exposed files, settings, known flaws.', web: true },
    { id: 'network', serverName: 'Network Services', label: 'Network services', text: 'SSH, file sharing, databases and other non-web services.', net: true },
    { id: 'exposures', serverName: 'Exposure Review', label: 'Exposure review', text: 'Admin panels, dashboards and default logins left open.', web: true, net: true },
    { id: 'cve', serverName: 'CVE Detection', label: 'CVE detection', text: 'Published vulnerabilities, matched by version and behavior.', web: true, net: true },
    { id: 'full', serverName: 'Deep Validation', label: 'Deep validation', text: 'Every check above in one run. The slowest, so pick few devices.', web: true, net: true },
    { id: 'dvwa', serverName: 'DVWA Vulnerability Scan', label: 'DVWA lab', text: 'Tuned for the DVWA practice app on port 8580.', lab: LAB_PORTS.dvwa },
    { id: 'juice', serverName: 'Juice Shop Vulnerability Scan', label: 'Juice Shop lab', text: 'Tuned for the Juice Shop practice app on port 3001.', lab: LAB_PORTS.juice },
  ],
  web: [
    { id: 'webquick', serverName: 'Quick Web Check', label: 'Quick web check', text: 'A short crawl with ZAP. It reads pages and attacks nothing.', web: true },
    { id: 'passive', serverName: 'Passive Web Review', label: 'Passive review', text: 'A longer ZAP crawl that reviews headers, cookies and leaks.', web: true },
    { id: 'active', serverName: 'Active Web Scan', label: 'Active scan', text: 'ZAP crawls, then sends real attacks. Only use it with permission.', web: true },
    { id: 'webfull', serverName: 'Full Web Assessment', label: 'Full assessment', text: 'ffuf looks for hidden paths, then ZAP crawls and attacks.', web: true },
    { id: 'content', serverName: 'Content Discovery', label: 'Content discovery', text: 'ffuf only: guesses hidden paths on one of the lab apps.', only: 'lab' },
    { id: 'weblab', serverName: 'Lab Web Assessment', label: 'Juice Shop lab', text: 'ffuf and an active ZAP scan on Juice Shop, port 3001.', only: LAB_PORTS.juice },
  ],
};

export const profileOf = (engine, id) => PROFILES[engine].find((item) => item.id === id) || null;
export const DEFAULT_PROFILE = { nuclei: 'quick', web: 'webfull' };

const isWeb = (engine, { port, service }) => WEB_PORTS.includes(port)
  || (engine === 'web' ? /^(http|https|http-proxy)$/i.test(service) : service === 'http');

/** The host:port pairs a scan of this device would touch. */
export const targetsOf = (device, engine, profile, labApp = 'dvwa') => {
  if (!device || !profile) return [];
  const at = (port, web, service) => {
    const scheme = engine === 'web' && ([443, 8443].includes(port) || /^https$/i.test(service)) ? 'https' : 'http';
    return { port, address: `${web ? `${scheme}://` : ''}${device.ip}:${port}` };
  };
  if (profile.lab) return [at(profile.lab, true)];
  const only = profile.only === 'lab' ? LAB_PORTS[labApp] : profile.only;
  return device.ports.flatMap((entry) => {
    const web = isWeb(engine, entry);
    if (only && entry.port !== only) return [];
    if (only) return web ? [at(entry.port, true, entry.service)] : [];
    return (web ? profile.web : profile.net) ? [at(entry.port, web, entry.service)] : [];
  });
};
