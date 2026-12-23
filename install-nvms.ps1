<#
================================================================================
  NVMS (CyberGuard Dashboard) - Windows one-click installer
================================================================================
  What this does (no Docker required):
    1. Ensures it runs as Administrator (self-elevates if not).
    2. Installs Chocolatey if it is not already installed.
    3. Installs the scanner + app tools:
         - Node.js LTS, MongoDB, Nmap (+ Npcap), OWASP ZAP   -> via Chocolatey
         - Nuclei                                            -> via GitHub release
    4. Detects where ZAP installed and sets the ZAP_PATH environment variable.
    5. Adds Nuclei to PATH and makes sure MongoDB is running.
    6. Sets up the NVMS app: npm install (server + client), builds the client,
       and creates a .env file with JWT_SECRET / MONGO_URI / ZAP_PATH.

  Usage:
    Right-click this file > "Run with PowerShell"  (it will ask for admin)
    or from an elevated PowerShell prompt:
        powershell -ExecutionPolicy Bypass -File .\install-nvms.ps1

  Optional parameters:
    -RepoPath  "C:\path\to\nvms"   Folder containing the NVMS project.
                                   Defaults to the folder this script lives in.
    -SkipApp                       Install tools only; skip npm/.env setup.
================================================================================
#>

[CmdletBinding()]
param(
    [string]$RepoPath,
    [switch]$SkipApp
)

$ErrorActionPreference = 'Stop'

# Windows PowerShell leaves $PSScriptRoot empty inside param() when started with -File.
if (-not $RepoPath) { $RepoPath = $PSScriptRoot }

