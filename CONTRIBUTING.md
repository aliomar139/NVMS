# Working on NVMS CyberGuard

A web dashboard that runs network scanners on your own computer. The website (React, `src/`) asks the server (Express, `server/`), which starts Nmap, Nuclei, ZAP and ffuf and saves the results in MongoDB.

## Go to

| Task | Place |
| --- | --- |
| Change a page | `src/features/<area>/`: overview, devices, scans, findings, policies, reports, activity, people, settings, tools, auth, landing |
| Page addresses, menu, header | `src/app/App.jsx`, `src/app/navigation.js` |
| Buttons, dialogs, tables, theme | `src/ui/`, then `tailwind.config.js` and `src/index.css` for colors |
| Dates, downloads, server address | `src/lib/` |
| Change an API route | `server/routes/<topic>.js`; sign in is in `auth.js` |
| Change how a tool runs or is read | `server/scanners/`: `nmapDiscovery`, `nmapPorts`, `nuclei`, `webAssessment` (ffuf and ZAP), `zap` |
| Find a tool on this computer, start tools | `server/scanners/toolPaths.js`, `server/scanners/toolchain.js` |
| Cancel, progress and scan limit | `server/services/scanControl.js` |
| Planned scans and clean up | `server/services/scheduler.js` |
| Who may do what | `shared/rbac.js` |
| What breaks a port policy | `shared/policyRules.js` |
| Saved data | `server/models/` |

## If you change this, also check that

| Change | Check |
| --- | --- |
| `shared/` | Both sides use it. It is ES module code; the server loads it with `require('….js')` |
| A model field | The routes that send it, the pages that show it, `server/services/backup.js`, `server/scripts/demoData.js` |
| A role or permission | The route itself must refuse too. Hiding a button is not enough |
| A `scan_type` name | `src/features/scans/scanKinds.js` sorts scans by these names |
| Port rules in `server/scanners/webTargets.js` or `nuclei.js` | `src/features/scans/scanProfiles.js` repeats them for the page |
| Policy findings | `server/services/policyFindings.js`, `policyReconcile.js` and the overview's policy card |
| A value in `.env` | `.env.example`, the README table, both install scripts |
| A command in `package.json` | README, `docs/`, `install-nvms.ps1`, `setup-macos.sh` |

## Run and test

- `npm run setup`, `npm run demo`, `npm start`: website on 3000, server on 5000. Accounts are in the README.
- `npm test`: needs MongoDB, uses its own `nvms_test` database and a stand-in for Nmap. Set `TEST_MONGO_URI` to use another one.
- `npm run build`: catches broken imports in the website.
- GitHub runs the tests, the build and the README steps on Linux for every pull request (`.github/workflows/ci.yml`).
- A change to an install script also runs it on a clean Windows and macOS computer (`.github/workflows/installers.yml`).
- `xlsx` comes from cdn.sheetjs.com, because the version on npm is old and has known security problems.
- There are no automated browser tests. Open the page you changed, in light and dark, wide and phone size.

## Rules

- Users see only what their own scans found; admins see all. Every new route needs that check (`server/services/access.js`).
- Check scan targets with `server/utils/validateTarget.js` and start tools with argument lists, never a shell string built from user input.
- Severity colors are for severity only. Blue is the one accent.
- Never commit `.env` or `backup.json`.

## Send a change

1. For anything large, open an issue first.
2. Make a branch, keep it to one topic and run the tests and the build.
3. Open a pull request and say how you checked it.

Be kind: see the [code of conduct](CODE_OF_CONDUCT.md).
