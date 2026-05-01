# CyberGuard Dashboard

## Run locally
```bash
npm install
npm start
```

## Lab Environment (DVWA)
The project includes a Dockerized DVWA lab for testing.
- **URL:** http://localhost:8580
- **Default Port:** 8580 (Host) -> 80 (Container)

## Notes
- Tailwind is configured via `tailwind.config.js` + `postcss.config.js`.
- Dark mode uses a `dark` class on `<html>` toggled by `ThemeContext`.
- **Port Conflict Fix:** Use port 8580 for DVWA on Windows to avoid excluded port ranges (8080/8081).