# ----------------------------------------------------------------------------
# 0. Self-elevate to Administrator
# ----------------------------------------------------------------------------
$isAdmin = ([Security.Principal.WindowsPrincipal] `
    [Security.Principal.WindowsIdentity]::GetCurrent()
    ).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "Elevating to Administrator..." -ForegroundColor Yellow
    $argList = @(
        '-NoExit',
        '-ExecutionPolicy', 'Bypass',
        '-File', "`"$PSCommandPath`"",
        '-RepoPath', "`"$RepoPath`""
    )
    if ($SkipApp) { $argList += '-SkipApp' }
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $argList
    exit
}

function Write-Step($msg) { Write-Host "`n=== $msg ===" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "  [OK] $msg"   -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "  [!]  $msg"   -ForegroundColor Yellow }

# Returns $true if any of the given commands resolve OR any of the given paths exist.
function Test-ToolPresent {
    param([string[]]$Commands, [string[]]$Paths)
    foreach ($c in $Commands) {
        if ($c -and (Get-Command $c -ErrorAction SilentlyContinue)) { return $true }
    }
    foreach ($p in $Paths) {
        if ($p -and (Test-Path $p)) { return $true }
    }
    return $false
}

Write-Host "NVMS Windows installer starting..." -ForegroundColor White

# ----------------------------------------------------------------------------
# 1. Install Chocolatey if missing
# ----------------------------------------------------------------------------
Write-Step "Checking for Chocolatey"
if (Get-Command choco -ErrorAction SilentlyContinue) {
    Write-Ok "Chocolatey already installed."
} else {
    Write-Warn "Chocolatey not found. Installing it now..."
    Set-ExecutionPolicy Bypass -Scope Process -Force
    [System.Net.ServicePointManager]::SecurityProtocol = `
        [System.Net.ServicePointManager]::SecurityProtocol -bor 3072
    Invoke-Expression ((New-Object System.Net.WebClient).DownloadString(
        'https://community.chocolatey.org/install.ps1'))
    # Reload PATH so 'choco' is available in this session
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
                [Environment]::GetEnvironmentVariable('Path', 'User')
    Write-Ok "Chocolatey installed."
}

# ----------------------------------------------------------------------------
# 2. Install tools via Chocolatey
# ----------------------------------------------------------------------------
Write-Step "Installing Chocolatey tools (only what's missing)"
# nmap pulls in Npcap, which is required for raw-socket scanning.
# Npcap's installer may briefly show a GUI / license prompt - that is normal.

# Candidate locations where ZAP may already live (reused later to set ZAP_PATH)
$zapCandidates = @(
    "$env:ProgramFiles\ZAP\Zed Attack Proxy",
    "${env:ProgramFiles(x86)}\ZAP\Zed Attack Proxy",
    "C:\Tools\ZAP"
)

# Node.js
if (Test-ToolPresent -Commands 'node') {
    Write-Ok "Node.js already present - skipping."
} else {
    Write-Host "  -> choco install nodejs-lts" -ForegroundColor DarkGray
    choco install nodejs-lts -y --no-progress
}

# Slow connections need more than the default 45 minutes for MongoDB (about 1 GB) and ZAP.
# MongoDB (command, default folder, or existing service)
if ((Test-ToolPresent -Commands 'mongod' -Paths "$env:ProgramFiles\MongoDB") -or
    (Get-Service -Name 'MongoDB' -ErrorAction SilentlyContinue)) {
    Write-Ok "MongoDB already present - skipping."
} else {
    Write-Host "  -> choco install mongodb" -ForegroundColor DarkGray
    choco install mongodb -y --no-progress --execution-timeout 14400
}

# Nmap (skipping also avoids re-triggering the Npcap installer)
if (Test-ToolPresent -Commands 'nmap') {
    Write-Ok "Nmap already present - skipping."
} else {
    Write-Host "  -> choco install nmap" -ForegroundColor DarkGray
    choco install nmap -y --no-progress
}

# OWASP ZAP
if (Test-ToolPresent -Paths $zapCandidates) {
    Write-Ok "ZAP already present - skipping."
} else {
    Write-Host "  -> choco install zap" -ForegroundColor DarkGray
    choco install zap -y --no-progress --execution-timeout 14400
}

Write-Ok "Chocolatey step complete."

# Reload PATH after installs
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
            [Environment]::GetEnvironmentVariable('Path', 'User')

# ----------------------------------------------------------------------------
# 3. Install Nuclei + ffuf from GitHub (no reliable Chocolatey packages).
#    These install to C:\nuclei and C:\ffuf to match the paths the NVMS
#    code already expects (do NOT change to C:\Tools).
# ----------------------------------------------------------------------------
function Install-GitHubTool {
    param(
        [string]$Repo,          # e.g. 'projectdiscovery/nuclei'
        [string]$DestDir,       # e.g. 'C:\nuclei'
        [string]$AssetPattern,  # regex matching the Windows asset filename
        [string]$Name,          # display name
        [string]$Command        # binary name to test for, e.g. 'nuclei'
    )
    Write-Step "Installing $Name (latest Windows release) -> $DestDir"

    # Skip the download if it's already on PATH or already in the target folder.
    if (Test-ToolPresent -Commands $Command -Paths (Join-Path $DestDir "$Command.exe")) {
        Write-Ok "$Name already present - skipping download."
    } else {
    New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
    try {
        $headers = @{ 'User-Agent' = 'nvms-installer' }
        $release = Invoke-RestMethod -Headers $headers `
            -Uri "https://api.github.com/repos/$Repo/releases/latest"
        $asset = $release.assets |
            Where-Object { $_.name -match $AssetPattern } |
            Select-Object -First 1
        if (-not $asset) { throw "No asset matching '$AssetPattern' in latest release." }

        $zipPath = Join-Path $env:TEMP $asset.name
        Write-Host "  -> downloading $($asset.name)" -ForegroundColor DarkGray
        Invoke-WebRequest -Headers $headers -Uri $asset.browser_download_url -OutFile $zipPath
        Expand-Archive -Path $zipPath -DestinationPath $DestDir -Force
        Remove-Item $zipPath -Force
        Write-Ok "$Name installed to $DestDir"
    } catch {
        Write-Warn "Automatic $Name install failed: $($_.Exception.Message)"
        Write-Warn "Download manually from https://github.com/$Repo/releases and unzip into $DestDir"
    }
    }  # end else (not already present)

    # Ensure on the machine PATH regardless (idempotent) - covers a manual install
    # that wasn't yet on PATH.
    $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    if ($machinePath -notlike "*$DestDir*") {
        [Environment]::SetEnvironmentVariable('Path', "$machinePath;$DestDir", 'Machine')
        $env:Path += ";$DestDir"
        Write-Ok "Added $DestDir to PATH."
    }
}

