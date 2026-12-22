// Sample data for a small office: four networks, eight weeks of scans.
// Everything is made up except the CVEs, which are real and published. Dates
// are counted back from "now", so the data never looks old. Findings use the
// titles and fields the scanners' own code in server/scanners/ writes.
const { Types: { ObjectId } } = require('mongoose');
const { classifyDevice } = require('../utils/classifyDevice');
const { isBlockingPolicy, policyMatchesPort } = require('../../shared/policyRules.js');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const USERS = {
  admin: { name: 'Admin User', email: 'admin@cyberguard.com', password: 'adminpassword123', role: 'admin' },
  analyst: { name: 'Security Analyst', email: 'analyst@cyberguard.com', password: 'analystpassword123', role: 'analyst' },
  user: { name: 'Standard User', email: 'user@cyberguard.com', password: 'userpassword123', role: 'user' },
};

const SERVICES = {
  21: 'ftp', 22: 'ssh', 23: 'telnet', 53: 'domain', 80: 'http', 139: 'netbios-ssn', 443: 'https', 445: 'microsoft-ds', 554: 'rtsp', 631: 'ipp',
  1883: 'mqtt', 3000: 'http', 3306: 'mysql', 3389: 'ms-wbt-server', 5432: 'postgresql', 5900: 'vnc', 6379: 'redis', 8080: 'http-proxy', 8443: 'https-alt', 9100: 'jetdirect', 9200: 'http',
};

// name: [address, system, ports, first seen (days ago), last answered (hours ago), offline]
const NETWORKS = {
  office: ['192.168.10', 'admin', {
    'office-gateway': [1, 'pfSense 2.7', [53, 443], 56, 3],
    'floor-switch-01': [2, 'Cisco IOS 15.2', [22, 23], 56, 3],
    'floor-switch-02': [3, 'Cisco IOS 15.2', [22], 56, 3],
    'reception-pc': [14, 'Windows 11', [139, 445], 56, 3],
    'finance-pc-01': [21, 'Windows 11', [445, 3389], 56, 3],
    'finance-pc-02': [22, 'Windows 11', [445], 56, 3],
    'design-imac': [27, 'macOS 14', [5900], 49, 3],
    'hr-laptop': [33, 'Windows 10', [445], 56, 74, true],
    'sales-laptop-01': [34, 'Windows 11', [], 42, 3],
    'sales-laptop-02': [35, 'Windows 11', [], 42, 27, true],
    'floor-printer': [51, 'Unknown', [80, 631, 9100], 56, 3],
    'meeting-room-tv': [60, 'Unknown', [80], 35, 3],
    'unknown-laptop': [87, 'Unknown', [445], 0.12, 3],
    '': [112, 'Unknown', [], 0.12, 3],
  }],
  servers: ['192.168.20', 'admin', {
    'file-server': [10, 'Windows Server 2019', [139, 445, 3389], 56, 9],
    'domain-controller': [11, 'Windows Server 2022', [53, 445], 56, 9],
    'web-shop': [20, 'Ubuntu 22.04 LTS', [22, 80, 443], 56, 9],
    'web-staging': [21, 'Ubuntu 20.04 LTS', [22, 80, 8080], 50, 9],
    'build-server': [25, 'Ubuntu 22.04 LTS', [22, 8080], 50, 9],
    'monitoring': [26, 'Debian 12', [22, 3000], 48, 9],
    'orders-db': [30, 'Ubuntu 22.04 LTS', [22, 5432], 56, 9],
    'cache-01': [31, 'Debian 11', [22, 6379], 38, 9],
    'search-01': [32, 'Debian 11', [22, 9200], 38, 9],
    'backup-nas': [40, 'Linux 5.10', [21, 22, 445], 56, 9],
  }],
  building: ['192.168.30', 'analyst', {
    'camera-gate': [11, 'Embedded Linux', [80, 554], 44, 21],
    'camera-lobby': [12, 'Embedded Linux', [80, 554], 44, 21],
    'camera-parking': [13, 'Embedded Linux', [80, 554], 44, 118, true],
    'door-controller': [20, 'Embedded Linux', [80], 44, 21],
    'climate-sensor-hub': [25, 'Embedded Linux', [1883], 30, 21],
    'guest-access-point': [2, 'OpenWrt 22.03', [22, 80], 44, 21],
  }],
  lab: ['10.8.0', 'user', {
    'lab-router': [1, 'MikroTik RouterOS 6.49', [22, 80], 26, 45],
    'lab-desktop': [15, 'Ubuntu 22.04 LTS', [22], 26, 45],
    'test-phone': [40, 'Android 14', [], 12, 190, true],
  }],
};

