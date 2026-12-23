<div align="center">
  <img src="public/favicon.svg" alt="" width="56" height="56">
  <h1>NVMS CyberGuard</h1>
  <p>Know what is on your network and what to fix first.</p>
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/product/overview-wide-dark.webp">
  <img src="public/product/overview-wide-light.webp" alt="Overview with a risk score, a map of 33 devices on four networks and details of the most exposed device">
</picture>

NVMS (Network Vulnerability Monitoring System) is a web dashboard you run on your own computer. It finds the devices on your network with Nmap, checks their open ports with Nuclei, OWASP ZAP and ffuf, and lists what is wrong with the worst problem at the top. Results stay in your own MongoDB database.

> [!WARNING]
> Scan only networks and devices you own or have clear permission to test. In many countries anything else is against the law.

## Try it with sample data

You need [Node.js](https://nodejs.org) 22.12 or newer (20.19 also works) and [MongoDB](https://www.mongodb.com/try/download/community) running on your computer. The scanners are not needed for this.

```bash
git clone https://github.com/aliomar139/NVMS.git
cd NVMS
npm install
npm run setup   # creates your own .env with freshly generated secrets
npm run demo    # loads a sample office network into an empty database
npm start
```

Open http://localhost:3000 and sign in:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@cyberguard.com` | `adminpassword123` |
| Analyst | `analyst@cyberguard.com` | `analystpassword123` |
| User | `user@cyberguard.com` | `userpassword123` |

These passwords are public, so keep the sample accounts on your own computer. The devices are made up, but the CVEs are real. If the database already holds something, `npm run demo` stops and tells you what it found.

## What it does

![Demo: a map fills with 33 devices, Nuclei lists known CVEs, ffuf finds a hidden admin page and passes it to ZAP, a port rule shows which devices break it, and the findings list shows the worst problem with its fix](docs/images/demo.gif)

| | |
| --- | --- |
| ![Devices grouped by network](public/product/devices-wide-light.webp) | ![Findings on a severity scale](public/product/findings-wide-light.webp) |
| **Devices.** Every device that answered, grouped by network, with new ones marked. | **Findings.** Everything the scanners reported on one scale, with evidence and a fix. |
| ![One device with its open ports](public/product/device-wide-light.webp) | ![A shift report](docs/images/reports-wide-light.webp) |
| **One device.** Its open ports, what is wrong on each, and which rule it breaks. | **Reports.** Notes for the next shift, linked to the scans behind them. |

It also has port policies (say which ports must be closed and see who breaks the rule), a scan history and calendar, planned discovery scans, PDF and Excel exports, an audit log, and a light and a dark theme.

## Use it on your own network

1. **Install the scanners.** The scripts do it for you: see [Windows](docs/INSTALL-WINDOWS.md) or [macOS](docs/INSTALL-MACOS.md). You can also install only the ones you want.

   | Scanner | Used for |
   | --- | --- |
   | [Nmap](https://nmap.org) | Finding devices, open ports and operating systems |
   | [Nuclei](https://github.com/projectdiscovery/nuclei) | Known weaknesses and published CVEs |
   | [OWASP ZAP](https://www.zaproxy.org) | Testing web applications |
   | [ffuf](https://github.com/ffuf/ffuf) | Finding hidden web pages |

2. **Create your account.** Start with an empty database, run `npm start` and sign up. Without a mail account, the sign up code is printed in the window where the server runs.
3. **Make yourself admin.** New accounts are normal users. Run `npm run make-admin -- you@example.com`, then sign out and in again.
4. **Scan.** Open **Devices**, enter your range (for example `192.168.1.0/24`) and start with **Quick**. Then go to **Scans** to check what you found.

Some Nmap scans need administrator rights. If one comes back empty, start the app from an administrator terminal (Windows) or with `sudo` (macOS).

**Nuclei on Windows.** Nuclei needs its list of checks before it can find anything. It contains descriptions of real attacks, so Windows Defender may block the download as a virus. If that happens, leave Defender on and unpack the list file by file from a Command Prompt (not PowerShell):

```bat
mkdir "%USERPROFILE%\nuclei-templates"
curl -L https://github.com/projectdiscovery/nuclei-templates/archive/refs/tags/v10.5.4.tar.gz | tar -xz --strip-components=1 -C "%USERPROFILE%\nuclei-templates"
```

Defender still checks every file. The first Nuclei scan after this can take a few minutes to start.

To practice safely, the **Tools** page can start two deliberately vulnerable web apps in Docker: DVWA on port 8580 and OWASP Juice Shop on port 3001.

### Who can do what

| | Admin | Analyst | User |
| --- | :---: | :---: | :---: |
| Scan, read findings, write reports | ✓ | ✓ | ✓ |
| See everyone's devices, scans and findings | ✓ | | |
| Change policies, people and system settings | ✓ | | |

Analysts and users see what their own scans found.

## Settings and keys

No keys come with this repository. `npm run setup` writes a `.env` file that stays on your computer and is ignored by git. Running it again never changes a value that is already set.

| Setting | Do I need it? |
| --- | --- |
| `JWT_SECRET` | Yes, and it is generated for you. It signs the sessions. |
| `ZAP_API_KEY` | Generated for you and passed to ZAP. If you start ZAP yourself, copy the key from ZAP's API options instead. |
| `HOST` | No. The server answers only your own computer. Change it only if you know why. |
| `MONGO_URI` | Only if MongoDB is not on this computer at the default port. |
| `VITE_API_URL` | Only if the server runs at another address than `http://localhost:5000`. |
| `SMTP_USER`, `SMTP_PASS` | Optional, for real emails. With Gmail, use an [app password](https://myaccount.google.com/apppasswords), not your normal one. |
| `NMAP_PATH`, `NUCLEI_PATH`, `FFUF_PATH`, `ZAP_PATH` | Only if the app cannot find a scanner. |

## Commands

| Command | What it does |
| --- | --- |
| `npm start` | Starts the server (port 5000) and the website (port 3000) |
| `npm run setup` | Creates `.env` and generates missing secrets |
| `npm run demo` | Loads the sample data. Add `-- --replace` to delete existing devices, scans, findings, policies and reports first |
| `npm run make-admin -- <email>` | Makes an account an admin |
| `npm test` | Runs the server tests. MongoDB must be running. They use their own database, `nvms_test` |
| `npm run db:export` | Saves the database to `backup.json`. Keep that file private |
| `npm run db:import` | Restores `backup.json`, replacing what is in the database |

## How it is built

```
src/              the website: React 18, Tailwind CSS, Vite
  features/       one folder per area, such as devices, scans and findings
  app/            page addresses, menu and header
  ui/  lib/       shared buttons and dialogs, small helpers
server/           Express 5 and Mongoose
  routes/         one file per topic
  scanners/       starts each scanner and reads its output
  services/       scan control, policy findings, backup, email, planned scans
  models/         users, devices, scans, findings, policies, reports
  scripts/        setup, sample data, backup
shared/           roles and policy rules, used by both sides
tests/
```

[CONTRIBUTING.md](CONTRIBUTING.md) says which file to open for a change and what else it affects.

The server runs the scanners as separate programs, reads their output and saves it to MongoDB. The website asks for progress while a scan runs.

## Good to know

- It is made for one computer. The website expects the server at `http://localhost:5000`, and there is no HTTPS, so do not put it on the internet or open it to your network.
- Scanners miss things and sometimes report problems that are not there. Confirm a finding before you act on it.
- Scans run inside the server. If you stop it, running scans are marked as failed and you start them again.

NVMS started as a group project. This is my own version, with a new interface, role based access and a simpler setup.

## License

[MIT](LICENSE)
