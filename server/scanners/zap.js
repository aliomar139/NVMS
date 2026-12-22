// Starts OWASP ZAP and talks to its API.
const fs = require('fs');
const path = require('path');
const { IS_WIN, zapPathCandidates, defaultZapCommand } = require('./toolPaths');
const { stopIfCancelled, updateScan } = require('../services/scanControl');
const { launchWindowsGuiApp, wait } = require('../utils/process');

function zapApi(pathname, params = {}) {
  const baseUrl = process.env.ZAP_API_URL || `http://${process.env.ZAP_HOST || '127.0.0.1'}:${process.env.ZAP_PORT || '8080'}`;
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
    await updateScan(scanId, { $push: { live_logs: detail } }).catch(() => {});
    return null;
  }
}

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

async function getZapStatus() {
  try {
    const version = await zapApi('/JSON/core/view/version/');
    return {
      online: true,
      version: version.version || 'Detected',
      host: process.env.ZAP_HOST || '127.0.0.1',
      port: process.env.ZAP_PORT || '8080',
      apiKeyConfigured: !!process.env.ZAP_API_KEY
    };
  } catch (error) {
    return {
      online: false,
      version: null,
      host: process.env.ZAP_HOST || '127.0.0.1',
      port: process.env.ZAP_PORT || '8080',
      apiKeyConfigured: !!process.env.ZAP_API_KEY,
      error: error.message
    };
  }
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
  await updateScan(scanId, {
    $push: { live_logs: `[ZAP] API offline on ${target} — launching headless daemon (${zapPath}). Waiting for it to come online...` }
  }).catch(() => {});

  // Daemon needs ~10-20s to bind; poll up to 60s before giving up.
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    await wait(3000);
    stopIfCancelled(scanId);
    status = await getZapStatus();
    if (status.online) {
      await updateScan(scanId, {
        $push: { live_logs: `[ZAP] Daemon online (ZAP ${status.version}) on ${target}.` }
      }).catch(() => {});
      return status;
    }
  }

  throw new Error(`ZAP API did not come online on ${target} within 60s. Start OWASP ZAP (or the toolchain ZAP engine) and retry. Last error: ${status.error || 'unreachable'}`);
}

module.exports = { getZapStatus, ensureZapOnline, zapApiOrLog, zapApi, launchZapDesktop };
