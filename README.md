# CyberGuard Dashboard

## Run locally
```bash
npm install
npm run setup   # creates your own .env with generated secrets
npm start
```

You need Node.js and a local MongoDB. The scanners (Nmap, ffuf, Nuclei, OWASP ZAP)
are only needed for the scans that use them. See the [Windows](docs/INSTALL-WINDOWS.md)
and [macOS](docs/INSTALL-MACOS.md) install guides.

### Keys and configuration
No keys are shipped with this repo. Your `.env` stays on your machine and is ignored by git.

| Setting | Do I need to do anything? |
| --- | --- |
| `JWT_SECRET` | No, `npm run setup` generates it. |
| `ZAP_API_KEY` | No, `npm run setup` generates it and the app passes it to ZAP. If you start ZAP yourself, copy the key from ZAP's API options instead. |
| `SMTP_USER`, `SMTP_PASS` | Optional. Without them, signup codes and notifications are printed in the server console. To send real email, use your own Gmail address and an [app password](https://myaccount.google.com/apppasswords). |

### Demo accounts
`npm run db:import` loads sample data. **It replaces the existing data in the database.**

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@cyberguard.com` | `adminpassword123` |
| Analyst | `analyst@cyberguard.com` | `analystpassword123` |
| User | `user@cyberguard.com` | `userpassword123` |

These passwords are public. Use them only for local testing.

## Lab Environment (DVWA)
The project includes a Dockerized DVWA lab for testing.
- **URL:** http://localhost:8580
- **Default Port:** 8580 (Host) -> 80 (Container)

## Notes
- Tailwind is configured via `tailwind.config.js` + `postcss.config.js`.
- Dark mode uses a `dark` class on `<html>` toggled by `ThemeContext`.
- **Port Conflict Fix:** Use port 8580 for DVWA on Windows to avoid excluded port ranges (8080/8081).
