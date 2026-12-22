// Where each scanner lives on this computer. The *_PATH values in .env win.
const fs = require('fs');
const path = require('path');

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

module.exports = {
  IS_WIN,
  zapPathCandidates,
  defaultZapCommand,
  FFUF_CMD,
  NUCLEI_CMD,
  NMAP_CMD,
  dockerDesktopCandidates,
  getDefaultFfufWordlist,
};
