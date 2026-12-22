// What the Tools page shows: installed scanners, Docker and the practice labs.
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const {
  defaultZapCommand,
  FFUF_CMD,
  NUCLEI_CMD,
  NMAP_CMD,
  dockerDesktopCandidates,
  getDefaultFfufWordlist,
} = require('./toolPaths');
const { getZapStatus } = require('./zap');
const { execFileSafe, firstVersionLine, wait, launchWindowsGuiApp } = require('../utils/process');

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

function getDockerDesktopLaunchPath() {
  const configured = process.env.DOCKER_DESKTOP_PATH;
  const candidates = [configured, ...dockerDesktopCandidates()].filter(Boolean);

  return candidates.find(candidate => fs.existsSync(candidate)) || candidates[0];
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

module.exports = { getToolchainSnapshot, ensureDockerDesktopReady, LAB_CONTAINERS, ensureLabContainer, getContainerStatus };