// [device, port, title, severity, score, id, days open, solved, text, evidence, fix]
// A solved entry is one that a later scan no longer saw.
const FINDINGS = [
  ['build-server', 8080, 'Nuclei: Jenkins < 2.441 - Arbitrary File Read', 'Critical', 9.8, 'CVE-2024-23897', 5, false,
    'The Jenkins command line parser replaces an @ and a file path in an argument with the content of that file. Anyone who can reach the server can read files from it, including keys.',
    'Matched at http://192.168.20.25:8080/cli?remoting=false. Extracted results: root:x:0:0:root:/root:/bin/bash',
    'Update Jenkins to 2.442 or LTS 2.426.3. Until then, turn off access to the CLI.'],
  ['camera-gate', 80, 'Nuclei: Hikvision IP camera - Command Injection', 'Critical', 9.8, 'CVE-2021-36260', 12, false,
    'The web server of this camera does not check its input, so a crafted request can run commands on the camera without a password.',
    'Matched at http://192.168.30.11/SDK/webLanguage. Extracted results: None',
    'Install the firmware from the vendor advisory and keep cameras on a network that staff devices cannot reach.'],
  ['monitoring', 3000, 'Nuclei: Grafana v8.x - Arbitrary File Read', 'High', 7.5, 'CVE-2021-43798', 19, false,
    'A path in the plugin address lets anyone read files from the server without signing in.',
    'Matched at http://192.168.20.26:3000/public/plugins/alertlist/../../../../../../etc/passwd. Extracted results: root:x:0:0',
    'Update Grafana to 8.3.1, 8.2.7, 8.1.8 or 8.0.7, or any later version.'],
  ['web-shop', 22, 'Nuclei: OpenSSH regreSSHion - Remote Code Execution', 'High', 8.1, 'CVE-2024-6387', 9, false,
    'A race in the signal handling of the OpenSSH server can let an attacker run code as root before signing in.',
    'Matched at 192.168.20.20:22. Extracted results: SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6',
    'Install the openssh-server update from Ubuntu. If you cannot update now, set LoginGraceTime to 0.'],
  ['orders-db', 22, 'Nuclei: OpenSSH regreSSHion - Remote Code Execution', 'High', 8.1, 'CVE-2024-6387', 9, false,
    'A race in the signal handling of the OpenSSH server can let an attacker run code as root before signing in.',
    'Matched at 192.168.20.30:22. Extracted results: SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6',
    'Install the openssh-server update from Ubuntu. If you cannot update now, set LoginGraceTime to 0.'],
  ['cache-01', 6379, 'Nuclei: Redis Server - Unauthenticated Access', 'High', 7.2, 'N/A', 16, false,
    'Redis answers without a password. Anyone on the network can read, change or delete what it stores.',
    'Matched at 192.168.20.31:6379. Extracted results: redis_version:6.0.16',
    'Set requirepass, turn on protected mode and bind Redis to the address of the server that needs it.'],
  ['search-01', 9200, 'Nuclei: Elasticsearch - Unauthenticated Exposure', 'High', 7.5, 'N/A', 16, false,
    'Elasticsearch lists its indexes to anyone who asks, without a sign in.',
    'Matched at http://192.168.20.32:9200/_cat/indices?v. Extracted results: None',
    'Turn on the built in security features and allow port 9200 only from the application servers.'],
  ['web-staging', 80, 'ZAP: SQL Injection', 'High', 7.5, 'CWE-89', 6, false,
    'The page puts what the visitor sends straight into a database query, so an attacker can read or change data.',
    'URL: http://192.168.20.21/products?category=4\nParameter: category\nAttack: 4 AND 1=1 --\nConfidence: Medium',
    'Use prepared statements and never build queries from text that visitors send.'],
  ['web-staging', 80, 'ZAP: Cross Site Scripting (Reflected)', 'High', 7.5, 'CWE-79', 6, false,
    'The search page shows the search text without escaping it, so a link can run a script in the browser of whoever opens it.',
    'URL: http://192.168.20.21/search?q=test\nParameter: q\nAttack: <script>alert(1)</script>\nConfidence: Medium',
    'Escape everything a visitor sends before showing it, and add a content security policy.'],
  ['floor-switch-01', 23, 'Nuclei: Cisco Telnet - Default Login', 'High', 7.5, 'N/A', 33, false,
    'The switch accepts the login it was shipped with, and Telnet sends that password unencrypted.',
    'Matched at 192.168.10.2:23. Extracted results: None',
    'Set a new password, turn Telnet off and use SSH.'],
  ['backup-nas', 21, 'Nuclei: FTP Anonymous Login', 'Medium', 5, 'N/A', 40, false,
    'The backup storage lets anyone sign in to FTP without a password.',
    'Matched at 192.168.20.40:21. Extracted results: 230 Login successful',
    'Turn anonymous access off, or turn FTP off and use SFTP.'],
  ['web-shop', 443, 'ZAP: Content Security Policy (CSP) Header Not Set', 'Medium', 5, 'CWE-693', 13, false,
    'Without this header the browser cannot stop scripts from places the shop does not use.',
    'URL: https://192.168.20.20/\nConfidence: High',
    'Send a Content-Security-Policy header that lists only the sources the shop needs.'],
  ['web-staging', 8080, 'ZAP: Vulnerable JS Library', 'Medium', 5, 'CWE-1395', 6, false,
    'The page loads jQuery 1.12.4, which has known cross site scripting problems.',
    'URL: http://192.168.20.21:8080/js/jquery-1.12.4.min.js\nEvidence: jquery-1.12.4.min.js\nConfidence: Medium',
    'Update jQuery to 3.5.0 or later.'],
  ['file-server', 445, 'Nuclei: SMB Signing Not Required', 'Medium', 5, 'N/A', 27, false,
    'The server accepts file sharing traffic that is not signed, so someone in between can change it or pass it on.',
    'Matched at 192.168.20.10:445. Extracted results: None',
    'Require SMB signing with a group policy.'],
  ['climate-sensor-hub', 1883, 'Nuclei: MQTT Broker - Anonymous Access', 'Medium', 5, 'N/A', 12, false,
    'Anyone on this network can read the sensor messages and send their own.',
    'Matched at 192.168.30.25:1883. Extracted results: None',
    'Turn anonymous access off and give each sensor its own account.'],
  ['lab-router', 80, 'Nuclei: MikroTik RouterOS - Login Panel Exposed', 'Low', 2.5, 'N/A', 20, false,
    'The settings page of the router can be opened from every device in the lab.',
    'Matched at http://10.8.0.1. Extracted results: RouterOS v6.49.10',
    'Allow the settings page only from the address you manage the router from.'],
  ['floor-printer', 80, 'Nuclei: Printer Web Interface - Exposed', 'Low', 2.5, 'N/A', 33, false,
    'The printer settings can be opened and changed without a password.',
    'Matched at http://192.168.10.51. Extracted results: None',
    'Set an administrator password on the printer.'],
  ['web-shop', 443, 'ZAP: Cookie Without Secure Flag', 'Low', 2.5, 'CWE-614', 13, false,
    'The session cookie can also be sent over a connection that is not encrypted.',
    'URL: https://192.168.20.20/cart\nParameter: session\nEvidence: Set-Cookie: session\nConfidence: Medium',
    'Add the Secure flag to the cookie.'],
  ['web-staging', 80, 'ffuf: Discovered /admin', 'Low', 2.5, 'N/A', 6, false,
    'ffuf discovered a reachable web path during content discovery.',
    'URL http://192.168.20.21/admin returned HTTP 403 with 278 bytes.',
    'Review whether this path should be publicly reachable and restrict access when appropriate.'],
  // Solved
  ['web-shop', 443, 'Nuclei: Apache Log4j2 - Remote Code Execution', 'Critical', 10, 'CVE-2021-44228', 41, 38,
    'The logging library fetches and runs code from an address that a visitor can put in a request.',
    'Matched at https://192.168.20.20/api/search. Extracted results: None',
    'Update Log4j to 2.17.1 or later.'],
  ['web-staging', 80, 'Nuclei: Git Configuration - Exposed', 'Medium', 5, 'N/A', 34, 27,
    'The .git folder of the site could be downloaded, with the source code and its history.',
    'Matched at http://192.168.20.21/.git/config. Extracted results: None',
    'Block access to .git in the web server and deploy without it.'],
  ['door-controller', 80, 'Nuclei: Door Controller - Default Login', 'High', 7.5, 'N/A', 30, 21,
    'The controller for the front door accepted the login from its manual.',
    'Matched at http://192.168.30.20/login. Extracted results: None',
    'Set a new password.'],
  ['guest-access-point', 80, 'Nuclei: OpenWrt LuCI - Login Panel Exposed', 'Low', 2.5, 'N/A', 30, 12,
    'Guests could open the sign in page of the access point.',
    'Matched at http://192.168.30.2/cgi-bin/luci. Extracted results: None',
    'Allow the settings page only from the staff network.'],
  ['file-server', 3389, 'Nuclei: Remote Desktop - NLA Not Required', 'Medium', 5, 'N/A', 47, 20,
    'The server showed its sign in screen to anyone before checking who is asking.',
    'Matched at 192.168.20.10:3389. Extracted results: None',
    'Turn on Network Level Authentication.'],
  ['backup-nas', 445, 'Nuclei: SMB Share - Guest Access', 'High', 7.5, 'N/A', 47, 13,
    'The backup folder could be opened as a guest.',
    'Matched at 192.168.20.40:445. Extracted results: backup$',
    'Turn guest access off and give the backup job its own account.'],
];

