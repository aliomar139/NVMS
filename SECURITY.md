# Security

## Report a problem

Please do not open a public issue. On this repository, go to **Security**, then **Report a vulnerability**. Only the maintainers can read it.

Say what an attacker could do, how to repeat it, and which commit you used. Use made-up addresses, not those of a real network.

## Which version gets fixes

Only the latest code on `main`.

## Known limits

- The app is made for one computer. It has no HTTPS, and the server answers only that computer unless you change `HOST`. Do not put it on the internet.
- The sample accounts have public passwords. Do not load the sample data where other people can reach the app.
- `npm audit` reports `xlsx`, which has no fixed version on npm. The app uses it only to write exports and never opens a spreadsheet with it.
- Problems in Nmap, Nuclei, ZAP or ffuf belong with those projects.