Install-GitHubTool -Repo 'projectdiscovery/nuclei' -DestDir 'C:\nuclei' `
    -AssetPattern 'windows_amd64\.zip$' -Name 'Nuclei' -Command 'nuclei'
Install-GitHubTool -Repo 'ffuf/ffuf' -DestDir 'C:\ffuf' `
    -AssetPattern 'windows_amd64\.zip$' -Name 'ffuf' -Command 'ffuf'

# Fetch Nuclei templates - required before the first Nuclei scan, or scans
# return no results.
Write-Step "Updating Nuclei templates"
$nucleiExe = if (Test-Path 'C:\nuclei\nuclei.exe') { 'C:\nuclei\nuclei.exe' } else { 'nuclei' }
# Nuclei prints its normal messages to stderr, which 'Stop' would treat as a failure.
$ErrorActionPreference = 'Continue'
$global:LASTEXITCODE = 1
try { & $nucleiExe -update-templates 2>&1 | Out-Null } catch { }
$ErrorActionPreference = 'Stop'
if ($LASTEXITCODE -eq 0) {
    Write-Ok "Nuclei templates updated."
} else {
    Write-Warn "Could not update Nuclei templates now. Run 'nuclei -update-templates' later."
    Write-Warn "If Windows Defender blocks them, see 'Nuclei on Windows' in the README."
}

