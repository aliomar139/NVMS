const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const router = express.Router();
const Device = require('../models/Device');
const Scan = require('../models/Scan');
const Vulnerability = require('../models/Vulnerability');
const User = require('../models/User');
const Policy = require('../models/Policy');
const SystemSettings = require('../models/SystemSettings');
const ShiftReport = require('../models/ShiftReport');
const { spawn, execFile } = require('child_process');
const xml2js = require('xml2js');
const fs = require('fs');
const path = require('path');
const { sendScanNotification } = require('../services/emailService');
const { requireAdmin, requireFeature } = require('../middleware/auth');
const { isValidTarget } = require('../utils/validateTarget');
const {
  canViewAllData,
  getRole,
  getUserId,
  isOwner,
  scopeQueryToUserRole
} = require('../../src/shared/rbac');

// Scanner executables. Each defaults to the bare command (found via the server
// process's PATH); set the matching *_PATH var in .env to an absolute path if
// the tool isn't resolvable by the process running the server (e.g. when it was
// launched from an editor with a stale PATH). These are used for BOTH toolchain
// detection and the actual scans, so setting them fixes both.
const NMAP_CMD = process.env.NMAP_PATH || 'nmap';
const FFUF_CMD = process.env.FFUF_PATH || 'ffuf';
const NUCLEI_CMD = process.env.NUCLEI_PATH || 'nuclei';

// ── Cross-platform defaults ───────────────────────────────────────────────
// nmap/ffuf/nuclei resolve from PATH above and work on any OS. ZAP, the
// SecLists wordlist, and Docker Desktop live in OS-specific locations, so the
// following helpers pick sensible per-platform defaults. Any of these can be
// overridden via the matching .env variable.
const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

// Default ZAP launcher when neither ZAP_PATH nor ZAP_EXE_PATH is set.
function defaultZapCommand() {
  if (IS_WIN) return 'C:\\Tools\\ZAP\\Zed Attack Proxy\\zap.bat';
  if (IS_MAC) return '/Applications/ZAP.app/Contents/Java/zap.sh';
  return 'zap.sh'; // Linux: zaproxy package puts zap.sh on PATH
}

// Candidate locations to discover an installed ZAP launcher, per platform.
function zapPathCandidates() {
  if (IS_WIN) return [
    'C:\\Tools\\ZAP\\Zed Attack Proxy\\ZAP.exe',
    'C:\\Tools\\ZAP\\Zed Attack Proxy\\zap.bat',
    'C:\\Program Files\\ZAP\\Zed Attack Proxy\\ZAP.exe',
    'C:\\Program Files\\ZAP\\Zed Attack Proxy\\zap.bat'
  ];
  if (IS_MAC) return [
    '/Applications/ZAP.app/Contents/Java/zap.sh',
    path.join(process.env.HOME || '', 'Applications/ZAP.app/Contents/Java/zap.sh')
  ];
  return ['/usr/share/zaproxy/zap.sh', '/opt/zaproxy/zap.sh', 'zap.sh'];
}

// Candidate locations for Docker Desktop / docker, per platform.
function dockerDesktopCandidates() {
  if (IS_WIN) return [
    'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Docker', 'Docker Desktop.exe')
  ];
  if (IS_MAC) return ['/Applications/Docker.app/Contents/MacOS/Docker'];
  return ['/usr/bin/docker', 'docker'];
}

// Diagnostic logger. Off by default — set DEBUG=true in .env to enable. Never
// pass request bodies here (they may contain credentials or scan data); log
// only the method, path, and non-sensitive context.
function debugLog(msg) {
  if (process.env.DEBUG !== 'true') return;
  const logMsg = `[${new Date().toISOString()}] ${msg}\n`;
  fs.appendFileSync(path.join(__dirname, '../api_debug.log'), logMsg);
}

// Map to track active scan processes: scanId -> Set<child_process>
const activeProcesses = new Map();

function trackProcess(scanId, proc) {
  const sid = scanId.toString();
  if (!activeProcesses.has(sid)) activeProcesses.set(sid, new Set());
  activeProcesses.get(sid).add(proc);
}
function untrackProcess(scanId, proc) {
  const sid = scanId.toString();
  if (activeProcesses.has(sid)) {
    activeProcesses.get(sid).delete(proc);
    if (activeProcesses.get(sid).size === 0) activeProcesses.delete(sid);
  }
}

function forbidden(res, message = 'You do not have permission to perform this action.') {
  return res.status(403).json({ error: message });
}

async function getRequestUser(req) {
  if (!req.user?.id) return null;
  return User.findById(req.user.id).select('name email role');
}

async function getScanOwnerId(scanId) {
  const scan = await Scan.findById(scanId).select('triggered_by').lean();
  return scan?.triggered_by || null;
}

function deviceIdentityQuery(ipAddress, ownerId) {
  return ownerId
    ? { ip_address: ipAddress, owner: ownerId }
    : { ip_address: ipAddress, owner: null };
}

async function getVisibleDeviceIds(user) {
  if (canViewAllData(user)) return null;
  const userId = getUserId(user);
  const [ownedIds, scanDeviceIds] = await Promise.all([
    Device.distinct('_id', { owner: userId }),
    Scan.distinct('devices', { triggered_by: userId })
  ]);
  return Array.from(new Set([...ownedIds, ...scanDeviceIds].filter(Boolean).map(String)));
}

async function scopedDeviceQuery(user, query = {}) {
  if (canViewAllData(user)) return query;
  const ids = await getVisibleDeviceIds(user);
  return { ...query, _id: { $in: ids } };
}

async function canAccessDevice(user, deviceId) {
  if (canViewAllData(user)) return true;
  const ids = await getVisibleDeviceIds(user);
  return ids.includes(String(deviceId));
}

async function getVisibleScanIds(user) {
  if (canViewAllData(user)) return null;
  return Scan.distinct('_id', { triggered_by: getUserId(user) });
}

async function scopedVulnerabilityQuery(user, query = {}) {
  if (canViewAllData(user)) return query;
  const userId = getUserId(user);
  const [scanIds, deviceIds] = await Promise.all([
    getVisibleScanIds(user),
    getVisibleDeviceIds(user)
  ]);
  return {
    ...query,
    $or: [
      { owner: userId },
      { scan_id: { $in: scanIds } },
      { device_id: { $in: deviceIds } }
    ]
  };
}

async function canAccessScan(user, scanOrId) {
  if (canViewAllData(user)) return true;
  const scan = typeof scanOrId === 'object' && scanOrId?._id
    ? scanOrId
    : await Scan.findById(scanOrId).select('triggered_by');
  if (!scan) return false;
  return isOwner(user, scan.triggered_by);
}

async function canAccessVulnerability(user, vuln) {
  if (canViewAllData(user)) return true;
  if (isOwner(user, vuln.owner)) return true;
  if (vuln.scan_id && await canAccessScan(user, vuln.scan_id)) return true;
  if (vuln.device_id && await canAccessDevice(user, vuln.device_id)) return true;
  return false;
}

async function ensureVisibleDeviceSelection(user, ids = []) {
  if (canViewAllData(user)) return true;
  const visibleIds = await getVisibleDeviceIds(user);
  return ids.every(id => visibleIds.includes(String(id)));
}

/**
 * Helper to fetch the triggering user and send an email notification.
 * Respects the user's notificationPreferences — including the master kill-switch.
 */
async function notifyScanUser(scanId) {
  try {
    const scan = await Scan.findById(scanId).populate('triggered_by');
    const recipientEmail = scan.triggered_by_email || (scan.triggered_by && scan.triggered_by.email);
    if (!recipientEmail) {
      console.warn(`[notifyScanUser] Skipping notification for scan ${scanId}: No recipient email found.`);
      return;
    }

    let criticalCount = 0;
    if (scan.status === 'Completed') {
      criticalCount = await Vulnerability.countDocuments({
        scan_id: scan._id,
        severity_level: /^critical$/i
      });
    }

    // Fetch latest user prefs from DB
    const user = await User.findOne({ email: recipientEmail });
    if (user) {
      const prefs = user.notificationPreferences || {};

      // Master kill-switch — if disabled, skip all notifications
      if (prefs.emailNotificationsEnabled === false) {
        console.log(`[notifyScanUser] Email notifications disabled for ${recipientEmail}. Skipping.`);
        return;
      }

      // Per-event checks
      const status = scan.status;
      if (status === 'Completed') {
        const successAllowed = prefs.emailOnSuccess !== false;
        const criticalAllowed = criticalCount > 0 && prefs.emailOnCriticalVuln !== false;
        if (!successAllowed && !criticalAllowed) {
          console.log(`[notifyScanUser] Completed scan notifications disabled for ${recipientEmail}. Skipping.`);
          return;
        }
      }
      if ((status === 'Failed' || status === 'Cancelled') && prefs.emailOnFailure === false) {
        console.log(`[notifyScanUser] emailOnFailure disabled for ${recipientEmail}. Skipping.`);
        return;
      }
      if (status !== 'Completed' && status !== 'Failed' && status !== 'Cancelled') {
        console.log(`[notifyScanUser] No email event configured for scan status ${status}. Skipping.`);
        return;
      }
    }

    const criticalSummary = criticalCount > 0 ? `Critical vulnerabilities found: ${criticalCount}.` : '';
    const resultSummary = [scan.result_summary, criticalSummary].filter(Boolean).join(' ');
    const details = {
      scanType: scan.scan_type,
      status: scan.status,
      target: scan.target_ip || scan.target,
      resultSummary,
      errorMessage: scan.error_message,
      scanId: scan._id
    };
    await sendScanNotification(recipientEmail, details);
  } catch (err) {
    console.error('[notifyScanUser] Error:', err.message);
  }
}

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

function getDefaultFfufWordlist() {
  const candidates = [
    process.env.FFUF_WORDLIST,
    path.join(__dirname, '..', 'wordlists', 'web-common.txt'),
    path.join(process.cwd(), 'SecLists', 'Discovery', 'Web-Content', 'common.txt'),
    path.join(process.cwd(), '..', 'SecLists', 'Discovery', 'Web-Content', 'common.txt'),
    // Windows
    'C:\\SecLists\\Discovery\\Web-Content\\common.txt',
    'C:\\Tools\\SecLists\\Discovery\\Web-Content\\common.txt',
    // macOS (Homebrew, Apple Silicon + Intel) and Linux
    '/opt/homebrew/share/seclists/Discovery/Web-Content/common.txt',
    '/usr/local/share/seclists/Discovery/Web-Content/common.txt',
    '/usr/share/seclists/Discovery/Web-Content/common.txt',
    '/opt/SecLists/Discovery/Web-Content/common.txt'
  ].filter(Boolean);

  return candidates.find(candidate => fs.existsSync(candidate));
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

function zapApi(pathname, params = {}) {
  const baseUrl = process.env.ZAP_API_URL || `http://${process.env.ZAP_HOST || '127.0.0.1'}:${process.env.ZAP_PORT || '8090'}`;
  const apiKey = process.env.ZAP_API_KEY;
  const url = new URL(pathname, baseUrl);

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) url.searchParams.set(key, value);
  });
  if (apiKey) url.searchParams.set('apikey', apiKey);

  return fetch(url.toString()).then(async response => {
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      data = { raw: text };
    }

    if (!response.ok) {
      const query = Object.entries(params)
        .map(([key, value]) => `${key}=${String(value).slice(0, 120)}`)
        .join(', ');
      throw new Error(`ZAP API ${pathname}${query ? ` (${query})` : ''} returned ${response.status}: ${text.slice(0, 300)}`);
    }
    return data;
  });
}

async function zapApiOrLog(scanId, pathname, params = {}, context = 'ZAP') {
  try {
    return await zapApi(pathname, params);
  } catch (error) {
    const detail = `[ZAP] ${context} failed: ${error.message}`;
    console.warn(detail);
    await Scan.findByIdAndUpdate(scanId, { $push: { live_logs: detail } }).catch(() => {});
    return null;
  }
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function execFileSafe(command, args = [], options = {}) {
  return new Promise((resolve) => {
    const isBatch = /\.cmd$|\.bat$/i.test(command);
    const finalCommand = isBatch ? 'cmd.exe' : command;
    const finalArgs = isBatch ? ['/c', command, ...args] : args;
    execFile(finalCommand, finalArgs, { timeout: 15000, windowsHide: true, ...options }, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        stdout: stdout ? stdout.toString() : '',
        stderr: stderr ? stderr.toString() : '',
        error: error ? error.message : null
      });
    });
  });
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

