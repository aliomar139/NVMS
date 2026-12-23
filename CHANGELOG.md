# Changelog

## Unreleased

### Security

- `xlsx` updated to 0.20.3, which fixes two known problems

## 1.0.0 (2026-12-23)

First public version.

### Added

- Device discovery with Nmap, grouped by network
- Checks with Nuclei, OWASP ZAP and ffuf, with all findings on one severity scale
- Port policies, scan history and calendar, planned discovery scans, shift reports and an audit log
- PDF and Excel exports
- Admin, analyst and user roles, checked by the server
- Sample data with `npm run demo`
- Install scripts for Windows and macOS

### Security

- The server answers only the computer it runs on by default
- `npm run setup` generates the session secret and the ZAP key on each computer
