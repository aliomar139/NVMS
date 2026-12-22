// Helpers to run other programs.
const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');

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

  console.log(`[api] launching (via WMI): ${commandLine.replace(/(key=)\S+/gi, '$1<hidden>')}`);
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

module.exports = { launchWindowsGuiApp, wait, execFileSafe, firstVersionLine };
