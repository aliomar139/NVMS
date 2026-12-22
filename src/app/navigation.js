import { canAccessFeature } from '../../shared/rbac.js';

/**
 * The one map of the app. The sidebar lists the sections, a section with
 * several pages shows them as tabs, and search reads all pages.
 * `words` keeps older names findable.
 */
export const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: 'dashboard', pages: [
    { path: '/dashboard', label: 'Overview', feature: 'dashboard', detail: 'Risk, network map and what to fix first', words: 'dashboard home network' },
  ] },
  { id: 'devices', label: 'Devices', icon: 'devices', pages: [
    { path: '/discovery', label: 'Devices', feature: 'deviceDiscovery', detail: 'Find devices and see what they expose', words: 'device discovery inventory hosts' },
  ] },
  { id: 'scans', label: 'Scans', icon: 'radar', pages: [
    { path: '/scans', label: 'New scan', feature: 'scanConfiguration', detail: 'Check devices for known weaknesses', words: 'run vulnerability scans nuclei zap' },
    { path: '/scans-history', label: 'History', name: 'Scan history', feature: 'scansHistory', detail: 'Every scan and what it found', words: 'scans past' },
    { path: '/activity', label: 'Calendar', name: 'Scan calendar', feature: 'activityCenter', detail: 'Which days were scanned', words: 'activity center timeline' },
  ] },
  { id: 'findings', label: 'Findings', icon: 'bug_report', pages: [
    { path: '/findings', label: 'Findings', feature: 'findingsCenter', detail: 'Problems to fix, by how serious they are', words: 'findings center vulnerabilities cve' },
  ] },
  { id: 'policies', label: 'Policies', icon: 'gpp_maybe', pages: [
    { path: '/policies', label: 'Policies', feature: 'policyView', detail: 'Which ports may be open', words: 'policy management rules ports' },
  ] },
  { id: 'reports', label: 'Reports', icon: 'description', pages: [
    { path: '/reports', label: 'Write a report', feature: 'shiftReports', detail: 'Hand a shift or an incident over', words: 'submit shift report' },
    { path: '/reports-history', label: 'Past reports', feature: 'shiftReportsHistory', detail: 'Read submitted reports', words: 'reports history' },
  ] },
  { id: 'settings', label: 'Settings', icon: 'settings', apart: true, pages: [
    { path: '/settings', label: 'Preferences', name: 'Settings', feature: 'settingsProfile', detail: 'Theme, email alerts and system options', words: 'preferences mail server backup' },
    { path: '/users', label: 'People', feature: 'userManagement', detail: 'Accounts and what each role can do', words: 'user management roles permissions' },
    { path: '/toolchain', label: 'Tools', name: 'Tools and labs', feature: 'toolchain', detail: 'Scanners and practice labs', words: 'toolchain setup install' },
    { path: '/logs', label: 'Audit log', feature: 'auditLogs', detail: 'Who did what, and when', words: 'audit logs events' },
  ] },
];

export const needsSetup = (user) => user.environment_setup_required === true && user.environment_setup_completed !== true;

/** Sections and pages this person may open. Until setup is done or skipped, only the tools page is. */
export const sectionsFor = (user) => {
  if (needsSetup(user)) return [{ id: 'setup', label: 'Set up tools', icon: 'construction', pages: [{ path: '/toolchain', label: 'Tools', feature: 'toolchain' }] }];
  return SECTIONS
    .map((section) => ({ ...section, pages: section.pages.filter(({ feature }) => canAccessFeature(user, feature)) }))
    .filter(({ pages }) => pages.length);
};

export const pagesFor = (user) => sectionsFor(user).flatMap(({ icon, pages }) => pages.map((page) => ({ ...page, icon, label: page.name || page.label })));

export const isWithin = (path, pathname) => pathname === path || pathname.startsWith(`${path}/`);
export const sectionAt = (sections, pathname) => sections.find(({ pages }) => pages.some(({ path }) => isWithin(path, pathname)));