// [days ago, hour, minutes, who, network or device names, type, profile, status, note]
const SCANS = [
  [56, 9.5, 21, 'admin', 'office', 'Full Discovery Scan', 'Full Discovery'],
  [56, 11, 17, 'admin', 'servers', 'Full Discovery Scan', 'Full Discovery'],
  [55, 10, 64, 'admin', 'servers', 'Full Scan (Ports & OS)', 'Ports & OS'],
  [47, 14, 26, 'admin', ['file-server', 'backup-nas'], 'Network Services', 'Network Only'],
  [44, 9.25, 14, 'analyst', 'building', 'Full Discovery Scan', 'Full Discovery'],
  [41, 13.5, 33, 'admin', ['web-shop', 'web-staging'], 'CVE Detection', 'CVEs Only'],
  [40, 10, 18, 'admin', ['backup-nas'], 'Network Services', 'Network Only'],
  [38, 15, 12, 'admin', ['web-shop'], 'CVE Detection', 'CVEs Only'],
  [35, 9, 19, 'admin', 'office', 'Full Discovery Scan', 'Full Discovery'],
  [34, 11.5, 22, 'admin', ['web-staging'], 'Exposure Review', 'Exposures Only'],
  [33, 10, 41, 'admin', ['floor-switch-01', 'floor-switch-02', 'floor-printer'], 'Smart Quick Scan', 'Targeted Web & Network'],
  [30, 14, 28, 'analyst', 'building', 'Smart Quick Scan', 'Targeted Web & Network'],
  [27, 9.75, 36, 'admin', ['file-server', 'web-staging'], 'Smart Quick Scan', 'Targeted Web & Network'],
  [26, 16, 6, 'user', 'lab', 'Full Discovery Scan', 'Full Discovery'],
  [23, 22, 0.4, 'admin', 'servers', 'Deep Discovery (Aggressive)', 'Aggressive', 'Failed', 'Nmap exited with code 1: this scan needs administrator rights.'],
  [21, 9, 24, 'analyst', 'building', 'Smart Quick Scan', 'Targeted Web & Network'],
  [20, 10.5, 9, 'admin', ['file-server'], 'Network Services', 'Network Only'],
  [20, 17, 7, 'user', ['lab-router'], 'Smart Quick Scan', 'Targeted Web & Network'],
  [19, 11, 23, 'admin', ['monitoring', 'build-server'], 'CVE Detection', 'CVEs Only'],
  [16, 13, 31, 'admin', ['cache-01', 'search-01'], 'Exposure Review', 'Exposures Only'],
  [14, 9, 20, 'admin', 'office', 'Full Discovery Scan', 'Full Discovery'],
  [13, 10, 48, 'admin', ['web-shop', 'backup-nas'], 'Passive Web Review', 'Passive'],
  [12, 9.5, 29, 'analyst', 'building', 'Smart Quick Scan', 'Targeted Web & Network'],
  [9, 14, 16, 'admin', ['web-shop', 'orders-db'], 'CVE Detection', 'CVEs Only'],
  [7, 9, 4, 'admin', 'office', 'Quick Scan (Ping Sweep)', 'Ping Sweep'],
  [6, 10, 72, 'admin', ['web-staging'], 'Full Web Assessment', 'Full'],
  [5, 15, 25, 'admin', ['build-server', 'monitoring'], 'CVE Detection', 'CVEs Only'],
  [4, 21, 11, 'admin', ['web-shop'], 'Active Web Scan', 'Active', 'Cancelled', 'Scan was manually cancelled by user.'],
  [2, 9, 52, 'admin', 'servers', 'Full Scan (Ports & OS)', 'Ports & OS'],
  // The two latest looks at the office: the second one finds two devices the first did not.
  [1, 9, 4, 'admin', 'office', 'Quick Scan (Ping Sweep)', 'Ping Sweep', 'Completed', 'without new'],
  [0, 3, 18, 'admin', 'office', 'Full Discovery Scan', 'Full Discovery'],
];
const DISCOVERY = /Discovery|Ping Sweep/;

