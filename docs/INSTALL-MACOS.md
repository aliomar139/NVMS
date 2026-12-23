# NVMS — macOS Setup (no Docker)

A one-script setup so a Mac can run NVMS and scan **its own** local network,
the same way the Windows machine does. Uses Homebrew instead of Chocolatey.

## How to run it

1. Copy the whole NVMS project folder onto the Mac (including `setup-macos.sh`).
2. Open Terminal in the project folder and run:
   ```bash
   chmod +x setup-macos.sh
   ./setup-macos.sh
   ```
3. **Do not use `sudo`.** Homebrew refuses to run as root. (Scanning needs sudo
   later — see notes below — but installation does not.)
4. When it finishes, start NVMS from the repo root:
   ```bash
   npm start
   ```

If the script isn't inside the project folder, pass the path:
```bash
./setup-macos.sh /path/to/nvms
```

## What it installs

| Tool        | Source                | Notes |
|-------------|-----------------------|-------|
| Node.js     | `brew install node`   | runtime for the app |
| Nmap        | `brew install nmap`   | network/port scanning |
| Nuclei      | `brew install nuclei` | template-based vuln checks |
| ffuf        | `brew install ffuf`   | web content discovery |
| MongoDB     | `brew install mongodb-community` | started via `brew services` |
| OWASP ZAP   | `brew install --cask zap` | installs `/Applications/ZAP.app` |

On macOS, nmap/nuclei/ffuf all come from Homebrew (no GitHub downloads needed),
and they resolve from `PATH` — so the app finds them with no path configuration.
ZAP is the one exception: the script detects `ZAP.app` and writes its launcher
(`/Applications/ZAP.app/Contents/Java/zap.sh`) into `ZAP_PATH`.

If Homebrew isn't installed, the script installs it first.

MongoDB comes from MongoDB's own Homebrew list, not from Homebrew itself. Newer
Homebrew versions ask you to trust such packages, so the script runs `brew trust`
for the two it needs, `mongodb-community` and `mongodb-database-tools`.

It also creates `.env` at the **repo root** (where the app reads it) with
its own `JWT_SECRET` and `ZAP_API_KEY`, a local `MONGO_URI` and the detected
`ZAP_PATH`. In a `.env` that already exists, only missing secrets are filled in.

## Important: scanning on macOS

This native setup scans whatever network the Mac is physically on — exactly like
the Windows machine. Docker is avoided for the same reason as on Windows: Docker
Desktop on macOS runs containers in a Linux VM, so a containerized scanner can't
reach the real `192.168.x.x` LAN and raw-socket nmap breaks.

Two Mac-specific things to know:

- **Full nmap scans need root.** SYN scans (`-sS`) and OS detection (`-O`)
  require elevated privileges on macOS. If a scan returns empty or errors on
  permissions, run the backend with sudo:
  ```bash
  sudo npm run start:backend
  ```
- **Nuclei templates.** Before the first real Nuclei scan, fetch templates:
  ```bash
  nuclei -update-templates
  ```

## Verify it worked

```bash
nmap --version
nuclei -version
ffuf -V
mongod --version
node --version
```

## Note on the code

The server code was made cross-platform: it resolves nmap/ffuf/nuclei from
`PATH`, and picks per-OS defaults for ZAP, the SecLists wordlist, and Docker.
Windows paths still work on Windows; macOS/Linux paths work on those systems.
No code changes are needed to move between them — only a correct `.env`.
