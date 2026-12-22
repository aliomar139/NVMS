export const TEMPLATES = [
  {
    name: 'Routine shift',
    body: `Shift summary
- Watched network traffic and alerts through the shift.
- No critical incidents.

Actions taken
- Reviewed open vulnerabilities and progress on fixes.
- Checked that scheduled scans finished.

For the next shift
- `,
  },
  {
    name: 'Incident',
    body: `Incident
- Detected: <time>
- Severity: <low, medium, high or critical>
- Affected hosts: <address or name>

What happened
- 

What was done
- 

Still to do
- `,
  },
  {
    name: 'Vulnerability',
    body: `Vulnerability
- Device: <address or name>
- Finding: <title>
- Reference and severity: <CVE>, <severity>

Evidence
- <scan, port, service>

Recommended fix
- `,
  },
];
