# NVMS — Windows Setup (no Docker)

A one-script setup so another machine (e.g. the doctor's Windows laptop) gets the
exact same NVMS environment you run, and can scan **its own** local network.

## How to run it

1. Copy the whole NVMS project folder (including `install-nvms.ps1`) onto the machine.
2. Right-click `install-nvms.ps1` → **Run with PowerShell**.
   - It will ask for Administrator rights — click **Yes**. (Admin is required to
     install the tools and the Npcap driver Nmap needs.)
   - Or from an elevated PowerShell prompt:
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\install-nvms.ps1
     ```
3. Wait for it to finish, then **open a new terminal** (so the updated PATH and
   environment variables load) and start NVMS the way you normally do.

### Options

```powershell
# Point at the project folder if the script isn't inside it
.\install-nvms.ps1 -RepoPath "C:\path\to\nvms"

# Install the tools only, skip npm install / .env
.\install-nvms.ps1 -SkipApp
```

## What it installs

| Tool        | Source           | Path / notes |
|-------------|------------------|--------------|
| Node.js LTS | Chocolatey       | runtime for the app |
| MongoDB     | Chocolatey       | installed as an auto-starting service |
| Nmap        | Chocolatey       | includes **Npcap** for raw-socket scanning |
| OWASP ZAP   | Chocolatey       | auto-detected → `C:\Tools\ZAP`, written to `ZAP_PATH` |
| Nuclei      | GitHub release   | latest Windows binary → `C:\nuclei` (added to PATH) |
| ffuf        | GitHub release   | latest Windows binary → `C:\ffuf` (added to PATH) |

> Nuclei and ffuf go to `C:\nuclei` and `C:\ffuf` (not `C:\Tools`) to match the
> paths the NVMS code already expects.

If Chocolatey isn't already installed, the script installs it first — a clean
Windows machine works with nothing pre-installed.

It also generates a `.env` (in `server/` if present) with a random `JWT_SECRET`,
a local `MONGO_URI`, and the detected `ZAP_PATH`. An existing `.env` is never
overwritten.

## Important: scanning on Windows

This native setup lets the laptop scan the network **it is physically connected
to** — exactly like your machine does. That's the whole reason we're not using
Docker: Docker Desktop on Windows runs containers inside a Linux VM, so a
containerized scanner can't reach the real `192.168.x.x` LAN. Running the tools
natively avoids that.

A couple of Windows notes:
- During install, **Npcap** (bundled with Nmap) may briefly show a GUI / license
  prompt. That's normal — accept it.
- Some scans need an **Administrator** terminal to use raw sockets. If a scan
  comes back empty or errors on permissions, run NVMS from an elevated terminal.
- Windows Firewall / antivirus may flag the scanners the first time — allow them.

## Verify it worked

In a new terminal:

```powershell
nmap --version
nuclei -version
ffuf -V
mongod --version
node --version
```
