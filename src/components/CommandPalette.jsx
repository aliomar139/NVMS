import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
const { canAccessFeature } = require('../shared/rbac');

const STATIC_ACTIONS = [
  { type: 'Page', icon: 'dashboard', label: 'Overview', keywords: 'dashboard', detail: 'Network posture and operations overview', path: '/dashboard', feature: 'dashboard' },
  { type: 'Page', icon: 'wifi_tethering_error', label: 'Device discovery', detail: 'Discover and review network devices', path: '/discovery', feature: 'deviceDiscovery' },
  { type: 'Action', icon: 'security', label: 'Run vulnerability scan', detail: 'Open scan configuration', path: '/scans', feature: 'scanConfiguration' },
  { type: 'Page', icon: 'bug_report', label: 'Findings center', detail: 'Triage vulnerabilities and remediation status', path: '/findings', feature: 'findingsCenter' },
  { type: 'Page', icon: 'history', label: 'Scan history', detail: 'Review completed and running scans', path: '/scans-history', feature: 'scansHistory' },
  { type: 'Page', icon: 'gpp_maybe', label: 'Policy management', detail: 'View port and protocol rules', path: '/policies', feature: 'policyView' },
  { type: 'Page', icon: 'content_cut', label: 'Audit logs', detail: 'Review permitted security events', path: '/logs', feature: 'auditLogs' },
  { type: 'Page', icon: 'description', label: 'Submit report', detail: 'Create a shift or incident report', path: '/reports', feature: 'shiftReports' },
  { type: 'Page', icon: 'history_edu', label: 'Reports history', detail: 'Review submitted reports', path: '/reports-history', feature: 'shiftReportsHistory' },
  { type: 'Page', icon: 'construction', label: 'Toolchain & labs', detail: 'Scanner and lab readiness', path: '/toolchain', feature: 'toolchain' },
  { type: 'Page', icon: 'monitor_heart', label: 'Activity center', detail: 'Operational timeline', path: '/activity', feature: 'activityCenter' },
  { type: 'Page', icon: 'settings', label: 'Settings', detail: 'System preferences', path: '/settings', feature: 'settingsProfile' }
];

const CACHE_TTL_MS = 30000;
let resourceCache = {
  timestamp: 0,
  items: []
};

const fetchWithTimeout = async (url, timeoutMs = 2500) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

const includesQuery = (item, query) => (
  [item.label, item.detail, item.type, item.keywords].filter(Boolean).join(' ').toLowerCase().includes(query)
);

