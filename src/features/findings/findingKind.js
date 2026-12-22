// Which scanner produced the finding — inferred from the title prefix the
// backend writes (ZAP:, Nuclei:, ffuf:) or the policy-violation shape.
export const getEngine = (finding) => {
  const title = (finding.title || '').toLowerCase();
  if (title.startsWith('zap:')) return 'ZAP';
  if (title.startsWith('ffuf:')) return 'ffuf';
  if (title.startsWith('nuclei:')) return 'Nuclei';
  if (title.includes('policy violation') || (finding.cve_id || '').toUpperCase().includes('POLICY')) return 'Policy';
  return 'Other';
};

// Classify a finding by vulnerability TYPE (independent of which engine found
// it), so nuclei / ZAP / ffuf / policy findings all map to meaningful,
// comparable categories rather than the tool's own name.
export const getCategory = (finding) => {
  const text = `${finding.title || ''} ${finding.description || ''} ${finding.cve_id || ''} ${finding.evidence || ''}`.toLowerCase();
  const cve = (finding.cve_id || '').toUpperCase();

  if (finding.policy_id || text.includes('policy violation')) return 'Policy Violation';
  if (text.includes('xss') || text.includes('cross site') || text.includes('cross-site scripting')) return 'Cross-Site Scripting';
  if (text.includes('sqli') || text.includes('sql injection') || text.includes('injection') || text.includes('command exec') || text.includes(' rce') || text.includes('remote code')) return 'Injection';
  if (text.includes('csrf')) return 'CSRF';
  if ((text.includes('default') && (text.includes('login') || text.includes('cred') || text.includes('password'))) || text.includes('weak password') || text.includes('default-login')) return 'Default Credentials';
  if (text.includes('auth') || text.includes('login') || text.includes('session') || text.includes('jwt') || text.includes('unauthorized')) return 'Authentication';
  if (text.includes('csp') || text.includes('content security') || text.includes('header') || text.includes('cookie') || text.includes('hsts') || text.includes('clickjack')) return 'Headers & Cookies';
  if (text.includes('cors') || text.includes('misconfig') || text.includes('takeover') || text.includes('open redirect') || text.includes('ssrf')) return 'Misconfiguration';
  if (text.includes('exposure') || text.includes('exposed') || text.includes('disclosure') || text.includes('directory listing') || text.includes('.git') || text.includes('.env') || text.includes('backup') || text.includes('config file')) return 'Exposure';
  if (/CVE-\d{4}-\d+/.test(cve)) return 'CVE';
  if (text.includes('tech') || text.includes('detect') || text.includes('version') || text.includes('fingerprint') || text.includes('panel') || text.includes('login page')) return 'Technology';
  if (text.includes('content discovery') || (finding.title || '').toLowerCase().startsWith('ffuf:')) return 'Web Discovery';
  return 'Other';
};