# ----------------------------------------------------------------------------
# 4. Detect ZAP install path and set ZAP_PATH
# ----------------------------------------------------------------------------
Write-Step "Locating ZAP and setting ZAP_PATH"
# The app spawns ZAP_PATH directly, so it must be the FULL path to zap.bat -
# not the folder.
$zapBatCandidates = @(
    "C:\Tools\ZAP\Zed Attack Proxy\zap.bat",
    "$env:ProgramFiles\ZAP\Zed Attack Proxy\zap.bat",
    "${env:ProgramFiles(x86)}\ZAP\Zed Attack Proxy\zap.bat"
)
$zapBat = $null
foreach ($c in $zapBatCandidates) {
    if (Test-Path $c) { $zapBat = $c; break }
}
# Fall back to a broad search if not in the usual spots
if (-not $zapBat) {
    $found = Get-ChildItem -Path 'C:\Program Files','C:\Program Files (x86)','C:\Tools' `
        -Filter 'zap.bat' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { $zapBat = $found.FullName }
}
if ($zapBat) {
    [Environment]::SetEnvironmentVariable('ZAP_PATH', $zapBat, 'Machine')
    $env:ZAP_PATH = $zapBat
    Write-Ok "ZAP_PATH set to: $zapBat"
} else {
    Write-Warn "Could not locate zap.bat. Set ZAP_PATH manually to ...\Zed Attack Proxy\zap.bat"
}

# ----------------------------------------------------------------------------
# 5. Ensure MongoDB service is running
# ----------------------------------------------------------------------------
Write-Step "Ensuring MongoDB is running"
$mongoSvc = Get-Service -Name 'MongoDB' -ErrorAction SilentlyContinue
if ($mongoSvc) {
    try {
        # First the startup type: a disabled service cannot be started.
        Set-Service 'MongoDB' -StartupType Automatic
        if ($mongoSvc.Status -ne 'Running') { Start-Service 'MongoDB' }
        Write-Ok "MongoDB service is running (auto-start enabled)."
    } catch {
        Write-Warn "MongoDB did not start: $($_.Exception.Message) Start it in 'services.msc'."
    }
} else {
    Write-Warn "MongoDB service not found. It may need a manual start; check 'services.msc'."
}

# ----------------------------------------------------------------------------
# 6. App setup (npm install + .env)
# ----------------------------------------------------------------------------
if ($SkipApp) {
    Write-Step "Skipping app setup (-SkipApp specified)"
} else {
    Write-Step "Setting up the NVMS app in: $RepoPath"

    if (-not (Test-Path (Join-Path $RepoPath 'package.json')) -and
        -not (Test-Path (Join-Path $RepoPath 'server'))) {
        Write-Warn "No package.json or server/ folder found in $RepoPath."
        Write-Warn "Re-run with -RepoPath pointing at the NVMS project folder to finish app setup."
    } else {
        # Single root package.json (Vite frontend + server/ backend). Install at root.
        Push-Location $RepoPath
        Write-Host "  -> npm install" -ForegroundColor DarkGray
        npm install

        # Build the React frontend if a build script exists.
        $pkgJson = Get-Content 'package.json' -Raw | ConvertFrom-Json
        if ($pkgJson.scripts.build) {
            Write-Host "  -> npm run build (frontend)" -ForegroundColor DarkGray
            npm run build
        }
        Pop-Location

        # Create .env at the REPO ROOT. dotenv loads from the server's working
        # directory, which is the repo root ('nodemon server/index.js'). Do not
        # overwrite an existing .env.
        $envFile = Join-Path $RepoPath '.env'

        if (Test-Path $envFile) {
            Write-Warn ".env already exists at $envFile - leaving it untouched."
        } else {
            $bytes = New-Object 'System.Byte[]' 48
            [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
            $jwtSecret = [Convert]::ToBase64String($bytes)
            $zapVal = if ($env:ZAP_PATH) { $env:ZAP_PATH } else { 'C:\Tools\ZAP\Zed Attack Proxy\zap.bat' }

            @"
# Auto-generated by install-nvms.ps1
MONGO_URI=mongodb://127.0.0.1:27017/cyberguard
JWT_SECRET=$jwtSecret
DEBUG=false

# Scanner tools resolve from PATH (C:\nuclei and C:\ffuf are added by this script).
NMAP_PATH=
FFUF_PATH=
NUCLEI_PATH=

# OWASP ZAP - full path to zap.bat
ZAP_PATH=$zapVal
ZAP_HOST=127.0.0.1
ZAP_PORT=8080
ZAP_API_KEY=
FFUF_WORDLIST=
"@ | Set-Content -Path $envFile -Encoding UTF8
            Write-Ok "Created .env at $envFile (random JWT_SECRET generated)."
        }

        # Fill in secrets that are still empty, such as the key the app uses to talk to ZAP.
        Push-Location $RepoPath
        npm run setup
        Pop-Location
    }
}

# ----------------------------------------------------------------------------
# Done
# ----------------------------------------------------------------------------
$missing = @()
foreach ($t in 'node', 'nmap', 'nuclei', 'ffuf') {
    if (-not (Get-Command $t -ErrorAction SilentlyContinue)) { $missing += $t }
}
if (-not $mongoSvc) { $missing += 'MongoDB' }
if (-not $zapBat) { $missing += 'ZAP' }
if ($missing) {
    Write-Step "Finished, but something is missing"
    Write-Warn "Not installed: $($missing -join ', '). Check the messages above, then run this script again."
} else {
    Write-Step "Installation complete"
    Write-Ok "Installed: Node.js, MongoDB, Nmap, OWASP ZAP, Nuclei, ffuf."
}
Write-Host @"
Paths: ZAP_PATH -> ...\ZAP\Zed Attack Proxy\zap.bat; Nuclei -> C:\nuclei; ffuf -> C:\ffuf.
Nuclei and ffuf added to PATH; MongoDB auto-starts.

IMPORTANT: open a NEW terminal so the updated PATH / env vars take effect,
then start NVMS the same way you do (e.g. 'npm start' in the server folder).

Verify the tools with:
    nmap --version
    nuclei -version
    ffuf -V
    mongod --version
"@ -ForegroundColor White

Write-Host "`nPress Enter to close..." -ForegroundColor DarkGray
Read-Host | Out-Null