const POLICIES = [
  ['#POL-001', 443, 'TCP', 'Allowed', 'Low', 55],
  ['#POL-002', 22, 'TCP', 'Allowed (VPN Only)', 'Medium', 55],
  ['#POL-003', 23, 'TCP', 'Closed', 'Critical', 55],
  ['#POL-004', 21, 'TCP', 'Closed', 'High', 48],
  ['#POL-005', 3389, 'TCP', 'Closed', 'High', 48],
  ['#POL-006', 5900, 'TCP', 'Closed', 'Medium', 30],
];

const REPORTS = [
  ['analyst', 21, 11, false, ['building', 21], `Incident
- Detected: during the morning scan
- Severity: high
- Affected hosts: door-controller, 192.168.30.20

What happened
- The controller for the front door still accepted the login from its manual.

What was done
- Changed the password together with building services.
- Scanned again. The finding is gone.

Still to do
- Ask the installer which other controllers they set up.`],
  ['admin', 13, 12, false, [['web-shop', 'backup-nas'], 13], `Shift summary
- Reviewed the web shop with ZAP. Two smaller problems, nothing urgent.
- Guest access to the backup folder is closed and confirmed.

Actions taken
- Sent the header and cookie changes to the shop team.

For the next shift
- FTP on backup-nas still accepts anonymous logins. The owner asked for one more week.`],
  ['admin', 6, 12, false, [['web-staging'], 6], `Vulnerability
- Device: web-staging, 192.168.20.21
- Finding: SQL injection on the product page
- Reference and severity: CWE-89, high

Evidence
- Full web assessment, port 80, parameter "category"

Recommended fix
- Use prepared statements. Do not move this version to the live shop.`],
  ['admin', 5, 16, true, [['build-server', 'monitoring'], 5], `Vulnerability
- Device: build-server, 192.168.20.25
- Finding: Jenkins lets anyone read files from the server
- Reference and severity: CVE-2024-23897, critical

Evidence
- CVE detection scan, port 8080, password file returned

Recommended fix
- Update to LTS 2.426.3 and replace every key stored on this server.
- Access to the CLI is turned off until then.`],
  ['admin', 0, 2, true, ['office', 0], `Shift summary
- The office scan found two devices that were not there yesterday.
- 192.168.10.87 calls itself unknown-laptop and shares files. 192.168.10.112 gives no name.

Actions taken
- Asked reception about visitors.

For the next shift
- Find both devices or block them on the switch.`],
];