const CommandPalette = ({ open, onClose }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef(null);
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  useEffect(() => {
    if (!open) return;

    setQuery('');
    const cached = Date.now() - resourceCache.timestamp < CACHE_TTL_MS;
    if (cached) {
      setResources(resourceCache.items);
      setLoading(false);
      return;
    }

    setLoading(resources.length === 0);

    Promise.allSettled([
      fetchWithTimeout('http://localhost:5000/api/data/devices').then(res => res.ok ? res.json() : []),
      fetchWithTimeout('http://localhost:5000/api/data/vulnerabilities').then(res => res.ok ? res.json() : []),
      fetchWithTimeout('http://localhost:5000/api/data/scans').then(res => res.ok ? res.json() : []),
      fetchWithTimeout('http://localhost:5000/api/data/policies').then(res => res.ok ? res.json() : [])
    ]).then(([devicesResult, vulnsResult, scansResult, policiesResult]) => {
      const devices = devicesResult.value || [];
      const vulns = vulnsResult.value || [];
      const scans = scansResult.value || [];
      const policies = policiesResult.value || [];

      const nextResources = [
        ...devices.map(device => ({
          type: 'Device',
          icon: 'devices',
          label: device.hostname || device.ip_address || 'Unknown device',
          detail: `${device.ip_address || 'No IP'} | ${device.operating_system || 'Unknown OS'} | ${device.status || 'Unknown'}`,
          keywords: [device.mac_address, device.device_type].filter(Boolean).join(' '),
          path: `/discovery/${device._id}`
        })),
        ...vulns.slice(0, 80).map(vuln => ({
          type: 'Finding',
          icon: (vuln.severity_level || '').toLowerCase() === 'critical' ? 'priority_high' : 'bug_report',
          label: vuln.title || vuln.cve_id || 'Vulnerability finding',
          detail: `${vuln.severity_level || 'Unknown'} | ${vuln.device_id?.hostname || vuln.device_id?.ip_address || 'Unassigned asset'}`,
          keywords: [vuln.cve_id, vuln.service_name, vuln.port].filter(Boolean).join(' '),
          path: '/findings'
        })),
        ...scans.slice(0, 60).map(scan => ({
          type: 'Scan',
          icon: scan.status === 'Running' ? 'radar' : 'history',
          label: scan.scan_type || 'Security scan',
          detail: `${scan.status || 'Unknown'} | ${scan.target || 'No target'} | ${scan.scan_profile || 'Default profile'}`,
          keywords: [scan.result_summary, scan.triggered_by?.name].filter(Boolean).join(' '),
          path: '/scans-history'
        })),
        ...policies.slice(0, 60).map(policy => ({
          type: 'Policy',
          icon: 'rule',
          label: policy.policy_id || `${policy.protocol || 'tcp'}:${policy.port}`,
          detail: `${policy.status || 'Unknown'} | ${policy.protocol || 'tcp'}/${policy.port || 'any'} | ${policy.violation_risk_level || 'Risk not set'}`,
          path: '/policies',
          feature: 'policyView'
        }))
      ];

      resourceCache = {
        timestamp: Date.now(),
        items: nextResources
      };
      setResources(nextResources);
    }).finally(() => setLoading(false));
  }, [open, resources.length]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const results = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const availableActions = STATIC_ACTIONS.filter(item => !item.feature || canAccessFeature(user, item.feature));
    const availableResources = resources.filter(item => !item.feature || canAccessFeature(user, item.feature));
    const allItems = [...availableActions, ...availableResources];

    if (!normalizedQuery) return allItems.slice(0, 12);
    return allItems.filter(item => includesQuery(item, normalizedQuery)).slice(0, 18);
  }, [query, resources, user.role]);

  useEffect(() => { setActive(0); }, [query, open]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onInputKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!results.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => (index + step + results.length) % results.length);
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing && results[active]) {
      event.preventDefault();
      openResult(results[active]);
    }
  };

  const openResult = (item) => {
    navigate(item.path);
    onClose();
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] bg-slate-950/70 p-4 flex items-start justify-center pt-24"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label="Search" className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <span className="material-symbols-outlined text-slate-400">search</span>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={results.length ? `palette-result-${active}` : undefined}
            aria-label="Search pages, devices, findings, scans and policies"
            placeholder="Search pages, devices, CVEs, scans, policies"
            className="w-full border-none bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-0 text-sm"
          />
          <kbd className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-semibold text-slate-400">Esc</kbd>
        </div>

        <div className="max-h-[520px] overflow-y-auto overscroll-contain p-2">
          {loading && (
            <div className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-400">
              <span className="material-symbols-outlined animate-spin text-[20px]">autorenew</span>
              Syncing devices, scans, findings, and policies
            </div>
          )}

          {!loading && results.length === 0 && (
            <div className="px-6 py-12 text-center">
              <span className="material-symbols-outlined text-4xl text-slate-300">search_off</span>
              <p className="mt-2 font-semibold text-slate-700 dark:text-slate-200">No matching command or resource</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">Try a hostname, IP address, CVE, scan target, or page name.</p>
            </div>
          )}

          <div ref={listRef} id="palette-results" role="listbox" aria-label="Results">
          {results.map((item, index) => (
            <button
              key={`${item.type}-${item.label}-${item.path}-${item.detail}`}
              id={`palette-result-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={index === active}
              onMouseMove={() => setActive(index)}
              onClick={() => openResult(item)}
              style={{ contentVisibility: 'auto', containIntrinsicSize: '0 60px' }}
              className={`w-full flex items-center gap-3 rounded-lg px-3 py-3 text-left ${index === active ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
            >
              <span className="material-symbols-outlined text-slate-500 dark:text-slate-400 text-[22px]">{item.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">{item.label}</span>
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-400">{item.type}</span>
                </span>
                <span className="block truncate text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.detail}</span>
              </span>
              <span className="material-symbols-outlined text-slate-300">arrow_forward</span>
            </button>
          ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CommandPalette;
