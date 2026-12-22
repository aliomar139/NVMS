export const LEVELS = ['critical', 'high', 'medium', 'low'];
const NAMES = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', none: 'None' };

export const isOpenFinding = (finding) => finding.status !== 'Solved';
export const severityOf = (finding) => {
  const level = String(finding.severity_level || '').toLowerCase();
  return LEVELS.includes(level) ? level : 'info';
};
export const severityRank = (level) => (LEVELS.includes(level) ? LEVELS.length - LEVELS.indexOf(level) : 0);

/** Worst severity among open findings, or "none". Solved ones no longer count. */
export const worstOpen = (findings) => LEVELS.find((level) => findings.some((item) => isOpenFinding(item) && severityOf(item) === level)) || 'none';
export const levelName = (level) => NAMES[level] || 'Info';