const mac = (index) => `00:00:5E:00:53:${index.toString(16).toUpperCase().padStart(2, '0')}`; // range reserved for examples

/** @param {Date} now @param {Record<string, object>} owners user ids by role */
const buildDemo = (now, owners) => {
  // Older entries sit at an hour of the day; today's are "hours ago", so nothing lands in the future.
  const at = (days, hour) => {
    if (days < 1) return new Date(now - hour * HOUR);
    const date = new Date(now);
    date.setDate(date.getDate() - days);
    date.setHours(Math.floor(hour), (hour % 1) * 60, 0, 0);
    return date;
  };

  const devices = {};
  const members = {};
  for (const [network, [prefix, owner, list]] of Object.entries(NETWORKS)) {
    members[network] = [];
    for (const [hostname, [host, system, ports, firstSeen, answered, offline]] of Object.entries(list)) {
      const key = hostname || `${prefix}.${host}`;
      devices[key] = {
        _id: new ObjectId(),
        ip_address: `${prefix}.${host}`,
        mac_address: mac(Object.keys(devices).length + 1),
        hostname: hostname || 'Unknown',
        operating_system: system,
        status: offline ? 'Offline' : 'Online',
        device_type: classifyDevice({ hostname, os: system, ports, services: ports.map((port) => SERVICES[port]) }).device_type,
        open_ports: ports.map((port) => ({ port, protocol: 'tcp', service: SERVICES[port], state: 'open' })),
        owner: owners[owner],
        last_seen: new Date(now - answered * HOUR),
        created_at: firstSeen < 1 ? new Date(now - 3 * HOUR) : at(firstSeen, 10),
        firstSeen,
      };
      members[network].push(key);
    }
  }

  const scans = SCANS.map(([days, hour, minutes, who, where, type, profile, status = 'Completed', note]) => {
    const started = at(days, hour);
    const names = Array.isArray(where) ? where : members[where].filter((name) => devices[name].firstSeen >= days && !(note === 'without new' && devices[name].firstSeen < 1));
    const found = status === 'Completed' ? names : [];
    const seconds = Math.round(minutes * 60) + (days % 7) * 5;
    return {
      _id: new ObjectId(),
      scan_type: type,
      target: Array.isArray(where) ? names.map((name) => devices[name].ip_address).join(', ') : `${NETWORKS[where][0]}.0/24`,
      scan_profile: profile,
      triggered_by: owners[who],
      triggered_by_email: USERS[who].email,
      started_at: started,
      ended_at: new Date(started.getTime() + seconds * 1000),
      duration_seconds: seconds,
      status,
      progress: status === 'Completed' ? 100 : status === 'Failed' ? 0 : 43,
      devices: (status === 'Failed' ? [] : names).map((name) => devices[name]._id),
      result_summary: status === 'Completed' ? (DISCOVERY.test(type) ? `Discovered ${found.length} active device(s).` : `Checked ${found.length} device(s).`) : status === 'Cancelled' ? note : undefined,
      error_message: status === 'Failed' ? note : undefined,
      days, where, names,
    };
  });
  const scanOn = (days, name) => {
    const scan = scans.find((item) => item.days === days && item.status === 'Completed' && !DISCOVERY.test(item.scan_type) && item.names.includes(name));
    if (!scan) throw new Error(`Demo data: no scan of ${name} ${days} days ago`);
    return scan;
  };

  const findings = FINDINGS.map(([name, port, title, severity, score, id, days, solved, description, evidence, remediation]) => {
    const device = devices[name];
    const scan = scanOn(days, name);
    return {
      _id: new ObjectId(), scan_id: scan._id, first_seen_scan_id: scan._id, device_id: device._id, owner: device.owner,
      title, cve_id: id, severity_level: severity, cvss_score: score, port, protocol: 'tcp', service_name: SERVICES[port],
      description, evidence, remediation,
      detected_at: scan.ended_at,
      last_seen: solved === false ? scan.ended_at : scanOn(solved, name).started_at,
      status: solved === false ? 'Open' : 'Solved',
    };
  });

  const policies = POLICIES.map(([policy_id, port, protocol, status, risk, days]) => ({
    _id: new ObjectId(), policy_id, port, protocol, status, violation_risk_level: risk, last_action: 'Added', last_modified_at: at(days, 12), created_at: at(days, 12),
  }));
  for (const policy of policies.filter(isBlockingPolicy)) {
    for (const device of Object.values(devices)) {
      const match = device.open_ports.find((entry) => policyMatchesPort(policy, entry));
      if (!match) continue;
      findings.push({
        _id: new ObjectId(), device_id: device._id, policy_id: policy._id, owner: device.owner,
        title: `[${policy.policy_id}] Policy Violation: Port ${match.port} Open`,
        cve_id: `POLICY-${policy.policy_id.replace(/^#/, '')}-${match.port}`,
        severity_level: policy.violation_risk_level, cvss_score: null, port: match.port, protocol: match.protocol, service_name: match.service,
        description: `Port ${match.port} (${match.protocol}) is open but policy requires it to be ${policy.status}.`,
        evidence: `Re-evaluated from the latest stored device port listing. Matches policy ID ${policy.policy_id}.`,
        remediation: `Close or filter port ${match.port} on ${device.ip_address} to comply with the security policy.`,
        detected_at: policy.created_at, last_seen: device.last_seen, status: 'Open',
      });
    }
  }

  const reports = REPORTS.map(([who, days, hour, review, [where, scanDay], activityLog]) => {
    const scan = scans.find((item) => item.days === scanDay && String(item.where) === String(where) && item.status === 'Completed');
    return { officerId: owners[who], officerName: USERS[who].name, shiftDateTime: at(days, hour), activityLog, review, linkedScans: [scan._id], linkedAlerts: [], attachments: [], createdAt: at(days, hour), updatedAt: at(days, hour) };
  });

  // Mongoose drops the helper fields (days, names, firstSeen) because the schemas do not know them.
  return { devices: Object.values(devices), scans, findings, policies, reports };
};

module.exports = { USERS, buildDemo };