router.get('/devices', async (req, res) => {
  try {
    const devices = await Device.find(await scopedDeviceQuery(req.user));
    res.json(devices);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.delete('/devices/:id', requireFeature('deviceMutation'), async (req, res) => {
  try {
    const deleted = await Device.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Device not found.' });
    res.json({ message: 'Device deleted successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.patch('/devices/:id', async (req, res) => {
  try {
    const { open_ports } = req.body;
    if (!Array.isArray(open_ports)) {
      return res.status(400).json({ error: 'open_ports must be an array.' });
    }
    const allowed = await canAccessDevice(req.user, req.params.id);
    if (!allowed) {
      return forbidden(res, 'You can only update ports for devices in your permitted scope.');
    }
    const updated = await Device.findByIdAndUpdate(
      req.params.id,
      { open_ports },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Device not found.' });
    res.json(updated);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.get('/scans', async (req, res) => {
  try {
    const scanQuery = scopeQueryToUserRole({}, req.user, 'triggered_by');
    const scans = await Scan.find(scanQuery)
      .populate('devices')
      .populate('triggered_by', 'name email role')
      .lean();

    // Attach a per-scan vulnerability count so the history "Data Summary" column
    // can show the right metric for vulnerability scans without an N+1 query.
    const counts = await Vulnerability.aggregate([
      { $match: { scan_id: { $in: scans.map(s => s._id) } } },
      { $group: { _id: '$scan_id', count: { $sum: 1 } } }
    ]);
    const countMap = new Map(counts.map(c => [String(c._id), c.count]));
    scans.forEach(s => { s.vulnerability_count = countMap.get(String(s._id)) || 0; });

    res.json(scans);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.get('/scans/linkable', async (req, res) => {
  try {
    const scanQuery = scopeQueryToUserRole({}, req.user, 'triggered_by');
    const scans = await Scan.find(scanQuery)
      .select('scan_type scan_profile target status started_at ended_at scheduled_at')
      .sort({ started_at: -1, scheduled_at: -1, ended_at: -1, _id: -1 })
      .limit(200)
      .lean();

    res.json(scans);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.get('/vulnerabilities', async (req, res) => {
  try {
    const vulns = await Vulnerability.find(await scopedVulnerabilityQuery(req.user))
      .populate('device_id')
      .populate('scan_id')
      .populate('policy_id');
    res.json(vulns);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.delete('/vulnerabilities', async (req, res) => {
  try {
    const result = await Vulnerability.deleteMany(await scopedVulnerabilityQuery(req.user));
    res.json({
      message: canViewAllData(req.user)
        ? 'All findings deleted successfully.'
        : 'Your findings deleted successfully.',
      deletedCount: result.deletedCount || 0
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.patch('/vulnerabilities/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    if (!['Open', 'Solved'].includes(status)) {
      return res.status(400).json({ error: 'Status must be Open or Solved.' });
    }

    const existing = await Vulnerability.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Vulnerability not found.' });
    if (!await canAccessVulnerability(req.user, existing)) {
      return forbidden(res, 'You can only update findings in your permitted scope.');
    }

    const vuln = await Vulnerability.findByIdAndUpdate(
      req.params.id,
      { status, last_seen: new Date() },
      { new: true }
    ).populate('device_id').populate('scan_id').populate('policy_id');

    if (!vuln) return res.status(404).json({ error: 'Vulnerability not found.' });
    res.json(vuln);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// ========== TOOLCHAIN & LAB ENVIRONMENT ========== //

const TOOLCHAIN_TOOLS = [
  {
    key: 'docker',
    name: 'Docker Desktop',
    command: 'docker',
    args: ['--version'],
    downloadUrl: 'https://www.docker.com/products/docker-desktop/',
    installCommand: 'winget install Docker.DockerDesktop',
    purpose: 'Runs DVWA and Juice Shop lab containers.'
  },
  {
    key: 'zap',
    name: 'OWASP ZAP',
    command: process.env.ZAP_PATH || defaultZapCommand(),
    args: ['-version'],
    downloadUrl: 'https://www.zaproxy.org/download/',
    installCommand: 'winget install ZAP.ZAP',
    purpose: 'Web spidering, passive review, and active web vulnerability scanning.'
  },
  {
    key: 'ffuf',
    name: 'ffuf',
    command: FFUF_CMD,
    args: ['-V'],
    downloadUrl: 'https://github.com/ffuf/ffuf/releases',
    installCommand: 'go install github.com/ffuf/ffuf/v2@latest',
    purpose: 'Content discovery for hidden web paths and endpoints.'
  },
  {
    key: 'nuclei',
    name: 'Nuclei',
    command: NUCLEI_CMD,
    args: ['-version'],
    downloadUrl: 'https://github.com/projectdiscovery/nuclei/releases',
    installCommand: 'go install github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest',
    purpose: 'Template-based vulnerability validation.'
  },
  {
    key: 'nmap',
    name: 'Nmap',
    command: NMAP_CMD,
    args: ['--version'],
    downloadUrl: 'https://nmap.org/download.html',
    installCommand: 'winget install Insecure.Nmap',
    purpose: 'Network discovery, port scanning, and service detection.'
  },
  {
    key: 'node',
    name: 'Node.js',
    command: 'node',
    args: ['--version'],
    downloadUrl: 'https://nodejs.org/en/download',
    installCommand: 'winget install OpenJS.NodeJS.LTS',
    purpose: 'Runs the React frontend and Express backend.'
  }
];

const LAB_CONTAINERS = [
  {
    key: 'dvwa',
    name: 'DVWA',
    containerName: 'dvwa',
    image: 'vulnerables/web-dvwa',
    ports: ['8580:80'],
    url: 'http://localhost:8580'
  },
  {
    key: 'juice-shop',
    name: 'Juice Shop',
    containerName: 'juice-shop',
    image: 'bkimminich/juice-shop:latest',
    ports: ['3001:3000'],
    url: 'http://localhost:3001'
  }
];

function getZapLaunchPath() {
  // Resolve the ZAP *script* launcher (zap.bat / zap.sh) — NOT ZAP.exe. We run
  // ZAP headless with -daemon (see getZapLaunchArgs), and only the script
  // launcher honors -daemon. ZAP.exe is install4j's GUI launcher: when spawned
  // by the server (no interactive desktop) it can't open its window, falls back
  // to command-line mode, and exits immediately, so the API never binds.
  // ZAP_PATH may point at the script; ZAP_EXE_PATH (the GUI exe) is only used to
  // derive the script sitting next to it.
  const scriptName = IS_WIN ? 'zap.bat' : 'zap.sh';
  const fromExe = process.env.ZAP_EXE_PATH
    ? path.join(path.dirname(process.env.ZAP_EXE_PATH), scriptName)
    : null;
  const candidates = [
    process.env.ZAP_PATH,
    fromExe,
    ...zapPathCandidates().filter(c => /\.bat$|\.sh$/i.test(c)),
    defaultZapCommand()
  ].filter(Boolean);

  return candidates.find(candidate => fs.existsSync(candidate)) || candidates[candidates.length - 1];
}

function getDockerDesktopLaunchPath() {
  const configured = process.env.DOCKER_DESKTOP_PATH;
  const candidates = [configured, ...dockerDesktopCandidates()].filter(Boolean);

  return candidates.find(candidate => fs.existsSync(candidate)) || candidates[0];
}

function launchWindowsGuiApp(executablePath, args = []) {
  if (!executablePath || !fs.existsSync(executablePath)) {
    throw new Error(`Executable not found: ${executablePath || 'Unknown path'}`);
  }

  // Launch via WMI Win32_Process.Create rather than a direct child_process
  // spawn. When this server runs under `npm start` (npm -> concurrently ->
  // nodemon), those wrappers place child processes in a Windows Job Object.
  // Node's detached:true sets CREATE_NEW_PROCESS_GROUP but NOT
  // CREATE_BREAKAWAY_FROM_JOB, so a spawned child stays in that job and is
  // killed when nodemon restarts (e.g. on any server file edit) — before ZAP
  // finishes coming up. A process created through WMI is parented by
  // WmiPrvSE.exe, so it escapes our job object entirely and survives
  // independently, exactly like a manual launch.
  // Batch launchers (zap.bat) aren't executables, so run them through cmd.exe;
  // real executables (Docker Desktop) are invoked directly.
  const isBatch = /\.cmd$|\.bat$/i.test(executablePath);
  const target = isBatch
    ? [`cmd.exe /c call "${executablePath}"`, ...args].join(' ')
    : [`"${executablePath}"`, ...args].join(' ');
  const commandLine = target;
  const workingDir = path.dirname(executablePath);

  // PowerShell single-quoted literals (escape internal single quotes by doubling).
  const psLit = (s) => `'${String(s).replace(/'/g, "''")}'`;

  // For a batch/console launcher (zap.bat) run it hidden (SW_HIDE = 0) so no
  // stray console window pops up on the user's desktop — and so it can't be
  // accidentally closed, which would kill the ZAP daemon running inside it.
  // Real GUI executables (Docker Desktop) are left with their normal window.
  const psScript = isBatch
    ? `$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }; ` +
      `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create ` +
      `-Arguments @{ CommandLine = ${psLit(commandLine)}; CurrentDirectory = ${psLit(workingDir)}; ProcessStartupInformation = $si }; ` +
      `exit [int]$r.ReturnValue`
    : `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create ` +
      `-Arguments @{ CommandLine = ${psLit(commandLine)}; CurrentDirectory = ${psLit(workingDir)} }; ` +
      `exit [int]$r.ReturnValue`;

  // Pass via -EncodedCommand (base64 UTF-16LE) to avoid all Node->PowerShell
  // quoting pitfalls with the embedded quotes/braces.
  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');

  console.log(`[api] launching (via WMI): ${commandLine}`);
  const proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    windowsHide: true,
    stdio: 'ignore'
  });
  // ReturnValue 0 = success. Surface failures instead of swallowing them.
  proc.on('error', err => console.error(`[api] failed to launch ${executablePath}: ${err.message}`));
  proc.on('exit', code => {
    if (code !== 0) console.error(`[api] WMI launch of ${executablePath} returned non-zero code ${code}`);
  });
}

function firstVersionLine(text) {
  return (text || '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).map(line => line.trim()).find(Boolean) || 'Detected';
}

async function getToolStatus(tool) {
  const options = /\.cmd$|\.bat$/i.test(tool.command) ? { cwd: path.dirname(tool.command) } : {};
  const result = await execFileSafe(tool.command, tool.args, options);
  return {
    ...tool,
    installed: result.ok,
    version: result.ok ? firstVersionLine(result.stdout || result.stderr) : null,
    error: result.ok ? null : result.error
  };
}

async function getContainerStatus() {
  const result = await execFileSafe('docker', ['ps', '-a', '--format', '{{.Names}}|{{.Image}}|{{.Status}}|{{.Ports}}']);
  const rows = result.ok ? result.stdout.split(/\r?\n/).filter(Boolean) : [];
  return LAB_CONTAINERS.map(lab => {
    const row = rows.find(line => line.startsWith(`${lab.containerName}|`));
    if (!row) return { ...lab, exists: false, running: false, status: 'Not created', portsText: '' };
    const [, image, status, portsText] = row.split('|');
    return {
      ...lab,
      image: image || lab.image,
      exists: true,
      running: /^Up/i.test(status || ''),
      status: status || 'Unknown',
      portsText: portsText || ''
    };
  });
}

async function waitForDockerEngine(timeoutMs = 120000) {
  const startedAt = Date.now();
  let lastError = null;

  while (Date.now() - startedAt < timeoutMs) {
    const result = await execFileSafe('docker', ['info'], { timeout: 10000 });
    if (result.ok) return result;
    lastError = result.error || firstVersionLine(result.stderr || result.stdout);
    await wait(3000);
  }

  throw new Error(`Docker Desktop did not become ready in time.${lastError ? ` Last error: ${lastError}` : ''}`);
}

async function ensureDockerDesktopReady() {
  const current = await execFileSafe('docker', ['info'], { timeout: 10000 });
  if (current.ok) return { launched: false, ready: true };

  const dockerDesktopPath = getDockerDesktopLaunchPath();
  launchWindowsGuiApp(dockerDesktopPath);
  await waitForDockerEngine();
  return { launched: true, ready: true, dockerDesktopPath };
}

async function getZapStatus() {
  try {
    const version = await zapApi('/JSON/core/view/version/');
    return {
      online: true,
      version: version.version || 'Detected',
      host: process.env.ZAP_HOST || '127.0.0.1',
      port: process.env.ZAP_PORT || '8090',
      apiKeyConfigured: !!process.env.ZAP_API_KEY
    };
  } catch (error) {
    return {
      online: false,
      version: null,
      host: process.env.ZAP_HOST || '127.0.0.1',
      port: process.env.ZAP_PORT || '8090',
      apiKeyConfigured: !!process.env.ZAP_API_KEY,
      error: error.message
    };
  }
}

async function getToolchainSnapshot() {
  let [tools, containers, zap] = await Promise.all([
    Promise.all(TOOLCHAIN_TOOLS.map(getToolStatus)),
    getContainerStatus(),
    getZapStatus()
  ]);

  tools = tools.map(tool => {
    if (tool.key !== 'zap') return tool;
    const zapPathExists = fs.existsSync(tool.command);
    return {
      ...tool,
      installed: tool.installed || zapPathExists || zap.online,
      version: tool.version || (zap.online ? `ZAP API ${zap.version}` : null),
      error: tool.installed || zapPathExists || zap.online ? null : tool.error
    };
  });

  const wordlistPath = getDefaultFfufWordlist();
  const health = [
    { key: 'backend', label: 'Backend API', ok: true, detail: 'Express API is responding' },
    { key: 'mongodb', label: 'MongoDB', ok: mongoose.connection.readyState === 1, detail: mongoose.connection.readyState === 1 ? 'Connected' : 'Not connected' },
    { key: 'docker', label: 'Docker Engine', ok: tools.find(t => t.key === 'docker')?.installed || false, detail: tools.find(t => t.key === 'docker')?.version || 'Not detected' },
    { key: 'dvwa', label: 'DVWA Lab', ok: containers.find(c => c.key === 'dvwa')?.running || false, detail: containers.find(c => c.key === 'dvwa')?.status || 'Unknown' },
    { key: 'juice', label: 'Juice Shop Lab', ok: containers.find(c => c.key === 'juice-shop')?.running || false, detail: containers.find(c => c.key === 'juice-shop')?.status || 'Unknown' },
    { key: 'zap', label: 'ZAP API', ok: zap.online, detail: zap.online ? `Online on ${zap.host}:${zap.port}` : 'Offline' },
    { key: 'ffuf', label: 'ffuf executable', ok: tools.find(t => t.key === 'ffuf')?.installed || false, detail: tools.find(t => t.key === 'ffuf')?.version || 'Not detected' },
    { key: 'nuclei', label: 'Nuclei executable', ok: tools.find(t => t.key === 'nuclei')?.installed || false, detail: tools.find(t => t.key === 'nuclei')?.version || 'Not detected' },
    { key: 'wordlist', label: 'ffuf Wordlist', ok: !!wordlistPath, detail: wordlistPath || 'No wordlist found' }
  ];

  return {
    tools,
    containers,
    zap,
    health,
    readiness: {
      ready: health.filter(item => item.ok).length,
      total: health.length
    },
    installCommands: TOOLCHAIN_TOOLS.map(tool => ({ name: tool.name, command: tool.installCommand, downloadUrl: tool.downloadUrl }))
  };
}

async function ensureLabContainer(lab) {
  const existing = await execFileSafe('docker', ['ps', '-a', '--filter', `name=^/${lab.containerName}$`, '--format', '{{.Names}}']);
  if (existing.ok && existing.stdout.trim() === lab.containerName) {
    return execFileSafe('docker', ['start', lab.containerName]);
  }

  const args = ['run', '-d', '--name', lab.containerName];
  lab.ports.forEach(port => args.push('-p', port));
  args.push(lab.image);
  return execFileSafe('docker', args, { timeout: 120000 });
}

// Dedicated ZAP home directory for the daemon this app manages. Kept separate
// from ZAP's default (%USERPROFILE%\ZAP) so a ZAP the user opens manually from
// the desktop can't collide with ours: ZAP refuses to start a second instance
// against a home dir that's already in use, which otherwise makes our launch
// die with "The home directory is already in use". Override with ZAP_HOME_DIR.
function getZapHomeDir() {
  if (process.env.ZAP_HOME_DIR) return process.env.ZAP_HOME_DIR;
  const base = IS_WIN
    ? (process.env.LOCALAPPDATA || process.env.USERPROFILE || process.cwd())
    : (process.env.HOME || process.cwd());
  return path.join(base, IS_WIN ? 'ZAP-NVMS' : '.ZAP-NVMS');
}

// ZAP writes a .homelock in its home dir and removes it on clean exit. A daemon
// that was killed (crash, force-close, machine sleep) leaves the lock behind,
// so the next launch fails. This is only ever called when ZAP is offline, so
// any lock present is stale and safe to remove.
function clearStaleZapLock() {
  const home = getZapHomeDir();
  try {
    fs.mkdirSync(home, { recursive: true });
    const lock = path.join(home, '.homelock');
    if (fs.existsSync(lock)) {
      fs.rmSync(lock, { force: true });
      console.log(`[api] removed stale ZAP lock: ${lock}`);
    }
  } catch (err) {
    console.warn(`[api] could not prepare ZAP home dir ${home}: ${err.message}`);
  }
}

function getZapLaunchArgs() {
  // -daemon runs ZAP headless and keeps it running while serving the API. When
  // the server spawns ZAP without an interactive desktop (no window station),
  // ZAP cannot bring up its GUI and, without -daemon, falls back to
  // command-line mode which loads and then immediately terminates — so the API
  // never binds. Daemon mode is what the scanner actually needs (it talks to
  // the ZAP API, not the GUI). -dir isolates our home dir (see getZapHomeDir).
  // -silent stops ZAP making unsolicited network calls (update/add-on checks)
  // on startup — on a fresh home dir those checks otherwise stall the daemon for
  // minutes before it binds the API ("There is/are N newer addons").
  const args = ['-daemon', '-silent', '-dir', `"${getZapHomeDir()}"`];
  if (process.env.ZAP_PORT) args.push('-port', process.env.ZAP_PORT);
  if (process.env.ZAP_API_KEY) args.push('-config', `api.key=${process.env.ZAP_API_KEY}`);
  return args;
}

// Guards against a second launch while a previous one is still booting. The
// daemon takes ~10-20s to bind its API; without this, an impatient re-click (or
// the demo endpoint firing alongside zap/start) spawns a rival instance that
// fights for the same port and home directory, and neither comes online.
let lastZapLaunchAt = 0;
const ZAP_LAUNCH_COOLDOWN_MS = 30000;

function launchZapDesktop() {
  const zapPath = getZapLaunchPath();
  const sinceLast = Date.now() - lastZapLaunchAt;
  if (sinceLast < ZAP_LAUNCH_COOLDOWN_MS) {
    console.log(`[api] ZAP launch skipped: previous launch ${Math.round(sinceLast / 1000)}s ago is still booting (launcher: ${zapPath})`);
    return zapPath;
  }
  lastZapLaunchAt = Date.now();
  clearStaleZapLock();
  console.log(`[api] launching ZAP daemon from: ${zapPath} (home: ${getZapHomeDir()})`);
  launchWindowsGuiApp(zapPath, getZapLaunchArgs());
  return zapPath;
}

// Make sure the ZAP API is reachable before a web assessment tries to drive it.
// If ZAP is offline we launch the headless daemon (same path as the toolchain
// endpoints) and poll until its API binds — it takes ~10-20s to come up. Without
// this the runner's first ZAP call throws and the whole scan fails immediately,
// which reads to the user as the scan "auto-cancelling". ffuf-only profiles skip
// this entirely, which is why they keep working when ZAP is down.
async function ensureZapOnline(scanId) {
  let status = await getZapStatus();
  if (status.online) return status;

  const target = `${status.host}:${status.port}`;
  const zapPath = launchZapDesktop();
  await Scan.findByIdAndUpdate(scanId, {
    $push: { live_logs: `[ZAP] API offline on ${target} — launching headless daemon (${zapPath}). Waiting for it to come online...` }
  }).catch(() => {});

  // Daemon needs ~10-20s to bind; poll up to 60s before giving up.
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    await wait(3000);
    status = await getZapStatus();
    if (status.online) {
      await Scan.findByIdAndUpdate(scanId, {
        $push: { live_logs: `[ZAP] Daemon online (ZAP ${status.version}) on ${target}.` }
      }).catch(() => {});
      return status;
    }
  }

  throw new Error(`ZAP API did not come online on ${target} within 60s. Start OWASP ZAP (or the toolchain ZAP engine) and retry. Last error: ${status.error || 'unreachable'}`);
}

router.get('/toolchain/status', async (req, res) => {
  try {
    res.json(await getToolchainSnapshot());
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/setup-complete', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'User ID is required.' });
    if (!canViewAllData(req.user) && !isOwner(req.user, userId)) {
      return forbidden(res, 'You can only complete setup for your own account.');
    }

    const snapshot = await getToolchainSnapshot();
    const blocking = snapshot.health.filter(item => !item.ok);
    if (blocking.length > 0) {
      return res.status(409).json({
        error: 'Environment is not ready yet.',
        blocking,
        readiness: snapshot.readiness
      });
    }

    const updated = await User.findByIdAndUpdate(
      userId,
      {
        environment_setup_required: false,
        environment_setup_completed: true,
        environment_setup_completed_at: new Date()
      },
      { new: true }
    ).select('-password_hash');

    if (!updated) return res.status(404).json({ error: 'User not found.' });
    res.json({ message: 'Environment setup completed.', user: updated });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Lets a user leave first-use setup without every tool installed. It always
// applies to the caller's own account and does not mark setup as completed.
router.post('/toolchain/setup-skip', async (req, res) => {
  try {
    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { environment_setup_required: false },
      { new: true }
    ).select('-password_hash');
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    res.json({ message: 'Setup skipped.', user: updated });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/labs/start', requireFeature('toolchain'), async (req, res) => {
  try {
    const docker = await ensureDockerDesktopReady();
    const results = [];
    for (const lab of LAB_CONTAINERS) {
      const result = await ensureLabContainer(lab);
      results.push({ lab: lab.key, ok: result.ok, output: firstVersionLine(result.stdout || result.stderr), error: result.error });
    }
    res.json({
      message: docker.launched ? 'Docker Desktop was opened and lab startup was requested.' : 'Lab startup requested.',
      docker,
      results,
      containers: await getContainerStatus()
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/zap/start', requireFeature('toolchain'), async (req, res) => {
  try {
    const zapStatus = await getZapStatus();
    if (zapStatus.online) {
      return res.json({ message: 'ZAP API is already online.', zap: zapStatus });
    }

    const zapPath = launchZapDesktop();

    res.json({ message: 'ZAP scanner engine starting (headless). The API usually comes online within 10-20 seconds — the status will update automatically.', zapPath });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/zap/stop', requireFeature('toolchain'), async (req, res) => {
  try {
    const zapStatus = await getZapStatus();
    if (!zapStatus.online) {
      return res.json({ message: 'ZAP is not running.', zap: zapStatus });
    }

    // Graceful shutdown via the ZAP API — this releases the home-dir lock
    // cleanly, unlike killing the process. The call may error as ZAP tears down
    // the connection mid-response; that still means the shutdown took effect.
    try {
      await zapApi('/JSON/core/action/shutdown/');
    } catch (err) {
      console.log(`[api] ZAP shutdown request completed (connection closed as it stopped): ${err.message}`);
    }

    res.json({ message: 'ZAP shutdown requested. It will go offline within a few seconds.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/toolchain/demo/start', requireFeature('toolchain'), async (req, res) => {
  try {
    const docker = await ensureDockerDesktopReady();
    const labResults = [];
    for (const lab of LAB_CONTAINERS) {
      const result = await ensureLabContainer(lab);
      labResults.push({ lab: lab.key, ok: result.ok, output: firstVersionLine(result.stdout || result.stderr), error: result.error });
    }

    const zapStatus = await getZapStatus();
    let zapLaunchPath = null;
    if (!zapStatus.online) {
      zapLaunchPath = launchZapDesktop();
    }

    res.json({
      message: 'Demo environment startup requested.',
      docker,
      labResults,
      zap: zapStatus.online ? 'Already online' : 'Launch requested',
      zapLaunchPath,
      containers: await getContainerStatus()
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.get('/users', requireFeature('userManagement'), async (req, res) => {
  try {
    const users = await User.find().select('-password_hash');
    res.json(users);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/users', requireAdmin, async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'All fields are required.' });
    }
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists.' });
    }
    const password_hash = await bcrypt.hash(password, 10);
    const newUser = new User({ name, email, password_hash, role });
    await newUser.save();
    
    const userToReturn = newUser.toObject();
    delete userToReturn.password_hash;
    res.status(201).json(userToReturn);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.put('/users/:id/role', requireAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    if (!['admin', 'analyst', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select('-password_hash');
    
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json(updatedUser);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.delete('/users/:id', requireAdmin, async (req, res) => {
  try {
    const deletedUser = await User.findByIdAndDelete(req.params.id);
    if (!deletedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ message: 'User deleted successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Shift Reports
router.get('/reports', async (req, res) => {
  try {
    const userId = getUserId(req.user);
    const role = getRole(req.user);
    const reportQuery = canViewAllData(req.user)
      ? {}
      : role === 'analyst'
        ? { $or: [{ officerId: userId }, { review: true }] }
        : { officerId: userId };

    const reports = await ShiftReport.find(reportQuery)
      .populate('officerId', 'name email role')
      .populate('linkedScans', 'scan_type scan_profile target status started_at')
      .sort({ createdAt: -1 });
    res.json(reports);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/reports', async (req, res) => {
  try {
    const { shiftDateTime, activityLog, review, linkedScans, linkedAlerts, attachments } = req.body;
    const currentUser = await getRequestUser(req);

    if (!currentUser || !shiftDateTime || !activityLog) {
      return res.status(400).json({ error: 'Name, Date, and Activity Log are required.' });
    }

    const safeLinkedScans = Array.isArray(linkedScans) ? linkedScans : [];
    if (!canViewAllData(req.user)) {
      const allowed = await Promise.all(safeLinkedScans.map(scanId => canAccessScan(req.user, scanId)));
      if (allowed.some(value => !value)) {
        return forbidden(res, 'Reports can only link scans in your permitted scope.');
      }
    }

    // Guard attachment size — files are stored inline as base64, so cap them to
    // keep documents reasonable and stay under the JSON body limit.
    const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file
    let safeAttachments = [];
    if (Array.isArray(attachments)) {
      for (const a of attachments) {
        if (!a || !a.filename || !a.dataBase64) continue;
        if (typeof a.size === 'number' && a.size > MAX_FILE_BYTES) {
          return res.status(400).json({ error: `Attachment "${a.filename}" exceeds the 5 MB limit.` });
        }
        safeAttachments.push({
          filename: a.filename,
          mimetype: a.mimetype || 'application/octet-stream',
          size: a.size,
          dataBase64: a.dataBase64
        });
      }
    }

    const newReport = new ShiftReport({
      officerId: currentUser._id,
      officerName: currentUser.name,
      shiftDateTime,
      activityLog,
      review,
      linkedScans: safeLinkedScans,
      linkedAlerts,
      attachments: safeAttachments
    });

    await newReport.save();
    res.status(201).json(newReport);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Policies
const isBlockingPolicy = (policy) => /^(Denied|Closed|Block|Blocked)$/i.test(policy.status || '');

const policyMatchesPort = (policy, portInfo) => {
  if (parseInt(policy.port, 10) !== parseInt(portInfo.port, 10)) return false;

  const policyProtocol = (policy.protocol || '').toLowerCase();
  const portProtocol = (portInfo.protocol || '').toLowerCase();
  const service = (portInfo.service || '').toLowerCase();

  return policyProtocol === portProtocol
    || policyProtocol === service
    || (service && service !== 'unknown' && policyProtocol.includes(service))
    || (policyProtocol && policyProtocol !== 'unknown' && service.includes(policyProtocol));
};

const policyFindingCode = (policy) =>
  `POLICY-${(policy.policy_id || policy._id.toString()).replace(/^#/, '')}-${policy.port}`;

async function removePolicyFindings(policy) {
  const legacyCode = `POLICY-${policy.port}-${(policy.protocol || '').toUpperCase()}`;
  await Vulnerability.deleteMany({
    $or: [
      { policy_id: policy._id },
      { cve_id: policyFindingCode(policy) },
      { cve_id: legacyCode }
    ]
  });
}

async function applyPolicyToExistingDevices(policy) {
  // Reconcile rather than append so changing a policy never leaves stale alerts.
  await removePolicyFindings(policy);
  if (!isBlockingPolicy(policy)) return 0;

  const devices = await Device.find({ 'open_ports.0': { $exists: true } });
  const findings = [];

  for (const device of devices) {
    const matchingPort = (device.open_ports || []).find(portInfo => policyMatchesPort(policy, portInfo));
    if (!matchingPort) continue;

    findings.push({
      scan_id: null,
      device_id: device._id,
      policy_id: policy._id,
      title: `[${policy.policy_id}] Policy Violation: Port ${matchingPort.port} Open`,
      cve_id: policyFindingCode(policy),
      severity_level: policy.violation_risk_level || 'High',
      cvss_score: null, // policy violations have no scanner-derived CVSS
      port: matchingPort.port,
      protocol: matchingPort.protocol || policy.protocol,
      service_name: matchingPort.service || 'Unknown',
      description: `Port ${matchingPort.port} (${matchingPort.protocol || policy.protocol}) is open but policy requires it to be ${policy.status}.`,
      evidence: `Re-evaluated from the latest stored device port listing. Matches policy ID ${policy.policy_id}.`,
      remediation: `Close or filter port ${matchingPort.port} on ${device.ip_address} to comply with the security policy.`
    });
  }

  if (findings.length > 0) await Vulnerability.insertMany(findings);
  return findings.length;
}

router.get('/policies', async (req, res) => {
  try {
    const policies = await Policy.find();
    res.json(policies);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/policies', requireAdmin, async (req, res) => {
  try {
    const { port, protocol } = req.body;
    const existingPolicy = await Policy.findOne({ port, protocol });
    if (existingPolicy) {
      return res.status(400).json({ error: 'A policy with this exact port and protocol already exists.' });
    }
    
    // Assign the policy ID server-side so it's authoritative and collision-free,
    // rather than trusting a client-generated random value.
    const existingIds = await Policy.find({}, 'policy_id').lean();
    let maxSeq = 0;
    for (const p of existingIds) {
      const m = /(\d+)\s*$/.exec(p.policy_id || '');
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
    }
    const generatedId = `#POL-${String(maxSeq + 1).padStart(3, '0')}`;

    const newPolicy = new Policy({
      ...req.body,
      policy_id: generatedId,
      last_action: 'Added',
      last_modified_at: new Date(),
      last_modified: undefined // discard any client-supplied legacy string
    });
    await newPolicy.save();
    await applyPolicyToExistingDevices(newPolicy);
    res.status(201).json(newPolicy);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.put('/policies/:id', requireAdmin, async (req, res) => {
  try {
    const oldPolicy = await Policy.findById(req.params.id);
    if (!oldPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    const { port, protocol } = req.body;
    const existingPolicy = await Policy.findOne({ 
      port, 
      protocol, 
      _id: { $ne: req.params.id } 
    });
    if (existingPolicy) {
      return res.status(400).json({ error: 'A policy with this exact port and protocol already exists.' });
    }

    const updatedPolicy = await Policy.findByIdAndUpdate(
      req.params.id,
      { ...req.body, last_action: 'Modified', last_modified_at: new Date() },
      { new: true }
    );
    if (!updatedPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    await removePolicyFindings(oldPolicy);
    await applyPolicyToExistingDevices(updatedPolicy);

    res.json(updatedPolicy);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.delete('/policies/:id', requireAdmin, async (req, res) => {
  try {
    const deletedPolicy = await Policy.findByIdAndDelete(req.params.id);
    if (!deletedPolicy) {
      return res.status(404).json({ error: 'Policy not found.' });
    }

    // Since the policy is deleted, remove any policy violations associated with it.
    await removePolicyFindings(deletedPolicy);

    res.json({ message: 'Policy deleted successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Bulk delete all policies (also removes all policy-violation vulnerabilities)
router.delete('/policies', requireAdmin, async (req, res) => {
  try {
    await Policy.deleteMany({});
    await Vulnerability.deleteMany({ cve_id: { $regex: /^POLICY-/ } });
    res.json({ message: 'All policies deleted successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// Bulk delete devices. Admin wipes global inventory; other roles clear their account scope.
router.delete('/devices', async (req, res) => {
  try {
    if (canViewAllData(req.user)) {
      await Device.deleteMany({});
      await Vulnerability.deleteMany({});
      await Scan.deleteMany({});
      return res.json({ message: 'All devices deleted successfully.' });
    }

    const userId = getUserId(req.user);
    const scanIds = await Scan.distinct('_id', { triggered_by: userId });
    const [deviceResult, vulnResult, scanResult] = await Promise.all([
      Device.deleteMany({ owner: userId }),
      Vulnerability.deleteMany({
        $or: [
          { owner: userId },
          { scan_id: { $in: scanIds } }
        ]
      }),
      Scan.deleteMany({ triggered_by: userId })
    ]);

    res.json({
      message: 'Your devices, scans, and related findings deleted successfully.',
      deletedDevices: deviceResult.deletedCount || 0,
      deletedScans: scanResult.deletedCount || 0,
      deletedFindings: vulnResult.deletedCount || 0
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// ========== NMAP SCAN ROUTES ========== //

// 1. Start a scan asynchronously
router.post('/scans/start', async (req, res) => {
  try {
    debugLog(`POST /scans/start target=${req.body?.target} type=${req.body?.scanType}`);
    const { target, scanType, scheduledTime } = req.body;
    const currentUser = await getRequestUser(req);
    if (!target) {
      return res.status(400).json({ error: 'Target is required.' });
    }
    if (!isValidTarget(target)) {
      return res.status(400).json({ error: 'Invalid target. Use an IP, CIDR range (e.g. 192.168.1.0/24), hostname, or URL.' });
    }

    // Map each UI option to its metadata and runner
    const SCAN_MAP = {
      'Quick Scan (Ping Sweep)':     { type: 'Quick Scan (Ping Sweep)',          profile: 'Ping Sweep (-sn)',          runner: runQuickScan },
      'Full Discovery Scan':         { type: 'Full Discovery Scan',              profile: 'Multi-Pass Enhanced',       runner: runFullDiscoveryScan },
      'Full Scan (Ports & OS)':      { type: 'Full Scan (Ports & OS)',           profile: 'Service Version + OS (-sV -O)', runner: runFullPortScan },
      'Deep Discovery (Aggressive)': { type: 'Deep Discovery (Aggressive)',      profile: 'Aggressive (-A)',           runner: runDeepDiscoveryScan },
    };

    const isScheduled = scanType === 'Scheduled Scan';
    const effectiveScanType = isScheduled ? 'Full Discovery Scan' : scanType; // Default scheduled scan to Full Discovery
    const config = SCAN_MAP[effectiveScanType] || SCAN_MAP['Quick Scan (Ping Sweep)'];
    
    const initialStatus = isScheduled ? 'Scheduled' : 'Pending';

    const newScan = new Scan({
      scan_type:    effectiveScanType,
      target:       target,
      scan_profile: config.profile,
      triggered_by: req.user.id,
      triggered_by_email: currentUser?.email || null,
      status:       initialStatus,
      progress:     0,
      scheduled_at: isScheduled && scheduledTime ? new Date(scheduledTime) : null,
      started_at:   isScheduled ? null : new Date()
    });

    await newScan.save();

    if (!isScheduled) {
      // Fire and forget — response returns immediately while scan runs in background
      config.runner(newScan._id, target);
    }

    res.status(201).json({
      message: isScheduled ? 'Scan scheduled successfully' : 'Scan started successfully',
      scanId: newScan._id
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});


// 1b. Start a Vulnerability Target scan asynchronously
router.post('/scans/nuclei/start', async (req, res) => {
  try {
    debugLog(`POST /scans/nuclei/start target=${req.body?.target} type=${req.body?.scanType}`);
    const { target, scanType, intensity, selectedDeviceIds } = req.body;
    const currentUser = await getRequestUser(req);
    
    if (!selectedDeviceIds || selectedDeviceIds.length === 0) {
      return res.status(400).json({ error: 'Selected devices are required for targeted vulnerability scans.' });
    }
    if (!await ensureVisibleDeviceSelection(req.user, selectedDeviceIds)) {
      return forbidden(res, 'Selected devices are outside your permitted scope.');
    }

    const NUCLEI_SCAN_MAP = {
      'Smart Quick Scan': 'Targeted Web & Network',
      'Web Validation': 'Web Only',
      'Network Services': 'Network Only',
      'Exposure Review': 'Exposures Only',
      'CVE Detection': 'CVEs Only',
      'DVWA Vulnerability Scan': 'DVWA Lab Context',
      'Juice Shop Vulnerability Scan': 'Juice Shop Lab Context',
      'Deep Validation': 'Full Depth'
    };

    const newScan = new Scan({
      scan_type:    scanType || 'vulnerability',
      target:       target || 'Targeted Context',
      scan_profile: NUCLEI_SCAN_MAP[scanType] || 'Targeted Context',
      triggered_by: req.user.id,
      triggered_by_email: currentUser?.email || null,
      status:       'Pending',
      progress:     0,
      started_at:   new Date(),
      live_logs:    ['[SYS] Initializing templates and resolving targets...']
    });

    await newScan.save();
    
    // Process async natively under process bounds
    runNucleiTargetedScan(newScan._id, req.body);

    res.status(201).json({
      message: 'Nuclei Scan started successfully',
      scanId: newScan._id
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// 1c. Start a combined ffuf + ZAP web assessment asynchronously
router.post('/scans/web-assessment/start', async (req, res) => {
  try {
    debugLog(`POST /scans/web-assessment/start target=${req.body?.target} type=${req.body?.scanType}`);
    const { target, scanType, intensity, selectedDeviceIds, ffufTarget } = req.body;
    const currentUser = await getRequestUser(req);

    if (!selectedDeviceIds || selectedDeviceIds.length === 0) {
      return res.status(400).json({ error: 'Selected devices are required for a web assessment.' });
    }
    if (!await ensureVisibleDeviceSelection(req.user, selectedDeviceIds)) {
      return forbidden(res, 'Selected devices are outside your permitted scope.');
    }

    const webProfile = WEB_ASSESSMENT_PROFILES[scanType] || WEB_ASSESSMENT_PROFILES['Full Web Assessment'];

    const newScan = new Scan({
      scan_type:    scanType || 'Full Web Assessment',
      target:       target || 'Selected Web Assets',
      scan_profile: webProfile.profile,
      triggered_by: req.user.id,
      triggered_by_email: currentUser?.email || null,
      status:       'Pending',
      progress:     0,
      started_at:   new Date(),
      live_logs:    [`[SYS] Initializing ${scanType || 'Full Web Assessment'}...`]
    });

    await newScan.save();

    runWebAssessmentScan(newScan._id, {
      selectedDeviceIds,
      scanType,
      intensity,
      target,
      ffufTarget
    });

    res.status(201).json({
      message: `${scanType || 'Full Web Assessment'} started successfully`,
      scanId: newScan._id
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// 2. Bulk delete scans. Admin clears all scan history; other roles clear their own.
router.delete('/scans', async (req, res) => {
  try {
    if (canViewAllData(req.user)) {
      await Scan.deleteMany({});
      return res.json({ message: 'All scans deleted successfully.' });
    }

    const userId = getUserId(req.user);
    const scanIds = await Scan.distinct('_id', { triggered_by: userId });
    const [scanResult, vulnResult] = await Promise.all([
      Scan.deleteMany({ triggered_by: userId }),
      Vulnerability.deleteMany({ scan_id: { $in: scanIds } })
    ]);

    res.json({
      message: 'Your scan history deleted successfully.',
      deletedScans: scanResult.deletedCount || 0,
      deletedFindings: vulnResult.deletedCount || 0
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// 3. Poll the status of the scan
router.get('/scans/:id/status', async (req, res) => {
  try {
    const scan = await Scan.findById(req.params.id);
    if (!scan) {
      return res.status(404).json({ error: 'Scan not found.' });
    }
    if (!await canAccessScan(req.user, scan)) {
      return forbidden(res, 'You can only view scans in your permitted scope.');
    }
    res.json(scan);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// 2b. Get full scan details (scan + vulns + devices) for the detail view
router.get('/scans/:id/details', async (req, res) => {
  try {
    const scan = await Scan.findById(req.params.id)
      .populate('devices')
      .populate('triggered_by', 'name email role');
    if (!scan) {
      return res.status(404).json({ error: 'Scan not found.' });
    }
    if (!await canAccessScan(req.user, scan)) {
      return forbidden(res, 'You can only view scans in your permitted scope.');
    }
    const vulnerabilities = await Vulnerability.find(await scopedVulnerabilityQuery(req.user, { scan_id: scan._id }))
      .populate('device_id', 'ip_address hostname');
    const scanPayload = scan.toObject();
    if (scan.scan_type === 'Port Scan' && (!scan.devices || scan.devices.length === 0)) {
      const device = await Device.findOne(await scopedDeviceQuery(req.user, { ip_address: scan.target }));
      if (device) scanPayload.devices = [device.toObject()];
    }
    // Policies let the ports view colour-code known ports and flag violations.
    const policies = await Policy.find().lean();
    res.json({ scan: scanPayload, vulnerabilities, policies });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// 3. Cancel an ongoing scan
router.post('/scans/:id/cancel', async (req, res) => {
  try {
    const scanId = req.params.id;
    const scan = await Scan.findById(scanId).select('triggered_by status');
    if (!scan) return res.status(404).json({ error: 'Scan not found.' });
    if (!await canAccessScan(req.user, scan)) {
      return forbidden(res, 'You can only cancel scans in your permitted scope.');
    }
    if (scan.status === 'Cancelled') {
      return res.json({ message: 'Scan already cancelled.', status: scan.status });
    }
    if (scan.status === 'Completed' || scan.status === 'Failed') {
      return res.json({ message: `Scan already ${scan.status.toLowerCase()}.`, status: scan.status });
    }
    const procSet = activeProcesses.get(scanId);

    if (procSet) {
      if (procSet instanceof Set) {
        procSet.forEach(p => {
          try { p.kill(); } catch (e) {}
        });
      } else {
        try { procSet.kill(); } catch (e) {}
      }
      activeProcesses.delete(scanId);
    }

    await Scan.findByIdAndUpdate(scanId, {
      status: 'Cancelled',
      result_summary: 'Scan was manually cancelled by user.',
      ended_at: new Date()
    });

    res.json({ message: 'Scan cancelled successfully' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});



// ─── QUICK SCAN (single pass, plain ping sweep) ────────────────────────────────
async function runQuickScan(scanId, target) {
  try {
    const scanOwner = await getScanOwnerId(scanId);
    console.log('\n==============================================');
    console.log('[QUICK SCAN] Starting single-pass ping sweep');
    console.log('[QUICK SCAN] Target:', target, '| Scan ID:', scanId.toString());

    const runStart = await Scan.updateOne(
      { _id: scanId, status: { $ne: 'Cancelled' } },
      { status: 'Running', progress: 10 }
    );
    if (runStart.modifiedCount === 0) return;

    const args = ['-sn', '-oX', '-', target];
    console.log('[QUICK SCAN] Executing: nmap', args.join(' '));
    const nmapProcess = spawn(NMAP_CMD,args);
    trackProcess(scanId, nmapProcess);

    let xmlOutput = '';
    let errorOutput = '';

    nmapProcess.stdout.on('data', (data) => { xmlOutput += data.toString(); });
    nmapProcess.stderr.on('data', (data) => {
      const line = data.toString().trim();
      if (line) console.log('[QUICK SCAN progress]:', line);
      errorOutput += data.toString();
    });

    nmapProcess.on('error', async (err) => {
      untrackProcess(scanId, nmapProcess);
      console.error('[QUICK SCAN] Failed to start nmap:', err.message);

      await Scan.findByIdAndUpdate(scanId, {
        status: 'Failed',
        error_message: 'Failed to start Nmap. Is it installed and in your PATH? ' + err.message,
        ended_at: new Date()
      });
    });

    nmapProcess.on('close', async (code) => {
      untrackProcess(scanId, nmapProcess);
      console.log('[QUICK SCAN] Process exited with code:', code);


      if (code !== 0) {
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'Nmap exited with code ' + code + '. Error: ' + errorOutput,
          ended_at: new Date()
        });
        return;
      }

      await Scan.findByIdAndUpdate(scanId, { progress: 50 });

      if (xmlOutput.length < 10) {
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'Nmap produced no output. Is it installed? Run "nmap --version" to check.',
          ended_at: new Date()
        });
        return;
      }

      const parser = new xml2js.Parser();
      parser.parseString(xmlOutput, async (err, result) => {
        if (err) {
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Failed',
            error_message: 'XML parsing failed: ' + err.message,
            ended_at: new Date()
          });
          notifyScanUser(scanId);
          return;
        }

        try {
          const hosts = (result && result.nmaprun && result.nmaprun.host) ? result.nmaprun.host : [];
          console.log('[QUICK SCAN] Host entries in XML:', hosts.length);

          let discoveredCount = 0;
          const discoveredDeviceIds = [];

          for (const host of hosts) {
            const statusNode = host.status && host.status[0];
            if (!statusNode || statusNode.$.state !== 'up') continue;

            const addressNodes = host.address || [];
            const ipv4Node = addressNodes.find(a => a.$.addrtype === 'ipv4');
            if (!ipv4Node) continue;

            const ipAddress  = ipv4Node.$.addr;
            const macNode    = addressNodes.find(a => a.$.addrtype === 'mac');
            const macAddress = macNode ? macNode.$.addr : 'Unknown';
            const vendor     = (macNode && macNode.$.vendor) ? macNode.$.vendor : 'Unknown';

            let hostname = 'Unknown';
            if (host.hostnames && host.hostnames[0] && host.hostnames[0].hostname) {
              hostname = host.hostnames[0].hostname[0].$.name || 'Unknown';
            }

            console.log('[QUICK SCAN] Device:', ipAddress, '| MAC:', macAddress, '| Vendor:', vendor);
            discoveredCount++;

            const device = await Device.findOneAndUpdate(
              deviceIdentityQuery(ipAddress, scanOwner),
              { mac_address: macAddress, hostname, status: 'Online',
                operating_system: vendor !== 'Unknown' ? vendor : 'Unknown OS',
                device_type: 'Unknown', owner: scanOwner, last_seen: new Date() },
              { new: true, upsert: true }
            );
            discoveredDeviceIds.push(device._id);
          }

          console.log('[QUICK SCAN] Done. Devices saved:', discoveredCount);
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Completed', progress: 100,
            result_summary: `Discovered ${discoveredCount} active device(s).`,
            devices: discoveredDeviceIds, ended_at: new Date()
          });
          notifyScanUser(scanId);
        } catch (dbError) {
          console.error('[QUICK SCAN] DB error:', dbError.message);
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Failed', error_message: 'Database Error: ' + dbError.message, ended_at: new Date()
          });
          notifyScanUser(scanId);
        }
      });
    });
  } catch (error) {
    console.error('[QUICK SCAN] Fatal error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed', error_message: 'Runner Error: ' + error.message, ended_at: new Date()
    });
    notifyScanUser(scanId);
  }
}


// ─── DEEP DISCOVERY (Aggressive) — runs sequentially on all found devices ──────────────────────────
async function runDeepDiscoveryScan(scanId, target) {
  try {
    const label = 'DEEP DISCOVERY';
    const scanOwner = await getScanOwnerId(scanId);
    console.log(`\n==============================================`);
    console.log(`[${label}] Starting discovery-first phase for ${target} | Scan ID: ${scanId.toString()}`);

    await Scan.findByIdAndUpdate(scanId, { status: 'Running', progress: 5 });

    // --- PHASE 1: DISCOVERY (5 PASSES) --- //
    const passResults = [];
    for (let pass = 1; pass <= 5; pass++) {
      console.log(`[${label}] ── Discovery Phase Pass ${pass} of 5 ──`);
      const { hosts, fatalError } = await executeNmapScan(target, null); // Don't bind activeProcesses to the pre-scan here

      if (fatalError && pass === 1) {
        console.error(`[${label}] Failed during discovery:`, fatalError);
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'Failed to discover hosts: ' + fatalError,
          ended_at: new Date()
        });
        return;
      }
      passResults.push(hosts);
      await Scan.findByIdAndUpdate(scanId, { progress: 5 + (pass * 3) });
      if (pass < 5) await new Promise(r => setTimeout(r, 2000));
    }

    const mergedDevices = mergeHosts(...passResults);
    const upIps = mergedDevices.map(d => d.ipAddress).filter(Boolean);
    const uniqueUps = Array.from(new Set(upIps));

    if (uniqueUps.length === 0) {
      console.log(`[${label}] No active devices found after discovery phase.`);
      await Scan.findByIdAndUpdate(scanId, {
        status: 'Completed',
        progress: 100,
        result_summary: `Found 0 active device(s) in discovery phase. Scan aborted.`,
        devices: [],
        ended_at: new Date()
      });
      return;
    }

    console.log(`[${label}] Discovery phase found ${uniqueUps.length} active IP(s). Running sequential aggressive scans.`);

    // --- PHASE 2: SEQUENTIAL SCANS --- //
    let discoveredCount = 0;
    let totalViolations = 0;
    const discoveredDeviceIds = [];

    const blockedPolicies = await Policy.find({
      status: { $regex: /^(Denied|Closed|Block|Blocked)$/i }
    });

    for (let i = 0; i < uniqueUps.length; i++) {
        const ipAddress = uniqueUps[i];
        console.log(`[${label}] Scanning host ${i+1}/${uniqueUps.length}: ${ipAddress}`);
        
        const currentProgress = Math.floor(20 + ((i / uniqueUps.length) * 75));
        await Scan.findByIdAndUpdate(scanId, { progress: currentProgress });

        const command = ['-A', '--open', '-T4', '-oX', '-', ipAddress];
        
        const { code, xmlOutput, errorOutput, aborted } = await new Promise((resolve) => {
             const nmapProcess = spawn(NMAP_CMD,command);
             trackProcess(scanId, nmapProcess);

             let xml = '';
             let errStr = '';
             nmapProcess.stdout.on('data', d => { xml += d.toString(); });
             nmapProcess.stderr.on('data', d => { errStr += d.toString(); });
             
             // Check if scan was cancelled
             const checkCancel = setInterval(() => {
                 if (!activeProcesses.has(scanId.toString())) {
                     clearInterval(checkCancel);
                     
                     // Ensure process is actually killed if mapping was removed
                     try { nmapProcess.kill(); } catch (e) {}
                     resolve({ code: null, xmlOutput: '', errorOutput: '', aborted: true });
                 }
             }, 1000);

             nmapProcess.on('error', (err) => {
                 clearInterval(checkCancel);
                 untrackProcess(scanId, nmapProcess);
                 resolve({ code: -1, xmlOutput: '', errorOutput: err.message, aborted: false });
             });

             nmapProcess.on('close', (c) => {
                 clearInterval(checkCancel);
                 untrackProcess(scanId, nmapProcess);
                 resolve({ code: c, xmlOutput: xml, errorOutput: errStr, aborted: false });
             });
        });

        if (aborted) {
             console.log(`[${label}] Scan was aborted manually.`);
             return; 
        }

        if (code !== 0) {
             console.warn(`[${label}] Nmap exited with code ${code} for ${ipAddress}. Skipping.`);
             continue;
        }

        if (xmlOutput.length < 10) continue;

        const parser = new xml2js.Parser();
        const result = await new Promise((res, rej) => {
            parser.parseString(xmlOutput, (err, r) => err ? rej(err) : res(r));
        }).catch(() => null);

        if (!result) continue;

        const hosts = (result.nmaprun && result.nmaprun.host) ? result.nmaprun.host : [];
        if (!hosts.length) continue;

        const hostNode = hosts[0];
        const statusNode = hostNode.status && hostNode.status[0];
        if (!statusNode || statusNode.$.state !== 'up') continue;

        const addressNodes = hostNode.address || [];
        const macNode    = addressNodes.find(a => a.$.addrtype === 'mac');
        const macAddress = macNode ? macNode.$.addr    : 'Unknown';
        const vendor     = macNode ? (macNode.$.vendor || 'Unknown') : 'Unknown';

        let hostname = 'Unknown';
        if (hostNode.hostnames && hostNode.hostnames[0] && hostNode.hostnames[0].hostname) {
             hostname = hostNode.hostnames[0].hostname[0].$.name || 'Unknown';
        }

        let detectedOS = null;
        if (hostNode.os && hostNode.os[0] && hostNode.os[0].osmatch) {
             const best = hostNode.os[0].osmatch.sort(
                  (a, b) => parseInt(b.$.accuracy, 10) - parseInt(a.$.accuracy, 10)
             )[0];
             if (best) detectedOS = best.$.name;
        }

        const rawPorts = (hostNode.ports && hostNode.ports[0] && hostNode.ports[0].port) || [];
        const openPorts = rawPorts
             .filter(p => p.state && p.state[0] && p.state[0].$.state === 'open')
             .map(p => ({
                  port:     parseInt(p.$.portid, 10),
                  protocol: p.$.protocol || 'tcp',
                  state:    'Open',
                  service:  p.service && p.service[0] ? (p.service[0].$.name || 'Unknown') : 'Unknown',
                  version:  p.service && p.service[0]
                            ? [p.service[0].$.product, p.service[0].$.version].filter(Boolean).join(' ') || '—'
                            : '—',
             }));

        discoveredCount++;

        const deviceUpdate = {
             mac_address: macAddress,
             hostname:    hostname !== 'Unknown' ? hostname : undefined,
             status:      'Online',
             open_ports:  openPorts,
             owner:       scanOwner,
             last_seen:   new Date()
        };
        if (detectedOS) deviceUpdate.operating_system = detectedOS;
        else if (vendor !== 'Unknown') deviceUpdate.operating_system = vendor;

        Object.keys(deviceUpdate).forEach(k => deviceUpdate[k] === undefined && delete deviceUpdate[k]);

        const device = await Device.findOneAndUpdate(
             deviceIdentityQuery(ipAddress, scanOwner),
             deviceUpdate,
             { new: true, upsert: true }
        );
        discoveredDeviceIds.push(device._id);

        await Vulnerability.deleteMany({
             device_id: device._id,
             cve_id: { $regex: /^POLICY-/ }
        });

        const newVulns = [];
        for (const portInfo of openPorts) {
             const matched = blockedPolicies.find(p => {
                  if (p.port !== portInfo.port) return false;
                  const pl = (p.protocol || '').toLowerCase();
                  const pr = (portInfo.protocol || '').toLowerCase();
                  const sv = (portInfo.service || '').toLowerCase();
                  return pl === pr || pl === sv || (sv !== 'unknown' && sv !== '' && pl.includes(sv)) || (pl !== 'unknown' && pl !== '' && sv.includes(pl));
             });
             if (matched) {
                  newVulns.push({
                       scan_id:        scanId,
                       device_id:      device._id,
                       policy_id:      matched._id,
                       owner:          scanOwner,
                       title:          `[${matched.policy_id}] Policy Violation: Port ${portInfo.port} Open`,
                       cve_id:         `POLICY-${(matched.policy_id || '').replace(/^#/, '')}-${portInfo.port}`,
                       severity_level: matched.violation_risk_level || 'High',
                       cvss_score:     null, // policy violations have no scanner-derived CVSS
                       port:           portInfo.port,
                       protocol:       portInfo.protocol,
                       service_name:   portInfo.service,
                       description:    `Port ${portInfo.port} (${portInfo.protocol}) is open but policy requires it to be ${matched.status}.`,
                       evidence:       `Detected via Deep Discovery. Policy ID: ${matched.policy_id}.`,
                       remediation:    `Close or filter port ${portInfo.port} on ${ipAddress} to comply with your security policies.`
                  });
             }
        }
        if (newVulns.length > 0) {
             await Vulnerability.insertMany(newVulns);
             totalViolations += newVulns.length;
        }
    }

    console.log(`[${label}] Done. Devices: ${discoveredCount} | Policy violations: ${totalViolations}`);

    await Scan.findByIdAndUpdate(scanId, {
      status:         'Completed',
      progress:       100,
      result_summary: `Deep Discovery executed on ${discoveredCount} device(s) producing ${totalViolations} policy violation(s).`,
      devices:        discoveredDeviceIds,
      ended_at:       new Date()
    });
    notifyScanUser(scanId);

  } catch (error) {
    console.error('[DEEP DISCOVERY] Fatal error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed', error_message: 'Runner Error: ' + error.message, ended_at: new Date()
    });
    notifyScanUser(scanId);
  }
}

/**
 * _runRangePortScan — shared engine for Full Scan and Deep Discovery.
 * Runs nmap on a whole range, parses every host node, upserts Devices with
 * open_ports, and applies policy-violation checks across all hosts.
 */
async function _runRangePortScan(scanId, target, { label, command, profile }) {
  try {
    const scanOwner = await getScanOwnerId(scanId);
    console.log(`\n==============================================`);
    console.log(`[${label}] Starting discovery-first phase for ${target} | Scan ID: ${scanId.toString()}`);

    await Scan.findByIdAndUpdate(scanId, { status: 'Running', progress: 5 });

    // --- PHASE 1: DISCOVERY (5 PASSES) --- //
    const passResults = [];
    for (let pass = 1; pass <= 5; pass++) {
      console.log(`[${label}] ── Discovery Phase Pass ${pass} of 5 ──`);
      const { hosts, fatalError } = await executeNmapScan(target, scanId);

      if (fatalError && pass === 1) {
        console.error(`[${label}] Failed during discovery:`, fatalError);
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'Failed to discover hosts: ' + fatalError,
          ended_at: new Date()
        });
        return;
      }
      passResults.push(hosts);
      
      const progressAfterPass = 5 + (pass * 3); 
      await Scan.findByIdAndUpdate(scanId, { progress: progressAfterPass });

      if (pass < 5) await new Promise(r => setTimeout(r, 2000));
    }

    const mergedDevices = mergeHosts(...passResults);
    const upIps = mergedDevices.map(d => d.ipAddress).filter(Boolean);
    const uniqueUps = Array.from(new Set(upIps));

    if (uniqueUps.length === 0) {
      console.log(`[${label}] No active devices found after discovery phase.`);
      await Scan.findByIdAndUpdate(scanId, {
        status: 'Completed',
        progress: 100,
        result_summary: `Found 0 active device(s) in discovery phase. Scan aborted.`,
        devices: [],
        ended_at: new Date()
      });
      return;
    }

    console.log(`[${label}] Discovery phase found ${uniqueUps.length} active IP(s). Saving to temp file.`);
    await Scan.findByIdAndUpdate(scanId, { progress: 20 });

    const tempFile = path.join(__dirname, `../temp_targets_${scanId}.txt`);
    fs.writeFileSync(tempFile, uniqueUps.join('\n'));

    // Replace the raw target with our input list in the command array
    const targetIdx = command.indexOf(target);
    if (targetIdx !== -1) {
      command.splice(targetIdx, 1);
    }
    command.push('-iL', tempFile);

    // --- PHASE 2: TARGETED PORT SCAN --- //
    console.log(`[${label}] Executing targeted nmap scan: nmap ${command.join(' ')}`);
    const nmapProcess = spawn(NMAP_CMD,command);
    trackProcess(scanId, nmapProcess);

    let xmlOutput = '';
    let errorOutput = '';

    nmapProcess.stdout.on('data', (d) => { xmlOutput += d.toString(); });
    nmapProcess.stderr.on('data', (d) => {
      const line = d.toString().trim();
      if (line) console.log(`[${label} progress]:`, line);
      errorOutput += d.toString();
    });

    nmapProcess.on('error', async (err) => {
      untrackProcess(scanId, nmapProcess);
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
      console.error(`[${label}] Failed to start nmap:`, err.message);
      await Scan.findByIdAndUpdate(scanId, {
        status: 'Failed',
        error_message: 'Failed to start Nmap. Is it installed? ' + err.message,
        ended_at: new Date()
      });
      notifyScanUser(scanId);
    });

    nmapProcess.on('close', async (code) => {
      untrackProcess(scanId, nmapProcess);
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
      console.log(`[${label}] Nmap exited with code:`, code);

      if (code !== 0) {
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: `Nmap exited with code ${code}. This scan type (-sV/-A) may require Administrator/root. Error: ${errorOutput.trim().substring(0, 300)}`,
          ended_at: new Date()
        });
        notifyScanUser(scanId);
        return;
      }

      await Scan.findByIdAndUpdate(scanId, { progress: 55 });

      if (xmlOutput.length < 10) {
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'Nmap produced no output. Check that the target is reachable.',
          ended_at: new Date()
        });
        notifyScanUser(scanId);
        return;
      }

      const parser = new xml2js.Parser();
      parser.parseString(xmlOutput, async (err, result) => {
        if (err) {
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Failed', error_message: 'XML parse error: ' + err.message, ended_at: new Date()
          });
          notifyScanUser(scanId);
          return;
        }

        try {
          const hosts = (result && result.nmaprun && result.nmaprun.host) ? result.nmaprun.host : [];
          console.log(`[${label}] Hosts in XML:`, hosts.length);

          await Scan.findByIdAndUpdate(scanId, { progress: 65 });

          // Fetch all blocked policies once for policy violation checks
          const blockedPolicies = await Policy.find({
            status: { $regex: /^(Denied|Closed|Block|Blocked)$/i }
          });

          let discoveredCount = 0;
          let totalViolations = 0;
          const discoveredDeviceIds = [];

          for (const hostNode of hosts) {
            const statusNode = hostNode.status && hostNode.status[0];
            if (!statusNode || statusNode.$.state !== 'up') continue;

            // ── IP ────────────────────────────────────────────────────────────
            const addressNodes = hostNode.address || [];
            const ipv4Node = addressNodes.find(a => a.$.addrtype === 'ipv4');
            if (!ipv4Node) continue;
            const ipAddress = ipv4Node.$.addr;

            // ── MAC & Vendor ──────────────────────────────────────────────────
            const macNode    = addressNodes.find(a => a.$.addrtype === 'mac');
            const macAddress = macNode ? macNode.$.addr    : 'Unknown';
            const vendor     = macNode ? (macNode.$.vendor || 'Unknown') : 'Unknown';

            // ── Hostname ──────────────────────────────────────────────────────
            let hostname = 'Unknown';
            if (hostNode.hostnames && hostNode.hostnames[0] && hostNode.hostnames[0].hostname) {
              hostname = hostNode.hostnames[0].hostname[0].$.name || 'Unknown';
            }

            // ── OS guess ──────────────────────────────────────────────────────
            let detectedOS = null;
            if (hostNode.os && hostNode.os[0] && hostNode.os[0].osmatch) {
              const best = hostNode.os[0].osmatch.sort(
                (a, b) => parseInt(b.$.accuracy, 10) - parseInt(a.$.accuracy, 10)
              )[0];
              if (best) detectedOS = best.$.name;
            }

            // ── Open Ports ────────────────────────────────────────────────────
            const rawPorts = (hostNode.ports && hostNode.ports[0] && hostNode.ports[0].port) || [];
            const openPorts = rawPorts
              .filter(p => p.state && p.state[0] && p.state[0].$.state === 'open')
              .map(p => ({
                port:     parseInt(p.$.portid, 10),
                protocol: p.$.protocol || 'tcp',
                state:    'Open',
                service:  p.service && p.service[0] ? (p.service[0].$.name || 'Unknown') : 'Unknown',
                version:  p.service && p.service[0]
                          ? [p.service[0].$.product, p.service[0].$.version].filter(Boolean).join(' ') || '—'
                          : '—',
              }));

            console.log(`[${label}] Host: ${ipAddress} | OS: ${detectedOS || 'unknown'} | Open ports: ${openPorts.length}`);
            discoveredCount++;

            // ── Upsert Device ─────────────────────────────────────────────────
            const deviceUpdate = {
              mac_address: macAddress,
              hostname:    hostname !== 'Unknown' ? hostname : undefined,
              status:      'Online',
              open_ports:  openPorts,
              owner:       scanOwner,
              last_seen:   new Date()
            };
            // OS: prefer actual detection over vendor
            if (detectedOS) deviceUpdate.operating_system = detectedOS;
            else if (vendor !== 'Unknown') deviceUpdate.operating_system = vendor;

            // Strip undefined fields
            Object.keys(deviceUpdate).forEach(k => deviceUpdate[k] === undefined && delete deviceUpdate[k]);

            const device = await Device.findOneAndUpdate(
              deviceIdentityQuery(ipAddress, scanOwner),
              deviceUpdate,
              { new: true, upsert: true }
            );
            discoveredDeviceIds.push(device._id);

            // ── Policy violations ─────────────────────────────────────────────
            // Clear previous policy violations for this device
            await Vulnerability.deleteMany({
              device_id: device._id,
              cve_id: { $regex: /^POLICY-/ }
            });

            const newVulns = [];
            for (const portInfo of openPorts) {
              const matched = blockedPolicies.find(p => {
                if (p.port !== portInfo.port) return false;
                const pl = (p.protocol || '').toLowerCase();
                const pr = (portInfo.protocol || '').toLowerCase();
                const sv = (portInfo.service || '').toLowerCase();
                return pl === pr || pl === sv || (sv !== 'unknown' && sv !== '' && pl.includes(sv)) || (pl !== 'unknown' && pl !== '' && sv.includes(pl));
              });
              if (matched) {
                newVulns.push({
                  scan_id:        scanId,
                  device_id:      device._id,
                  policy_id:      matched._id,
                  owner:          scanOwner,
                  title:          `[${matched.policy_id}] Policy Violation: Port ${portInfo.port} Open`,
                  cve_id:         `POLICY-${(matched.policy_id || '').replace(/^#/, '')}-${portInfo.port}`,
                  severity_level: matched.violation_risk_level || 'High',
                  cvss_score:     null, // policy violations have no scanner-derived CVSS
                  port:           portInfo.port,
                  protocol:       portInfo.protocol,
                  service_name:   portInfo.service,
                  description:    `Port ${portInfo.port} (${portInfo.protocol}) is open but policy requires it to be ${matched.status}.`,
                  evidence:       `Detected via ${profile}. Policy ID: ${matched.policy_id}.`,
                  remediation:    `Close or filter port ${portInfo.port} on ${ipAddress} to comply with your security policies.`
                });
              }
            }
            if (newVulns.length > 0) {
              await Vulnerability.insertMany(newVulns);
              totalViolations += newVulns.length;
            }
          }

          console.log(`[${label}] Done. Devices: ${discoveredCount} | Policy violations: ${totalViolations}`);

          await Scan.findByIdAndUpdate(scanId, {
            status:         'Completed',
            progress:       100,
            result_summary: `Discovered ${discoveredCount} device(s) with ${totalViolations} policy violation(s).`,
            devices:        discoveredDeviceIds,
            ended_at:       new Date()
          });
          notifyScanUser(scanId);

        } catch (dbErr) {
          console.error(`[${label}] DB error:`, dbErr.message);
          await Scan.findByIdAndUpdate(scanId, {
            status: 'Failed', error_message: 'DB Error: ' + dbErr.message, ended_at: new Date()
          });
          notifyScanUser(scanId);
        }
      });
    });

  } catch (error) {
    console.error(`[${label}] Fatal error:`, error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed', error_message: 'Runner Error: ' + error.message, ended_at: new Date()
    });
  }
}

// ─── FULL DISCOVERY SCAN helpers ──────────────────────────────────────────────

/**
 * executeNmapScan(target, flags) — runs ONE nmap discovery pass.
 *
 * Uses a Windows-safe flag set that works WITHOUT Administrator.
 *   -sn           → host discovery only, no port scan
 *   -PE           → ICMP echo request (standard ping)
 *   -PP           → ICMP timestamp request (catches hosts that block echo)
 *   -T4           → aggressive timing template
 *   --max-retries 3  → retry each probe 3× before giving up
 *   --host-timeout 8s → cap per-host wait so slow hosts don't stall the scan
 *
 * NOTE: -PR (ARP), -PS, -PA (TCP SYN/ACK probes) all require root/Administrator
 * on Windows and are intentionally omitted to avoid silent failures.
 */
function executeNmapScan(target, scanId) {
  return new Promise((resolve) => {
    const args = [
      '-sn',
      '-oX', '-',
      target
    ];

    console.log('[FULL SCAN] Executing: nmap', args.join(' '));
    const nmapProcess = spawn(NMAP_CMD,args);
    if (scanId) trackProcess(scanId, nmapProcess);

    let xmlOutput = '';
    let errorOutput = '';

    nmapProcess.stdout.on('data', (data) => { xmlOutput += data.toString(); });
    nmapProcess.stderr.on('data', (data) => {
      const line = data.toString().trim();
      if (line) console.log('[FULL SCAN progress]:', line);
      errorOutput += data.toString();
    });

    // If nmap isn't found at all, reject so the caller can fail fast
    nmapProcess.on('error', (err) => {
      if (scanId) activeProcesses.delete(scanId.toString());
      resolve({ hosts: [], fatalError: 'Failed to start Nmap: ' + err.message });
    });

    nmapProcess.on('close', (code) => {
      if (scanId) activeProcesses.delete(scanId.toString());
      console.log('[FULL SCAN] Pass exited with code:', code, '| XML length:', xmlOutput.length);

      if (code !== 0) {
        console.warn('[FULL SCAN] Non-zero exit (code ' + code + '). stderr:', errorOutput.trim().substring(0, 300));
        // Try to parse whatever XML we may have collected before the error
      }

      if (xmlOutput.length < 10) {
        console.warn('[FULL SCAN] No usable XML output from this pass — skipping.');
        return resolve({ hosts: [], fatalError: null });
      }

      const parser = new xml2js.Parser();
      parser.parseString(xmlOutput, (err, result) => {
        if (err) {
          console.warn('[FULL SCAN] XML parse error:', err.message);
          return resolve({ hosts: [], fatalError: null });
        }
        const hosts = (result && result.nmaprun && result.nmaprun.host) ? result.nmaprun.host : [];
        console.log('[FULL SCAN] Pass found', hosts.length, 'host(s) in XML.');
        resolve({ hosts, fatalError: null });
      });
    });
  });
}

/**
 * mergeHosts(...arrays) — merges any number of raw nmap host arrays and
 * deduplicates by IP address, keeping the richest value for each field.
 */
function mergeHosts(...arrays) {
  const parse = (host) => {
    const statusNode = host.status && host.status[0];
    if (!statusNode || statusNode.$.state !== 'up') return null;

    const addressNodes = host.address || [];
    const ipv4Node = addressNodes.find(a => a.$.addrtype === 'ipv4');
    if (!ipv4Node) return null;

    const ipAddress  = ipv4Node.$.addr;
    const macNode    = addressNodes.find(a => a.$.addrtype === 'mac');
    const macAddress = macNode ? macNode.$.addr : 'Unknown';
    const vendor     = macNode ? (macNode.$.vendor || 'Unknown') : 'Unknown';

    let hostname = 'Unknown';
    if (host.hostnames && host.hostnames[0] && host.hostnames[0].hostname) {
      hostname = host.hostnames[0].hostname[0].$.name || 'Unknown';
    }

    return { ipAddress, macAddress, vendor, hostname };
  };

  const map = new Map();

  for (const hostArray of arrays) {
    for (const host of hostArray) {
      const parsed = parse(host);
      if (!parsed) continue;

      const existing = map.get(parsed.ipAddress);
      if (!existing) {
        map.set(parsed.ipAddress, parsed);
      } else {
        // Prefer the richer value for every field
        map.set(parsed.ipAddress, {
          ipAddress:  parsed.ipAddress,
          macAddress: existing.macAddress !== 'Unknown' ? existing.macAddress : parsed.macAddress,
          vendor:     existing.vendor     !== 'Unknown' ? existing.vendor     : parsed.vendor,
          hostname:   existing.hostname   !== 'Unknown' ? existing.hostname   : parsed.hostname,
        });
      }
    }
  }

  return [...map.values()];
}

// ─── FULL DISCOVERY SCAN — 3-pass with deduplication ─────────────────────────
async function runFullDiscoveryScan(scanId, target) {
  try {
    const scanOwner = await getScanOwnerId(scanId);
    console.log('\n==============================================');
    console.log('[FULL SCAN] STARTING 5-PASS DISCOVERY SCAN');
    console.log('[FULL SCAN] Target:', target, '| Scan ID:', scanId.toString());

    await Scan.findByIdAndUpdate(scanId, { status: 'Running', progress: 5 });

    const passResults = [];

    for (let pass = 1; pass <= 5; pass++) {
      console.log(`\n[FULL SCAN] ── Pass ${pass} of 5 ${'─'.repeat(40)}`);

      const { hosts, fatalError } = await executeNmapScan(target, scanId);

      // If nmap isn't installed at all, fail immediately on pass 1
      if (fatalError && pass === 1) {
        console.error('[FULL SCAN] Fatal error on pass 1:', fatalError);
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: fatalError,
          ended_at: new Date()
        });
        notifyScanUser(scanId);
        return;
      }

      passResults.push(hosts);
      console.log(`[FULL SCAN] Pass ${pass} done — ${hosts.length} host(s) found.`);

      // Update progress evenly across passes
      const progressAfterPass = [21, 37, 53, 69, 85][pass - 1];
      await Scan.findByIdAndUpdate(scanId, { progress: progressAfterPass });

      // Wait between passes (skip delay after the last pass)
      if (pass < 5) {
        const delay = 2500;
        console.log(`[FULL SCAN] Waiting ${delay}ms before pass ${pass + 1}…`);
        await new Promise(r => setTimeout(r, delay));
      }
    }

    // ── Merge all passes & deduplicate ────────────────────────────────────
    const mergedDevices = mergeHosts(...passResults);
    console.log(
      `\n[FULL SCAN] Merge complete: ${mergedDevices.length} unique device(s)`
    );

    if (mergedDevices.length === 0) {
      const totalRaw = passResults.reduce((s, p) => s + p.length, 0);
      if (totalRaw === 0) {
        await Scan.findByIdAndUpdate(scanId, {
          status: 'Failed',
          error_message: 'No devices found across all 5 passes. Check the target range and ensure nmap is installed.',
          ended_at: new Date()
        });
        notifyScanUser(scanId);
        return;
      }
    }

    // ── Write to MongoDB (single batch) ─────────────────────────────────────
    await Scan.findByIdAndUpdate(scanId, { progress: 85 });

    let discoveredCount = 0;
    const discoveredDeviceIds = [];

    for (const d of mergedDevices) {
      console.log('[FULL SCAN] Upserting:', d.ipAddress, '| MAC:', d.macAddress, '| Vendor:', d.vendor, '| Host:', d.hostname);
      discoveredCount++;

      const device = await Device.findOneAndUpdate(
        deviceIdentityQuery(d.ipAddress, scanOwner),
        {
          mac_address:      d.macAddress,
          hostname:         d.hostname,
          status:           'Online',
          operating_system: d.vendor !== 'Unknown' ? d.vendor : 'Unknown OS',
          device_type:      'Unknown',
          owner:            scanOwner,
          last_seen:        new Date()
        },
        { new: true, upsert: true }
      );
      discoveredDeviceIds.push(device._id);
    }

    console.log('[FULL SCAN] Complete. Total unique devices saved:', discoveredCount);

    await Scan.findByIdAndUpdate(scanId, {
      status:         'Completed',
      progress:       100,
      result_summary: `Full Discovery: found ${discoveredCount} unique device(s) across 5 passes.`,
      devices:        discoveredDeviceIds,
      ended_at:       new Date()
    });
    notifyScanUser(scanId);

  } catch (error) {
    console.error('[FULL SCAN] Fatal runner error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status:        'Failed',
      error_message: 'Runner Error: ' + error.message,
      ended_at:      new Date()
    });
    notifyScanUser(scanId);
  }
}

// ─── PORT SCAN ROUTES ──────────────────────────────────────────────────────────


// 1. Start a port scan on a single device IP
router.post('/scans/portscan', async (req, res) => {
  try {
    debugLog(`POST /scans/portscan target=${req.body?.target}`);
    const { target, deviceId } = req.body;
    if (deviceId && !await canAccessDevice(req.user, deviceId)) {
      return forbidden(res, 'Selected device is outside your permitted scope.');
    }
    if (!target) return res.status(400).json({ error: 'Target IP is required.' });
    if (!isValidTarget(target)) {
      return res.status(400).json({ error: 'Invalid target. Use an IP, CIDR range, hostname, or URL.' });
    }

    const activePortScanQuery = {
      scan_type: 'Port Scan',
      triggered_by: req.user.id,
      status: { $in: ['Pending', 'Running'] },
      ...(deviceId
        ? { $or: [{ target }, { devices: deviceId }] }
        : { target })
    };

    const existingScan = await Scan.findOne(activePortScanQuery).select('_id status');
    if (existingScan) {
      return res.status(200).json({
        message: 'Port scan already running',
        scanId: existingScan._id,
        status: existingScan.status,
        reused: true
      });
    }

    const newScan = new Scan({
      scan_type: 'Port Scan',
      target: target,
      scan_profile: 'Service Version',
      triggered_by: req.user.id,
      devices: deviceId ? [deviceId] : [],
      status: 'Pending',
      progress: 0,
      started_at: new Date()
    });
    await newScan.save();

    // Fire and forget — don't await
    runPortScan(newScan._id, target, deviceId);

    res.status(201).json({ message: 'Port scan started', scanId: newScan._id });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

/**
 * SHARED HELPER: probePortsAndOS
 * 
 * Probes a single IP for all ports with service/version detection and OS detection.
 * Used by both Device Details port scan and Full Scan (Ports & OS).
 * 
 * Returns: { device, violationCount, error }
 *   - device: upserted Device document
 *   - violationCount: number of policy violations created
 *   - error: error message if any
 */
async function probePortsAndOS(scanId, target, deviceId, label = 'PORT SCAN') {
  return new Promise(async (resolve) => {
    try {
      const scanOwner = await getScanOwnerId(scanId);
      console.log(`\n[${label}] Probing: ${target}`);
      
      // Run: nmap -p- (all ports) -sV (service version) -O (OS detection) --open (filter to open only)
      const nmapProcess = spawn(NMAP_CMD,['-p-', '-sV', '-O', '--open', '-oX', '-', target]);
      trackProcess(scanId, nmapProcess);

      let xmlOutput = '';
      let errorOutput = '';

      nmapProcess.stdout.on('data', (data) => { xmlOutput += data.toString(); });
      nmapProcess.stderr.on('data', (data) => {
        const line = data.toString().trim();
        if (line) console.log(`[${label} progress]:`, line);
        errorOutput += data.toString();
      });

      nmapProcess.on('error', async (err) => {
        untrackProcess(scanId, nmapProcess);
        console.error(`[${label}] Failed to start nmap:`, err.message);
        resolve({ device: null, violationCount: 0, error: `Failed to start nmap: ${err.message}` });
      });

      nmapProcess.on('close', async (code) => {
        untrackProcess(scanId, nmapProcess);
        console.log(`[${label}] Nmap exited with code:`, code);

        if (code !== 0) {
          return resolve({ device: null, violationCount: 0, error: `Nmap exited with code ${code}: ${errorOutput}` });
        }

        if (xmlOutput.length < 10) {
          return resolve({ device: null, violationCount: 0, error: 'No nmap output' });
        }

        const parser = new xml2js.Parser();
        parser.parseString(xmlOutput, async (err, result) => {
          if (err) {
            return resolve({ device: null, violationCount: 0, error: `XML parse error: ${err.message}` });
          }

          try {
            const hostNode = result.nmaprun && result.nmaprun.host && result.nmaprun.host[0];
            if (!hostNode) {
              return resolve({ device: null, violationCount: 0, error: 'No host found in scan output' });
            }

            // ── Extract Hostname ────────────────────────────────────────────────
            let detectedHostname = null;
            if (hostNode.hostnames && hostNode.hostnames[0] && hostNode.hostnames[0].hostname) {
              const hnNode = hostNode.hostnames[0].hostname[0];
              detectedHostname = hnNode.$ ? hnNode.$.name : null;
            }

            // ── Extract MAC & Vendor ────────────────────────────────────────────
            let detectedMac = null;
            let detectedVendor = null;
            const addressNodes = hostNode.address || [];
            const macNode = addressNodes.find(a => a.$.addrtype === 'mac');
            if (macNode) {
              detectedMac = macNode.$.addr;
              detectedVendor = macNode.$.vendor || null;
            }

            // ── Extract OS Guess ────────────────────────────────────────────────
            let detectedOS = null;
            if (hostNode.os && hostNode.os[0] && hostNode.os[0].osmatch) {
              // Take the highest-accuracy OS match
              const best = hostNode.os[0].osmatch.sort((a, b) =>
                parseInt(b.$.accuracy, 10) - parseInt(a.$.accuracy, 10)
              )[0];
              if (best) detectedOS = best.$.name;
            }

            // ── Extract Open Ports ──────────────────────────────────────────────
            const rawPorts = (hostNode.ports && hostNode.ports[0] && hostNode.ports[0].port) || [];
            const openPorts = rawPorts
              .filter(p => p.state && p.state[0] && p.state[0].$.state === 'open')
              .map(p => ({
                port:     parseInt(p.$.portid, 10),
                protocol: p.$.protocol || 'tcp',
                state:    'Open',
                service:  p.service && p.service[0] ? (p.service[0].$.name || 'Unknown') : 'Unknown',
                version:  p.service && p.service[0]
                          ? [p.service[0].$.product, p.service[0].$.version].filter(Boolean).join(' ') || '—'
                          : '—',
              }));

            console.log(`[${label}] ${target}: Hostname=${detectedHostname}, MAC=${detectedMac}, OS=${detectedOS}, Ports=${openPorts.length}`);

            // ── Fetch existing device data to preserve historical info ──
            let existingDevice = null;
            if (deviceId) {
              existingDevice = await Device.findById(deviceId);
            } else {
              existingDevice = await Device.findOne(deviceIdentityQuery(target, scanOwner));
            }

            // ── Build update payload — only update fields that nmap actually found ──
            // Preserve existing values for fields we didn't detect to avoid losing info
            const deviceUpdate = {
              open_ports: openPorts,  // Always update ports to current scan results
              last_seen: new Date()
            };
            // Scanning someone else's device must not take it away from them.
            if (scanOwner && !existingDevice?.owner) deviceUpdate.owner = scanOwner;
            
            // Only update hostname if we detected a new one, otherwise keep existing
            if (detectedHostname) {
              deviceUpdate.hostname = detectedHostname;
            } else if (existingDevice?.hostname && existingDevice.hostname !== 'Unknown') {
              deviceUpdate.hostname = existingDevice.hostname;  // Preserve existing
            }
            
            // Only update MAC if we detected it
            if (detectedMac) {
              deviceUpdate.mac_address = detectedMac;
            } else if (existingDevice?.mac_address && existingDevice.mac_address !== 'Unknown') {
              deviceUpdate.mac_address = existingDevice.mac_address;  // Preserve existing
            }
            
            // Only update OS if we detected it (prefer actual OS over vendor)
            if (detectedOS) {
              deviceUpdate.operating_system = detectedOS;
            } else if (detectedVendor && detectedVendor !== 'Unknown') {
              deviceUpdate.operating_system = detectedVendor;
            } else if (existingDevice?.operating_system && existingDevice.operating_system !== 'Unknown OS') {
              deviceUpdate.operating_system = existingDevice.operating_system;  // Preserve existing
            }

            // Save enriched data to Device with merge-friendly logic
            let targetDevice;
            if (deviceId) {
              targetDevice = await Device.findByIdAndUpdate(deviceId, deviceUpdate, { new: true });
            } else {
              targetDevice = await Device.findOneAndUpdate(deviceIdentityQuery(target, scanOwner), deviceUpdate, { new: true, upsert: true });
            }

            // ── Policy Violation Logic ──
            let violationCount = 0;
            try {
              // Clean up previous policy violations for this device
              await Vulnerability.deleteMany({
                device_id: targetDevice._id,
                cve_id: { $regex: /^POLICY-/ }
              });

              // Find all policies that indicate a port should be blocked
              const policies = await Policy.find({
                status: { $regex: /^(Denied|Closed|Block|Blocked)$/i }
              });

              const newVulns = [];
              for (const portInfo of openPorts) {
                const matchedPolicy = policies.find(p => {
                  if (p.port !== portInfo.port) return false;
                  const pl = (p.protocol || '').toLowerCase();
                  const pr = (portInfo.protocol || '').toLowerCase();
                  const sv = (portInfo.service || '').toLowerCase();
                  return pl === pr || pl === sv || (sv !== 'unknown' && sv !== '' && pl.includes(sv)) || (pl !== 'unknown' && pl !== '' && sv.includes(pl));
                });
                if (matchedPolicy) {
                  newVulns.push({
                    scan_id: scanId,
                    device_id: targetDevice._id,
                    policy_id: matchedPolicy._id,
                    owner: scanOwner,
                    title: `[${matchedPolicy.policy_id}] Policy Violation: Port ${portInfo.port} Open`,
                    cve_id: `POLICY-${(matchedPolicy.policy_id || '').replace(/^#/, '')}-${portInfo.port}`,
                    severity_level: matchedPolicy.violation_risk_level || 'High',
                    cvss_score: null, // policy violations have no scanner-derived CVSS
                    port: portInfo.port,
                    protocol: portInfo.protocol,
                    service_name: portInfo.service,
                    description: `The port ${portInfo.port} (${portInfo.protocol}) is open but your security policy dictates it should be ${matchedPolicy.status}.`,
                    evidence: `Detected via ${label}. Matches policy ID ${matchedPolicy.policy_id}.`,
                    remediation: `Close or filter port ${portInfo.port} on the device (${targetDevice.ip_address || target}) to comply with your organization's security policies.`
                  });
                }
              }

              if (newVulns.length > 0) {
                await Vulnerability.insertMany(newVulns);
                violationCount = newVulns.length;
                console.log(`[${label}] Created ${newVulns.length} policy violations for ${target}`);
              }
            } catch (policyErr) {
              console.error(`[${label}] Failed to execute policy checks:`, policyErr.message);
            }

            resolve({ device: targetDevice, violationCount, error: null });

          } catch (dbErr) {
            console.error(`[${label}] DB error:`, dbErr.message);
            resolve({ device: null, violationCount: 0, error: `DB error: ${dbErr.message}` });
          }
        });
      });

    } catch (error) {
      console.error(`[${label}] Fatal error:`, error.message);
      resolve({ device: null, violationCount: 0, error: `Fatal error: ${error.message}` });
    }
  });
}

// 2. Async port scanner for Device Details — uses shared probePortsAndOS helper
async function runPortScan(scanId, target, deviceId) {
  try {
    console.log('\n[PORT SCAN] Starting comprehensive port scan (nmap -p- -sV -O) on:', target);
    const runStart = await Scan.updateOne(
      { _id: scanId, status: { $ne: 'Cancelled' } },
      { status: 'Running', progress: 10 }
    );
    if (runStart.modifiedCount === 0) return;

    // Use shared helper to probe ports and OS
    const { device, violationCount, error } = await probePortsAndOS(scanId, target, deviceId, 'PORT SCAN');
    const latestScan = await Scan.findById(scanId).select('status').lean();
    if (latestScan?.status === 'Cancelled') {
      notifyScanUser(scanId);
      return;
    }

    if (error) {
      await Scan.findByIdAndUpdate(scanId, {
        status: 'Failed',
        error_message: error,
        ended_at: new Date()
      });
      notifyScanUser(scanId);
      return;
    }

    const openPortCount = device && device.open_ports ? device.open_ports.length : 0;
    const osInfo = device && device.operating_system ? device.operating_system : 'Unknown';

    await Scan.findByIdAndUpdate(scanId, {
      status: 'Completed',
      progress: 100,
      result_summary: `Found ${openPortCount} open port(s)${osInfo !== 'Unknown' ? ` | OS: ${osInfo}` : ''} on ${target}`,
      devices: device ? [device._id] : [],
      ended_at: new Date()
    });
    notifyScanUser(scanId);

    console.log('[PORT SCAN] Complete. Device record enriched.');
  } catch (error) {
    console.error('[PORT SCAN] Fatal error:', error.message);
    const latestScan = await Scan.findById(scanId).select('status').lean();
    if (latestScan?.status === 'Cancelled') {
      notifyScanUser(scanId);
      return;
    }
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed',
      error_message: 'Runner error: ' + error.message,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
  }
}

/**
 * Full Scan (Ports & OS)
 * Uses the devices already present in inventory and probes each one directly.
 */
async function runFullPortScan(scanId, target) {
  try {
    const scan = await Scan.findById(scanId).select('triggered_by').lean();
    const scanOwnerUser = scan?.triggered_by
      ? await User.findById(scan.triggered_by).select('role').lean()
      : null;
    if (scanOwnerUser && !scanOwnerUser.id) scanOwnerUser.id = scan.triggered_by;
    console.log('\n==============================================');
    console.log('[FULL SCAN] Starting Full Scan (Ports & OS) for current inventory. Requested target:', target);
    console.log('[FULL SCAN] Scan ID:', scanId.toString());

    await Scan.findByIdAndUpdate(scanId, { status: 'Running', progress: 5 });

    console.log('[FULL SCAN] Loading current inventory devices.');
    const inventoryDevices = await Device.find(await scopedDeviceQuery(scanOwnerUser, {
      ip_address: { $exists: true, $nin: [null, ''] }
    })).sort({ ip_address: 1 });

    if (inventoryDevices.length === 0) {
      console.log('[FULL SCAN] No inventory devices found. Completing scan.');
      await Scan.findByIdAndUpdate(scanId, {
        status: 'Completed',
        progress: 100,
        result_summary: 'No current inventory devices to scan.',
        devices: [],
        ended_at: new Date()
      });
      notifyScanUser(scanId);
      return;
    }

    console.log(`[FULL SCAN] Found ${inventoryDevices.length} inventory device(s). Starting direct port/OS probes.`);
    await Scan.findByIdAndUpdate(scanId, { progress: 10 });

    let scannedCount = 0;
    let failedCount = 0;
    let totalViolations = 0;
    const discoveredDeviceIds = [];

    for (let i = 0; i < inventoryDevices.length; i++) {
      const inventoryDevice = inventoryDevices[i];
      const ip = inventoryDevice.ip_address;
      console.log(`[FULL SCAN] Probing inventory device ${i + 1}/${inventoryDevices.length}: ${ip}`);

      const { device, violationCount, error } = await probePortsAndOS(scanId, ip, inventoryDevice._id, `FULL SCAN [${i + 1}/${inventoryDevices.length}]`);

      if (!error && device) {
        scannedCount++;
        totalViolations += violationCount;
        discoveredDeviceIds.push(device._id);
        console.log(`[FULL SCAN] Host ${ip}: ${device.open_ports ? device.open_ports.length : 0} ports, ${violationCount} violations`);
      } else {
        failedCount++;
        console.warn(`[FULL SCAN] Failed to probe ${ip}: ${error || 'unknown error'}`);
      }

      const progressPercent = 10 + Math.floor((i + 1) / inventoryDevices.length * 85);
      await Scan.findByIdAndUpdate(scanId, { progress: progressPercent });
    }

    console.log(`[FULL SCAN] Done. Devices scanned: ${scannedCount}/${inventoryDevices.length} | Failed: ${failedCount} | Policy violations: ${totalViolations}`);

    await Scan.findByIdAndUpdate(scanId, {
      status: 'Completed',
      progress: 100,
      result_summary: `Scanned ${scannedCount}/${inventoryDevices.length} current device(s) for ports and OS with ${totalViolations} policy violation(s).${failedCount ? ` ${failedCount} device(s) failed to scan.` : ''}`,
      devices: discoveredDeviceIds,
      ended_at: new Date()
    });
    notifyScanUser(scanId);

  } catch (error) {
    console.error('[FULL SCAN] Fatal error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed',
      error_message: 'Runner error: ' + error.message,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
  }
}

// ─── TARGETED NUCLEI SCAN ───────────────────────────────────────── //
async function runWebAssessmentScan(scanId, payload) {
  const os = require('os');
  const tempDir = os.tmpdir();
  const ffufWordlist = getDefaultFfufWordlist();
  const ffufOutputFile = path.join(tempDir, `ffuf_web_${scanId}.json`);
  const profile = WEB_ASSESSMENT_PROFILES[payload.scanType] || WEB_ASSESSMENT_PROFILES['Full Web Assessment'];
  const scanOwner = await getScanOwnerId(scanId);

  try {
    console.log('\n==============================================');
    console.log('[WEB ASSESSMENT] Starting ffuf + ZAP assessment');
    console.log('[WEB ASSESSMENT] Scan ID:', scanId.toString());

    await Scan.findByIdAndUpdate(scanId, { status: 'Running', progress: 5 });

    if (profile.ffuf && !ffufWordlist) {
      throw new Error('FFUF_WORDLIST is not configured and no default SecLists common.txt wordlist was found.');
    }

    const selectedIds = payload.selectedDeviceIds || [];
    const devices = await Device.find({ _id: { $in: selectedIds }, ip_address: { $exists: true, $ne: null } });
    if (devices.length === 0) {
      throw new Error('None of the selected devices have valid IP addresses.');
    }

    await Scan.findByIdAndUpdate(scanId, {
      devices: devices.map(d => d._id),
      $push: { live_logs: `[SYS] Loaded ${devices.length} selected device(s).` }
    });

    // Some profiles are pinned to a specific lab environment (by port) so the
    // combined ffuf + ZAP lab demo and the ffuf-only content discovery run
    // against the app they are tuned for instead of every discovered web port.
    let restrictPorts = Array.isArray(profile.restrictPorts) ? profile.restrictPorts : null;
    let restrictLabel = profile.restrictLabel;

    // The ffuf-only Content Discovery profile exposes a UI switch to flip its
    // target between the two lab apps.
    if (payload.scanType === 'Content Discovery' && FFUF_LAB_TARGETS[payload.ffufTarget]) {
      const chosen = FFUF_LAB_TARGETS[payload.ffufTarget];
      restrictPorts = [chosen.port];
      restrictLabel = chosen.label;
    }

    if (restrictPorts) {
      await Scan.findByIdAndUpdate(scanId, {
        $push: { live_logs: `[SYS] ${profile.profile} is restricted to ${restrictLabel || restrictPorts.join(', ')}.` }
      });
    }

    const targetContext = new Map();
    for (const device of devices) {
      const openPorts = device.open_ports || [];
      for (const portInfo of openPorts) {
        if (!isWebPort(portInfo.port, portInfo.service)) continue;
        if (restrictPorts && !restrictPorts.includes(parseInt(portInfo.port, 10))) continue;
        const url = buildWebTargetUrl(device.ip_address, portInfo.port, portInfo.service);
        targetContext.set(url, {
          deviceId: device._id,
          port: parseInt(portInfo.port, 10),
          protocol: url.startsWith('https') ? 'https' : (portInfo.protocol || 'tcp'),
          service_name: portInfo.service || 'http'
        });
      }
    }

    if (targetContext.size === 0 && payload.target && /^https?:\/\//i.test(payload.target)) {
      const port = parseTargetPort(payload.target);
      if (!restrictPorts || restrictPorts.includes(port)) targetContext.set(payload.target.replace(/\/$/, ''), {
        deviceId: devices[0]._id,
        port,
        protocol: payload.target.startsWith('https') ? 'https' : 'http',
        service_name: 'http'
      });
    }

    const baseTargets = Array.from(targetContext.keys());
    if (baseTargets.length === 0) {
      if (restrictPorts) {
        throw new Error(`${profile.profile} only runs against ${restrictLabel || `port ${restrictPorts.join('/')}`}. Select a device exposing that port (e.g. the lab container) and try again.`);
      }
      throw new Error('Selected devices have no discovered web ports. Run a discovery scan first or select assets with HTTP/HTTPS ports.');
    }

    await Scan.findByIdAndUpdate(scanId, {
      progress: 10,
      $push: { live_logs: `[SYS] Generated ${baseTargets.length} web target(s): ${baseTargets.join(', ')}` }
    });

    const runFfuf = (targetUrl) => {
      return new Promise((resolve) => {
        const safeId = targetUrl.replace(/[^a-z0-9]/gi, '_').slice(0, 80);
        const outputFile = ffufOutputFile.replace('.json', `_${safeId}.json`);
        const args = [
          '-u', `${targetUrl.replace(/\/$/, '')}/FUZZ`,
          '-w', ffufWordlist,
          '-of', 'json',
          '-o', outputFile,
          '-mc', '200,204,301,302,307,308,401,403',
          '-t', payload.intensity === 'aggressive' ? '80' : '40'
        ];

        Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[ffuf] Discovering paths on ${targetUrl}` } }).catch(() => {});
        const proc = spawn(FFUF_CMD, args);
        trackProcess(scanId, proc);

        let stderr = '';
        proc.stderr.on('data', data => {
          stderr += data.toString();
        });

        proc.on('close', code => {
          untrackProcess(scanId, proc);
          const results = [];
          try {
            if (fs.existsSync(outputFile)) {
              const parsed = JSON.parse(fs.readFileSync(outputFile, 'utf8'));
              for (const item of parsed.results || []) {
                if (item.url) results.push(item);
              }
              fs.unlinkSync(outputFile);
            }
          } catch (err) {
            Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[ffuf] Could not parse output for ${targetUrl}: ${err.message}` } }).catch(() => {});
          }

          Scan.findByIdAndUpdate(scanId, {
            $push: { live_logs: `[ffuf] ${targetUrl} completed with code ${code}; discovered ${results.length} path(s).` }
          }).catch(() => {});
          resolve({ targetUrl, code, results, stderr });
        });

        proc.on('error', err => {
          untrackProcess(scanId, proc);
          Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[ffuf] Failed to start: ${err.message}` } }).catch(() => {});
          resolve({ targetUrl, code: -1, results: [], stderr: err.message });
        });
      });
    };

    const ffufResults = [];
    if (profile.ffuf) {
      for (const targetUrl of baseTargets) {
        const result = await runFfuf(targetUrl);
        ffufResults.push(result);
      }
    } else {
      await Scan.findByIdAndUpdate(scanId, { $push: { live_logs: '[ffuf] Skipped for this web assessment profile.' } });
    }

    await Scan.findByIdAndUpdate(scanId, { progress: 35 });

    const discoveredUrls = new Set(baseTargets);
    for (const item of ffufResults.flatMap(r => r.results)) {
      if (item.url) discoveredUrls.add(item.url);
    }

    const configuredLimit = payload.intensity === 'aggressive' ? Math.max(profile.urlLimit, 80) : profile.urlLimit;
    const zapTargets = configuredLimit > 0 ? Array.from(discoveredUrls).slice(0, configuredLimit) : [];

    if (profile.zapAccess || profile.zapSpider || profile.zapActive) {
      await Scan.findByIdAndUpdate(scanId, {
        $push: { live_logs: `[ZAP] Sending ${zapTargets.length} URL(s) to OWASP ZAP. Make sure ZAP is running on ${process.env.ZAP_API_URL || `http://${process.env.ZAP_HOST || '127.0.0.1'}:${process.env.ZAP_PORT || '8090'}`}.` }
      });

      await ensureZapOnline(scanId);

      for (const targetUrl of zapTargets) {
        await zapApiOrLog(
          scanId,
          '/JSON/core/action/accessUrl/',
          { url: targetUrl, followRedirects: 'true' },
          `Access URL ${targetUrl}`
        );
      }

      await Scan.findByIdAndUpdate(scanId, { progress: 45, $push: { live_logs: '[ZAP] Target URLs loaded into the Sites tree.' } });
    } else {
      await Scan.findByIdAndUpdate(scanId, { progress: 80, $push: { live_logs: '[ZAP] Skipped for this web assessment profile.' } });
    }

    if (profile.zapSpider) {
      for (const targetUrl of baseTargets) {
        const spider = await zapApiOrLog(scanId, '/JSON/spider/action/scan/', {
          url: targetUrl,
          maxChildren: payload.intensity === 'aggressive' ? '20' : String(profile.spiderChildren),
          recurse: 'true'
        }, `Spider start ${targetUrl}`);
        if (!spider || !spider.scan) continue;
        const spiderId = spider.scan;
        let status = 0;
        while (status < 100) {
          await wait(2000);
          const statusResponse = await zapApiOrLog(
            scanId,
            '/JSON/spider/view/status/',
            { scanId: spiderId },
            `Spider status ${targetUrl}`
          );
          if (!statusResponse) break;
          status = parseInt(statusResponse.status || '100', 10);
          await Scan.findByIdAndUpdate(scanId, {
            progress: Math.min(60, 45 + Math.floor(status * 0.15)),
            $push: { live_logs: `[ZAP] Spider ${targetUrl}: ${status}%` }
          }).catch(() => {});
        }
      }
    } else if (profile.zapAccess || profile.zapActive) {
      await Scan.findByIdAndUpdate(scanId, { progress: 60, $push: { live_logs: '[ZAP] Spider skipped for this profile.' } });
    }

    if (profile.zapActive) {
      await Scan.findByIdAndUpdate(scanId, { progress: 62, $push: { live_logs: '[ZAP] Starting active scan phase.' } });

      for (const targetUrl of baseTargets) {
        const activeScan = await zapApiOrLog(scanId, '/JSON/ascan/action/scan/', {
          url: targetUrl,
          recurse: 'true',
          inScopeOnly: 'false'
        }, `Active scan start ${targetUrl}`);
        if (!activeScan || !activeScan.scan) continue;
        const activeScanId = activeScan.scan;
        let status = 0;
        while (status < 100) {
          await wait(3000);
          const statusResponse = await zapApiOrLog(
            scanId,
            '/JSON/ascan/view/status/',
            { scanId: activeScanId },
            `Active scan status ${targetUrl}`
          );
          if (!statusResponse) break;
          status = parseInt(statusResponse.status || '100', 10);
          await Scan.findByIdAndUpdate(scanId, {
            progress: Math.min(88, 62 + Math.floor(status * 0.26)),
            $push: { live_logs: `[ZAP] Active scan ${targetUrl}: ${status}%` }
          }).catch(() => {});
        }
      }
    } else if (profile.zapAccess || profile.zapSpider) {
      await Scan.findByIdAndUpdate(scanId, { progress: 88, $push: { live_logs: '[ZAP] Active scan skipped for this profile.' } });
    }

    await Scan.findByIdAndUpdate(scanId, { progress: 90, $push: { live_logs: '[ZAP] Collecting alerts.' } });

    const alertMap = new Map();
    if (profile.zapAccess || profile.zapSpider || profile.zapActive) {
      for (const targetUrl of baseTargets) {
        const response = await zapApiOrLog(scanId, '/JSON/core/view/alerts/', {
          baseurl: targetUrl,
          start: '0',
          count: '9999'
        }, `Collect alerts ${targetUrl}`);
        if (!response) continue;
        for (const alert of response.alerts || []) {
          const key = `${alert.alert}|${alert.risk}|${alert.url}|${alert.param || ''}`;
          if (!alertMap.has(key)) alertMap.set(key, alert);
        }
      }
    }

    const cvssByRisk = {
      High: 7.5,
      Medium: 5.0,
      Low: 2.5,
      Informational: 0,
      Info: 0
    };

    const docs = [];
    const firstContext = Array.from(targetContext.values())[0];

    if (profile.includeFfufFindings) for (const ffufItem of ffufResults.flatMap(r => r.results)) {
      let context = firstContext;
      let parsedUrl;
      try {
        parsedUrl = new URL(ffufItem.url);
        context = targetContext.get(parsedUrl.origin) || firstContext;
      } catch (err) {
        parsedUrl = { pathname: ffufItem.input?.FUZZ || 'unknown', href: ffufItem.url };
      }

      docs.push({
        scan_id: scanId,
        first_seen_scan_id: scanId,
        device_id: context.deviceId,
        owner: scanOwner,
        title: `ffuf: Discovered ${parsedUrl.pathname}`,
        cve_id: 'N/A',
        severity_level: ffufItem.status === 401 || ffufItem.status === 403 ? 'Low' : 'Info',
        cvss_score: ffufItem.status === 401 || ffufItem.status === 403 ? 2.5 : 0,
        port: context.port,
        protocol: context.protocol,
        service_name: context.service_name,
        description: 'ffuf discovered a reachable web path during content discovery.',
        evidence: `URL ${ffufItem.url} returned HTTP ${ffufItem.status} with ${ffufItem.length} bytes.`,
        remediation: 'Review whether this path should be publicly reachable and restrict access when appropriate.',
        detected_at: new Date(),
        last_seen: new Date(),
        status: 'Open'
      });
    }

    for (const alert of alertMap.values()) {
      let origin = null;
      try { origin = new URL(alert.url).origin; } catch (err) {}
      const context = targetContext.get(origin) || firstContext;
      const risk = alert.risk === 'Informational' ? 'Info' : (alert.risk || 'Info');
      docs.push({
        scan_id: scanId,
        first_seen_scan_id: scanId,
        device_id: context.deviceId,
        owner: scanOwner,
        title: `ZAP: ${alert.alert}`,
        cve_id: alert.cweid && alert.cweid !== '-1' ? `CWE-${alert.cweid}` : 'N/A',
        severity_level: risk,
        cvss_score: cvssByRisk[alert.risk] || cvssByRisk[risk] || 0,
        port: context.port,
        protocol: context.protocol,
        service_name: context.service_name,
        description: alert.description || alert.riskdesc || 'OWASP ZAP reported this issue during web application scanning.',
        evidence: [
          `URL: ${alert.url}`,
          alert.param ? `Parameter: ${alert.param}` : null,
          alert.evidence ? `Evidence: ${alert.evidence}` : null,
          alert.attack ? `Attack: ${alert.attack}` : null,
          alert.confidence ? `Confidence: ${alert.confidence}` : null
        ].filter(Boolean).join('\n'),
        remediation: alert.solution || 'Review the ZAP alert and apply the recommended secure coding or configuration fix.',
        detected_at: new Date(),
        last_seen: new Date(),
        status: 'Open'
      });
    }

    let insertedCount = 0;
    let updatedCount = 0;
    for (const doc of docs) {
      const existing = await Vulnerability.findOne({
        device_id: doc.device_id,
        title: doc.title,
        port: doc.port
      });

      if (existing) {
        await Vulnerability.findByIdAndUpdate(existing._id, {
          scan_id: scanId,
          owner: scanOwner,
          last_seen: new Date(),
          status: 'Open',
          evidence: doc.evidence
        });
        updatedCount++;
      } else {
        await new Vulnerability(doc).save();
        insertedCount++;
      }
    }

    await Scan.findByIdAndUpdate(scanId, {
      status: 'Completed',
      progress: 100,
      result_summary: `Full web assessment completed. Recorded ${insertedCount} new and updated ${updatedCount} existing findings. ZAP reported ${alertMap.size} alert(s).`,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
  } catch (error) {
    console.error('[WEB ASSESSMENT] Fatal error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed',
      error_message: 'Web assessment failed: ' + error.message,
      result_summary: 'Web assessment failed before completion.',
      ended_at: new Date(),
      $push: { live_logs: `[SYS] Web assessment failed: ${error.message}` }
    });
    notifyScanUser(scanId);
  }
}

async function runNucleiTargetedScan(scanId, payload) {
  const os = require('os');
  const tempDir = os.tmpdir();
  const path = require('path');
  const scanOwner = await getScanOwnerId(scanId);
  
  const webTargetFile = path.join(tempDir, `web_targets_${scanId}.txt`);
  const netTargetFile = path.join(tempDir, `net_targets_${scanId}.txt`);

  const SERVICE_TAG_MAP = {
    // Web Tech
    'wordpress': 'wordpress', 'joomla': 'joomla', 'drupal': 'drupal', 'magento': 'magento',
    'php': 'php', 'java': 'java', 'asp.net': 'aspnet', 'python': 'python',
    // Databases
    'mysql': 'mysql', 'postgresql': 'postgres', 'mssql': 'mssql', 'redis': 'redis', 'mongodb': 'mongodb',
    // Network Services
    'ssh': 'ssh', 'ftp': 'ftp', 'rdp': 'rdp', 'vnc': 'vnc', 'smb': 'smb', 'snmp': 'snmp',
    'telnet': 'telnet', 'smtp': 'smtp', 'imap': 'imap', 'pop3': 'pop3', 'dns': 'dns',
    // IoT/Industrial/Other
    'mqtt': 'mqtt', 'modbus': 'modbus', 'docker': 'docker', 'kubernetes': 'k8s'
  };

  try {
    console.log('\\n==============================================');
    console.log(`[NUCLEI SCAN] Starting Targeted Nuclei Scan`);
    console.log(`[NUCLEI SCAN] Mode: ${payload.scanType} | Intensity: ${payload.intensity}`);

    await Scan.findByIdAndUpdate(scanId, { status: 'Running', progress: 5 });

    const selectedIds = payload.selectedDeviceIds || [];
    if (selectedIds.length === 0) {
      throw new Error('No devices selected for targeted validation.');
    }

    // 1. Fetch devices STRICTLY for READ
    const devices = await Device.find({ _id: { $in: selectedIds }, ip_address: { $exists: true, $ne: null } });
    if (devices.length === 0) {
      throw new Error('None of the selected devices have valid IP addresses.');
    }

    await Scan.findByIdAndUpdate(scanId, { devices: devices.map(d => d._id) });

    // 2. Generate Contextual Targets
    const webPorts = [80, 443, 8080, 8580, 8443, 8000, 8888, 3000, 3001, 5000];
    const webTargetsMap = new Map();
    const networkTargetsMap = new Map();
    const discoveredWebTags = new Set();
    const discoveredNetTags = new Set();

    for (const device of devices) {
      let openPorts = device.open_ports || [];
      const devId = device._id.toString();
      const ip = device.ip_address;
      
      // Specialized logic for local lab profiles. The host/IP still comes from
      // the selected device; only the Docker host-port is assumed.
      if (payload.scanType === 'DVWA Vulnerability Scan') {
         openPorts = [{ port: 8580, service: 'http', protocol: 'tcp' }];
      } else if (payload.scanType === 'Juice Shop Vulnerability Scan') {
         openPorts = [{ port: 3001, service: 'http', protocol: 'tcp' }];
      }

      for (const p of openPorts) {
        let portNum = parseInt(p.port, 10);
        if (isNaN(portNum)) continue;

        // Specialized filtering for lab profiles
        if (payload.scanType === 'DVWA Vulnerability Scan') {
           if (portNum !== 8580) continue;
        } else if (payload.scanType === 'Juice Shop Vulnerability Scan') {
           if (portNum !== 3001) continue;
        }

        if (webPorts.includes(portNum) || p.service === 'http') {
          const proto = 'http'; // Force all URLs to be http per user request
          const webStr = `${proto}://${ip}:${portNum}`;
          webTargetsMap.set(webStr, { deviceId: devId, port: portNum, protocol: proto, service_name: p.service || proto });
          
          // Add service-specific web tags if known
          if (p.service && SERVICE_TAG_MAP[p.service.toLowerCase()]) {
            discoveredWebTags.add(SERVICE_TAG_MAP[p.service.toLowerCase()]);
          }
        } else {
          const netStr = `${ip}:${portNum}`;
          networkTargetsMap.set(netStr, { deviceId: devId, port: portNum, protocol: p.protocol || 'tcp', service_name: p.service || 'unknown' });
          
          // Add service-specific network tags if known
          if (p.service && SERVICE_TAG_MAP[p.service.toLowerCase()]) {
            discoveredNetTags.add(SERVICE_TAG_MAP[p.service.toLowerCase()]);
          }
        }
      }
    }

    const webTargets = Array.from(webTargetsMap.keys());
    const networkTargets = Array.from(networkTargetsMap.keys());
    
    console.log(`[NUCLEI SCAN] Generated ${webTargets.length} Web targets and ${networkTargets.length} Network targets.`);
    await Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[SYS] Resolved ${webTargets.length} web target(s) and ${networkTargets.length} network target(s).` } }).catch(() => {});

    if (webTargets.length === 0 && networkTargets.length === 0) {
      await Scan.findByIdAndUpdate(scanId, {
        status: 'Failed',
        error_message: 'Selected devices have no known open ports. Target generation failed.',
        ended_at: new Date()
      });
      notifyScanUser(scanId);
      throw new Error('Selected devices have no known open ports. Target generation failed. Bypassing scan intentionally to protect devices.');
    }

    // 3. Mode -> Templates Mapping
    let selectedWebTemplates = [];
    let selectedNetTemplates = [];

    switch(payload.scanType) {
      case 'Web Validation':
        selectedWebTemplates = ['http', 'exposure', 'misconfig', 'tech', 'vuln', ...discoveredWebTags];
        break;
      case 'Network Services':
        selectedNetTemplates = ['network', 'default-login', ...discoveredNetTags];
        break;
      case 'Exposure Review':
        selectedWebTemplates = ['exposure', 'default-login', ...discoveredWebTags];
        selectedNetTemplates = ['exposure', 'default-login', ...discoveredNetTags];
        break;
      case 'CVE Detection':
        selectedWebTemplates = ['cve', ...discoveredWebTags];
        selectedNetTemplates = ['cve', ...discoveredNetTags];
        break;
      case 'DVWA Vulnerability Scan':
        selectedWebTemplates = ['cve', 'exposure', 'misconfig', 'default-login', 'vuln', 'tech'];
        break;
      case 'Juice Shop Vulnerability Scan':
        selectedWebTemplates = ['tech', 'exposure', 'misconfig'];
        break;
      case 'Deep Validation':
        selectedWebTemplates = ['http', 'exposure', 'misconfig', 'tech', 'vuln', 'cve', 'default-login', ...discoveredWebTags];
        selectedNetTemplates = ['network', 'exposure', 'misconfig', 'tech', 'vuln', 'cve', 'default-login', ...discoveredNetTags];
        break;
      case 'Smart Quick Scan':
      default:
        selectedWebTemplates = ['tech', 'exposure', 'misconfig', 'vuln', ...discoveredWebTags];
        selectedNetTemplates = ['network', 'default-login', ...discoveredNetTags];
        break;
    }

    const finalWebTargets = selectedWebTemplates.length > 0 ? webTargets : [];
    const finalNetTargets = selectedNetTemplates.length > 0 ? networkTargets : [];

    if (finalWebTargets.length > 0) {
      await Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[SYS] Selected web templates: ${selectedWebTemplates.join(', ')}` } }).catch(() => {});
    }
    if (finalNetTargets.length > 0) {
      await Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[SYS] Selected network templates: ${selectedNetTemplates.join(', ')}` } }).catch(() => {});
    }

    // 4. Create local target files
    if (finalWebTargets.length > 0) fs.writeFileSync(webTargetFile, finalWebTargets.join('\n'));
    if (finalNetTargets.length > 0) fs.writeFileSync(netTargetFile, finalNetTargets.join('\n'));

    // 5. Intensity Tuning
    let concurrency = '20';
    let timeout = '5';
    let retries = '1';

    if (payload.scanType === 'Juice Shop Vulnerability Scan') {
      concurrency = '5';
      timeout = '10';
      retries = '0';
    } else if (payload.scanType === 'DVWA Vulnerability Scan') {
      concurrency = '50';
      timeout = '5';
      retries = '1';
    } else if (payload.intensity === 'fast' || payload.intensity === 'light') {
      concurrency = '30';
      timeout = '3';
      retries = '0';
    } else if (payload.intensity === 'aggressive') {
      concurrency = '100';
      timeout = '10';
      retries = '2';
    }

    const findingDocsMap = new Map();
    let infoCount = 0;
    const infoDedupeSet = new Set();
    
    const normalizeUrlHost = (urlStr) => {
      try { return new URL(urlStr.startsWith('http') ? urlStr : `http://${urlStr}`).hostname; }
      catch(e) { return urlStr.split(':')[0].replace(/^https?:\/\//, ''); }
    };

    // Run Nuclei Wrapper
    const executeNuclei = (targetFile, templates, kind) => {
      return new Promise((resolve, reject) => {
        if (!fs.existsSync(targetFile) || templates.length === 0) {
          return resolve({ kind, code: 0 }); // Nothing to do
        }

        let tagsArg = templates.join(',');
        const finalArgs = [
          '-l', targetFile,
          '-jsonl', '-nc', '-nmhe',
          '-c', concurrency, '-timeout', timeout, '-retries', retries,
          '-tags', tagsArg
        ];

        const cmdStr = `nuclei ${finalArgs.join(' ')}`;
        console.log(`[NUCLEI SCAN] Executing on ${kind} targets: ${cmdStr}`);
        Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[SYS] Launched command: ${cmdStr}` } }).catch(() => {});
        const proc = spawn(NUCLEI_CMD, finalArgs);
        
        // Push this independent process to the universally tracked structure
        trackProcess(scanId, proc);

        let buffer = '';

        // Capture raw Engine Info/Warnings directly to the live streaming logs
        proc.stderr.on('data', (data) => {
          const lines = data.toString().split('\n');
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (!line) continue;
            
            const chunk = line.trim();
            const cleanChunk = chunk.replace(/\x1b\[[0-9;]*m/g, '');
            
            process.stdout.write(line + (i === lines.length - 1 ? '' : '\n'));

            if (cleanChunk.startsWith('[INF]') || cleanChunk.startsWith('[WRN]') || cleanChunk.startsWith('[ERR]')) {
              Scan.findByIdAndUpdate(scanId, { $push: { live_logs: cleanChunk } }).catch(() => {});
            }
          }
        });

        proc.stdout.on('data', (data) => {
          if (payload.scanType === 'DVWA Vulnerability Scan') {
             process.stdout.write(data); // Stream raw stdout directly to terminal
          }
          buffer += data.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep the last incomplete part in the buffer

          for (const line of lines) {
            const chunk = line.trim();
            if (!chunk) continue;
            try {
              const finding = JSON.parse(chunk);
              const matchedTarget = finding['matched-at'] || finding['host'] || '';
              const findingIp = matchedTarget.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
              
              const metaMap = kind === 'web' ? webTargetsMap : networkTargetsMap;

              let deviceContext = null;
              const findingRealIp = finding.ip || '';
              
              const findingHostNormalized = normalizeUrlHost(matchedTarget);
              
              for (const [key, ctx] of metaMap.entries()) {
                const keyIp = key.replace(/^https?:\/\//, '').split(':')[0];
                const keyHostNormalized = normalizeUrlHost(key);
                
                if (findingHostNormalized === keyHostNormalized || findingIp === keyIp || (findingRealIp && findingRealIp === keyIp)) {
                  deviceContext = ctx;
                  break;
                }
              }

              // Fallback for single-device isolated lab templates resolving anomalous internal hostnames (e.g. Docker localhost)
              if (!deviceContext && metaMap.size === 1) {
                deviceContext = Array.from(metaMap.values())[0];
                Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[SYS] Using single-target fallback for finding ${finding['template-id'] || 'unknown'}` } }).catch(() => {});
              }

              if (deviceContext) {
                const severityString = (finding.info && finding.info.severity) ? finding.info.severity.toLowerCase() : 'info';
                const templateId = finding['template-id'] || 'unknown';
                const titleStr = finding.info && finding.info.name ? finding.info.name : templateId;
                const findingType = finding.type || 'http';
                const findingHost = finding.host || matchedTarget;
                const matchedStr = finding['extracted-results'] ? ` ["${finding['extracted-results'].join('","')}"]` : '';
                
                // Reconstruct exact CLI output syntax mapping for the frontend rendering engine
                const logLine = `[${templateId}] [${findingType}] [${severityString}] ${findingHost}${matchedStr}`;

                console.log(logLine); // Push the perfectly formatted line to real-time Node terminal
                Scan.findByIdAndUpdate(scanId, { $push: { live_logs: logLine } }).catch(() => {});

                if (severityString === 'info') {
                   const infoKey = `${templateId}_${findingHost}`;
                   if (!infoDedupeSet.has(infoKey)) {
                      infoDedupeSet.add(infoKey);
                      infoCount++;
                   }
                }

                const isVuln = ['low', 'medium', 'high', 'critical'].includes(severityString);
                
                if (isVuln || payload.scanType === 'Exposure Review') {
                  
                  let remediationStr = 'None provided.';
                  if (finding.info && finding.info.remediation) {
                    remediationStr = finding.info.remediation;
                  }

                  let cveStr = 'N/A';
                  if (finding.info && finding.info.classification && finding.info.classification['cve-id']) {
                    cveStr = finding.info.classification['cve-id'][0];
                  }

                  const cvssMap = { 'critical': 10.0, 'high': 7.5, 'medium': 5.0, 'low': 2.5 };
                  const cvss = cvssMap[severityString] || 0;

                  const dedupeKey = `${scanId}_${deviceContext.deviceId}_${titleStr}_${matchedTarget}_${deviceContext.port}`;
                  if (!findingDocsMap.has(dedupeKey)) {
                    findingDocsMap.set(dedupeKey, {
                      scan_id: scanId,
                      device_id: deviceContext.deviceId,
                      owner: scanOwner,
                      title: `Nuclei: ${titleStr}`,
                      cve_id: cveStr,
                      severity_level: severityString.charAt(0).toUpperCase() + severityString.slice(1),
                      cvss_score: cvss,
                      port: deviceContext.port,
                      protocol: deviceContext.protocol,
                      service_name: deviceContext.service_name,
                      description: finding.info && finding.info.description ? finding.info.description : `Detected template ${finding['template-id']}`,
                      evidence: `Matched at ${matchedTarget}. Extracted results: ${finding['extracted-results'] ? finding['extracted-results'].join(', ') : 'None'}`,
                      remediation: remediationStr
                    });
                  }
                }
              }
            } catch (e) {
              const cleanChunk = chunk.replace(/\x1b\[[0-9;]*m/g, '');
              // Pipe orphaned stdout metrics bypassing the JSON parser natively backwards to MongoDB
              if (cleanChunk.startsWith('[INF]') || cleanChunk.startsWith('[WRN]') || cleanChunk.startsWith('[ERR]')) {
                Scan.findByIdAndUpdate(scanId, { $push: { live_logs: cleanChunk } }).catch(() => {});
              } else if (payload.scanType === 'DVWA Vulnerability Scan' && cleanChunk.startsWith('[')) {
                
                Scan.findByIdAndUpdate(scanId, { $push: { live_logs: cleanChunk } }).catch(() => {});
                
                const match = cleanChunk.match(/^\[(.*?)\] \[(.*?)\] \[(.*?)\] (.*?)(?: \[(.*)\])?$/);
                if (match) {
                   const [_, templateId, findingType, severityString, matchedTarget, extracted] = match;

                   if (severityString === 'info') {
                      const infoKey = `${templateId}_${matchedTarget}`;
                      if (!infoDedupeSet.has(infoKey)) {
                         infoDedupeSet.add(infoKey);
                         infoCount++;
                      }
                   }
                   
                   let deviceContext = null;
                   const metaMap = kind === 'web' ? webTargetsMap : networkTargetsMap;
                   if (metaMap.size > 0) deviceContext = Array.from(metaMap.values())[0];

                   if (deviceContext) {
                     const isVuln = ['low', 'medium', 'high', 'critical'].includes(severityString);
                     if (isVuln) {
                       const cvssMap = { 'critical': 10.0, 'high': 7.5, 'medium': 5.0, 'low': 2.5 };
                       const dedupeKey = `${scanId}_${deviceContext.deviceId}_${templateId}_${matchedTarget}_${deviceContext.port}`;
                       if (!findingDocsMap.has(dedupeKey)) {
                         findingDocsMap.set(dedupeKey, {
                           scan_id: scanId,
                           device_id: deviceContext.deviceId,
                           owner: scanOwner,
                           title: `Nuclei: ${templateId}`,
                           cve_id: 'N/A',
                           severity_level: severityString.charAt(0).toUpperCase() + severityString.slice(1),
                           cvss_score: cvssMap[severityString] || 0,
                           port: deviceContext.port,
                           protocol: deviceContext.protocol,
                           service_name: deviceContext.service_name,
                           description: `Detected template ${templateId}`,
                           evidence: `Matched at ${matchedTarget}. Extracted: ${extracted || 'None'}`,
                           remediation: 'None provided.'
                         });
                       }
                     }
                   }
                }
              }
            }
          }
        });

        proc.on('close', (code) => {
          untrackProcess(scanId, proc);
          Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[SYS] Process ${kind} exited with code ${code}` } }).catch(() => {});
          resolve({ kind, code });
        });

        proc.on('error', (err) => {
          untrackProcess(scanId, proc);
          console.error(`[NUCLEI SCAN] Process execution error on ${kind} targets:`, err);
          Scan.findByIdAndUpdate(scanId, { $push: { live_logs: `[SYS] Process ${kind} encountered error: ${err.message}` } }).catch(() => {});
          resolve({ kind, code: -1, error: err.message });
        });
      });
    };

    // 6. Execute Processes Wait
    await Scan.findByIdAndUpdate(scanId, { progress: 30 });
    
    let completedProcesses = 0;
    const progressPacer = () => {
      completedProcesses++;
      if (completedProcesses === 1) {
         Scan.findByIdAndUpdate(scanId, { progress: 60 }).catch(() => {});
      }
    };
    
    const results = await Promise.all([
      executeNuclei(webTargetFile, selectedWebTemplates, 'web').then(r => { progressPacer(); return r; }),
      executeNuclei(netTargetFile, selectedNetTemplates, 'network').then(r => { progressPacer(); return r; })
    ]);
    
    const failedProcess = results.find(r => r.code !== 0);
    if (failedProcess) {
      throw new Error(`${failedProcess.kind} nuclei process failed with exit code ${failedProcess.code}${failedProcess.error ? ': ' + failedProcess.error : ''}`);
    }

    // 7. Reconcile Findings (Lifecycle Management)
    await Scan.findByIdAndUpdate(scanId, { progress: 85 });
    
    const currentFindings = Array.from(findingDocsMap.values());
    let insertedCount = 0;
    let upDatedCount = 0;
    let reconciledSolvedCount = 0;

    // We reconcile per device that was actually scanned
    for (const device of devices) {
      const deviceId = device._id;
      
      // 1. Get all currently 'Open' Nuclei vulnerabilities for this device
      // We only target those with "Nuclei: " prefix to avoid touching other scanner types
      const existingOpen = await Vulnerability.find({ 
        device_id: deviceId, 
        status: 'Open', 
        title: { $regex: /^Nuclei: / } 
      });

      const findingsForDevice = currentFindings.filter(f => f.device_id.toString() === deviceId.toString());
      const matchedExistingIds = new Set();

      for (const finding of findingsForDevice) {
        // Try to find a match in the 'Open' list
        // Match criteria: title, port, and device_id
        const match = existingOpen.find(ex => 
          ex.title === finding.title && 
          ex.port === finding.port
        );

        if (match) {
          // Update existing
          await Vulnerability.findByIdAndUpdate(match._id, {
            last_seen: new Date(),
            scan_id: scanId,
            owner: scanOwner,
            evidence: finding.evidence // Update evidence with latest
          });
          matchedExistingIds.add(match._id.toString());
          upDatedCount++;
        } else {
          // Insert new
          await new Vulnerability({
            ...finding,
            first_seen_scan_id: scanId,
            detected_at: new Date(),
            last_seen: new Date(),
            status: 'Open'
          }).save();
          insertedCount++;
        }
      }

      // 2. Mark "Solved"
      // If an existing 'Open' vulnerability for this device was NOT seen in this scan, mark as Solved
      // IMPORTANT: We only do this if the vulnerability's port was actually in the target list for this scan
      const scannedPorts = new Set();
      const webPortsMatched = Array.from(webTargetsMap.values()).filter(v => v.deviceId === deviceId.toString()).map(v => v.port);
      const netPortsMatched = Array.from(networkTargetsMap.values()).filter(v => v.deviceId === deviceId.toString()).map(v => v.port);
      [...webPortsMatched, ...netPortsMatched].forEach(p => scannedPorts.add(p));

      for (const ex of existingOpen) {
        if (!matchedExistingIds.has(ex._id.toString()) && scannedPorts.has(ex.port)) {
          await Vulnerability.findByIdAndUpdate(ex._id, { status: 'Solved' });
          reconciledSolvedCount++;
        }
      }
    }

    await Scan.findByIdAndUpdate(scanId, {
      status: 'Completed',
      progress: 100,
      result_summary: `Targeted validation completed against ${devices.length} assets. Discovered ${insertedCount} new, updated ${upDatedCount} existing, and resolved ${reconciledSolvedCount} vulnerabilities. Found ${infoCount} informational findings.`,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
    console.log(`[NUCLEI SCAN] Completed cleanly. Found ${insertedCount} items.`);

  } catch (error) {
    console.error('[NUCLEI SCAN] Fatal error:', error.message);
    await Scan.findByIdAndUpdate(scanId, {
      status: 'Failed',
      error_message: 'Targeted scanning logic failed: ' + error.message,
      ended_at: new Date()
    });
    notifyScanUser(scanId);
  } finally {
    if (fs.existsSync(webTargetFile)) fs.unlinkSync(webTargetFile);
    if (fs.existsSync(netTargetFile)) fs.unlinkSync(netTargetFile);
  }
}

// ========== SYSTEM CONFIGURATION ========== //

router.get('/system/config', requireFeature('systemSettings'), async (req, res) => {
  try {
    let settings = await SystemSettings.findOne();
    if (!settings) {
      settings = new SystemSettings();
      await settings.save();
    }
    res.json(settings);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.put('/system/config', requireFeature('systemSettings'), async (req, res) => {
  try {
    let settings = await SystemSettings.findOne();
    if (!settings) {
      settings = new SystemSettings();
    }
    
    // Update fields conditionally
    if (req.body.general) {
      settings.general = { ...settings.general, ...req.body.general };
    }
    if (req.body.smtp) {
      settings.smtp = { ...settings.smtp, ...req.body.smtp };
    }
    if (req.body.dataRetention) {
      settings.dataRetention = { ...settings.dataRetention, ...req.body.dataRetention };
    }
    if (req.body.scanPreferences) {
      settings.scanPreferences = { ...settings.scanPreferences, ...req.body.scanPreferences };
    }
    
    await settings.save();
    res.json(settings);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// ========== DASHBOARD WIDGETS ========== //

router.get('/dashboard/compliance', async (req, res) => {
  try {
    const devices = await Device.find(await scopedDeviceQuery(req.user));
    const policies = await Policy.find();
    
    let compliantDevices = 0;
    let nonCompliantDevices = 0;
    const violations = []; // one entry per non-compliant device, with reasons

    devices.forEach(device => {
      const reasons = [];

      // Collect every policy this device breaks (so the UI can explain "why").
      for (const policy of policies) {
        if (isBlockingPolicy(policy)) {
          // Policy says the port MUST be closed — an open match is a violation.
          const match = (device.open_ports || []).find(portInfo => policyMatchesPort(policy, portInfo));
          if (match) {
            reasons.push({
              policyId: policy.policy_id,
              port: match.port,
              protocol: match.protocol || policy.protocol,
              detail: `Port ${match.port} is open but policy requires it ${policy.status}`
            });
          }
        } else if (/^Open$/i.test(policy.status || '')) {
          // Policy says the port MUST be open — only penalise devices we actually scanned.
          const hasOpenPort = (device.open_ports || []).some(portInfo => policyMatchesPort(policy, portInfo));
          if (!hasOpenPort && (device.open_ports || []).length > 0) {
            reasons.push({
              policyId: policy.policy_id,
              port: policy.port,
              protocol: policy.protocol,
              detail: `Port ${policy.port} should be open per policy but was not detected`
            });
          }
        }
      }

      if (reasons.length === 0) {
        compliantDevices++;
      } else {
        nonCompliantDevices++;
        violations.push({
          deviceId: device._id,
          ip: device.ip_address,
          hostname: device.hostname || null,
          reasons
        });
      }
    });

    const totalDevices = devices.length;
    let complianceScore = 100;
    if (totalDevices > 0) {
       complianceScore = Math.round((compliantDevices / totalDevices) * 100);
    }

    res.json({
      score: complianceScore,
      totalDevices,
      compliantDevices,
      nonCompliantDevices,
      activePolicies: policies.length,
      violations
    });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

// ========== SYSTEM IMPORT / EXPORT ========== //

router.get('/system/export', requireAdmin, async (req, res) => {
  try {
    const data = {
      users: await User.find({}),
      devices: await Device.find({}),
      scans: await Scan.find({}),
      vulnerabilities: await Vulnerability.find({}),
      policies: await Policy.find({})
    };
    res.json(data);
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

router.post('/system/import', requireAdmin, async (req, res) => {
  try {
    const data = req.body;

    // Validate the payload shape BEFORE wiping anything. A malformed or empty
    // body must never be allowed to clear the database.
    const collections = ['users', 'devices', 'scans', 'vulnerabilities', 'policies'];
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ error: 'Invalid import file: expected a JSON object.' });
    }
    const hasAnyValidCollection = collections.some(
      (key) => Array.isArray(data[key])
    );
    if (!hasAnyValidCollection) {
      return res.status(400).json({ error: 'Invalid import file: no recognizable data collections found.' });
    }
    // Any provided collection must be an array (reject mixed/garbage shapes).
    for (const key of collections) {
      if (data[key] !== undefined && !Array.isArray(data[key])) {
        return res.status(400).json({ error: `Invalid import file: "${key}" must be a list.` });
      }
    }

    // Clear existing local data to cleanly overwrite
    await User.deleteMany({});
    await Device.deleteMany({});
    await Scan.deleteMany({});
    await Vulnerability.deleteMany({});
    await Policy.deleteMany({});

    // Re-insert exact data mappings exported
    if (data.users && data.users.length > 0) await User.insertMany(data.users);
    if (data.devices && data.devices.length > 0) await Device.insertMany(data.devices);
    if (data.scans && data.scans.length > 0) await Scan.insertMany(data.scans);
    if (data.vulnerabilities && data.vulnerabilities.length > 0) await Vulnerability.insertMany(data.vulnerabilities);
    if (data.policies && data.policies.length > 0) await Policy.insertMany(data.policies);

    res.json({ message: 'Database imported successfully.' });
  } catch (error) {
    console.error('[api] Unexpected error:', error);
    res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
  }
});

module.exports = router;

// --- BACKGROUND SCHEDULER ---
// Data Retention Policy Cleanup
setInterval(async () => {
  try {
    const settings = await SystemSettings.findOne();
    if (settings && settings.dataRetention && settings.dataRetention.scanHistoryDays > 0) {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - settings.dataRetention.scanHistoryDays);
      
      const result = await Scan.deleteMany({ started_at: { $lt: cutoffDate } });
      if (result.deletedCount > 0) {
        console.log(`[DATA RETENTION] Automatically pruned ${result.deletedCount} historical scans.`);
      }
    }
  } catch (err) {
    console.error('[DATA RETENTION] Error during cleanup:', err.message);
  }
}, 3600000); // Check every hour
// Periodically checks the database for Scheduled scans that are due, and executes them.
setInterval(async () => {
  try {
    const now = new Date();
    // Find scans safely scheduled in the past or exactly now, but only fire them once
    const dueScans = await Scan.find({ status: 'Scheduled', scheduled_at: { $lte: now } });

    for (const scan of dueScans) {
      console.log(`[SCHEDULER] Triggering scheduled scan ${scan._id}`);
      scan.status = 'Pending';
      scan.started_at = new Date();
      await scan.save();

      const SCAN_RUNNERS = {
        'Quick Scan (Ping Sweep)': runQuickScan,
        'Full Discovery Scan': runFullDiscoveryScan,
        'Full Scan (Ports & OS)': runFullPortScan,
        'Deep Discovery (Aggressive)': runDeepDiscoveryScan
      };

      const runner = SCAN_RUNNERS[scan.scan_type] || runQuickScan;
      // Fire and forget
      runner(scan._id, scan.target);
    }
  } catch (err) {
    console.error('[SCHEDULER] Error checking due scans:', err.message);
  }
}, 10000); // Poll every 10 seconds

module.exports = router;
