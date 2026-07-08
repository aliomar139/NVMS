import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import VulnerabilityExplorer from '../components/vulnerabilities/VulnerabilityExplorer';
import { PageSkeleton } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import BackLink from '../components/ui/BackLink';

const SCAN_HISTORY_FILTER_STORAGE_KEY = 'scan_history_filters';
const PAGE_SIZE = 10; // scans per page

// Classify each scan by what it actually produces (mirrors the server SCAN_MAP):
//   'discovery'     → host discovery only (ping sweep) → count devices
//   'ports'         → port/service scan → count open ports
//   'vulnerability' → nuclei / web assessment → count findings
const DISCOVERY_ONLY_TYPES = new Set([
  'Quick Scan (Ping Sweep)',
  'Full Discovery Scan',
  'Scheduled Scan',
]);
const PORT_SCAN_TYPES = new Set([
  'Full Scan (Ports & OS)',
  'Deep Discovery (Aggressive)',
  'Port Scan',
]);
const getScanCategory = (scanType) => {
  if (DISCOVERY_ONLY_TYPES.has(scanType)) return 'discovery';
  if (PORT_SCAN_TYPES.has(scanType)) return 'ports';
  return 'vulnerability';
};
const isFullPortsOsScan = (scanType) => scanType === 'Full Scan (Ports & OS)';

const SCAN_CATEGORY_OPTIONS = [
  { value: 'All', label: 'All Scan Types' },
  { value: 'discovery', label: 'Device Discovery' },
  { value: 'ports', label: 'Port Scan' },
  { value: 'vulnerability', label: 'Vulnerability Scan' },
];

const countOpenPorts = (devices = []) =>
  devices.reduce((acc, d) => acc + (d.open_ports?.length || 0), 0);

// Duration as whole seconds, promoting to "Xm Ys" past the 1-minute mark.
const formatDuration = (scan) => {
  let totalSeconds = null;
  if (typeof scan.duration_seconds === 'number' && scan.duration_seconds >= 0) {
    totalSeconds = Math.round(scan.duration_seconds);
  } else if (scan.started_at && scan.ended_at) {
    totalSeconds = Math.max(0, Math.round((new Date(scan.ended_at) - new Date(scan.started_at)) / 1000));
  }
  if (totalSeconds === null) return null;
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
};

// A policy is "blocking" if its status forbids the port being open (matches server isBlockingPolicy).
const isBlockingPolicy = (policy) => /^(Denied|Closed|Block|Blocked)$/i.test(policy?.status || '');

// Tailwind classes for a port that matches a known policy, keyed by policy status.
const policyPortStyle = (policy) => {
  if (!policy) return null;
  if (isBlockingPolicy(policy)) {
    return { ring: 'border-rose-400 dark:border-rose-500/60 bg-rose-50 dark:bg-rose-900/20', dot: 'bg-rose-500', label: 'text-rose-600 dark:text-rose-400' };
  }
  if (/vpn/i.test(policy.status || '')) {
    return { ring: 'border-primary/50 bg-primary/5', dot: 'bg-primary', label: 'text-primary' };
  }
  return { ring: 'border-emerald-400 dark:border-emerald-500/60 bg-emerald-50 dark:bg-emerald-900/20', dot: 'bg-emerald-500', label: 'text-emerald-600 dark:text-emerald-400' };
};

const riskBadgeClass = (risk) => {
  switch ((risk || '').toLowerCase()) {
    case 'critical': return 'bg-rose-500 text-white';
    case 'high': return 'bg-orange-500 text-white';
    case 'medium': return 'bg-amber-500 text-white';
    case 'low': return 'bg-blue-500 text-white';
    default: return 'bg-slate-400 text-white';
  }
};

const policyRiskPortStyle = (policy) => {
  switch ((policy?.violation_risk_level || '').toLowerCase()) {
    case 'critical':
      return { ring: 'border-rose-400 dark:border-rose-500/60 bg-rose-50 dark:bg-rose-900/20', dot: 'bg-rose-500', label: 'text-rose-600 dark:text-rose-400' };
    case 'high':
      return { ring: 'border-orange-400 dark:border-orange-500/60 bg-orange-50 dark:bg-orange-900/20', dot: 'bg-orange-500', label: 'text-orange-600 dark:text-orange-400' };
    case 'medium':
      return { ring: 'border-amber-400 dark:border-amber-500/60 bg-amber-50 dark:bg-amber-900/20', dot: 'bg-amber-500', label: 'text-amber-600 dark:text-amber-400' };
    case 'low':
      return { ring: 'border-blue-400 dark:border-blue-500/60 bg-blue-50 dark:bg-blue-900/20', dot: 'bg-blue-500', label: 'text-blue-600 dark:text-blue-400' };
    default:
      return { ring: 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/40', dot: 'bg-slate-400', label: 'text-slate-600 dark:text-slate-300' };
  }
};

const policyMatchesOpenPort = (policy, portInfo) => {
  if (parseInt(policy?.port, 10) !== parseInt(portInfo?.port, 10)) return false;
  const policyProtocol = (policy?.protocol || '').toLowerCase();
  const portProtocol = (portInfo?.protocol || '').toLowerCase();
  const service = (portInfo?.service || '').toLowerCase();

  return !policyProtocol
    || policyProtocol === portProtocol
    || policyProtocol === service
    || (service && service !== 'unknown' && policyProtocol.includes(service))
    || (policyProtocol && policyProtocol !== 'unknown' && service.includes(policyProtocol));
};

const findPolicyForPort = (policies, portInfo) =>
  (policies || []).find((policy) => policyMatchesOpenPort(policy, portInfo));

const getSavedScanHistoryFilters = () => {
  try {
    return JSON.parse(localStorage.getItem(SCAN_HISTORY_FILTER_STORAGE_KEY) || '{}');
  } catch (error) {
    return {};
  }
};

// Compact page list with ellipses for large histories.
const buildPageList = (current, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('…');
  for (let i = left; i <= right; i++) pages.push(i);
  if (right < total - 1) pages.push('…');
  pages.push(total);
  return pages;
};

// Value accessors for each sortable column.
const SORT_ACCESSORS = {
  type: (s) => (s.scan_type || '').toLowerCase(),
  target: (s) => (s.target || '').toLowerCase(),
  user: (s) => (s.triggered_by?.name || '').toLowerCase(),
  status: (s) => (s.status || '').toLowerCase(),
  devices: (s) => s.devices?.length || 0,
  timing: (s) => new Date(s.started_at || 0).getTime() || 0
};

// Lightweight section divider, matching the dashboard scannable-zone pattern.
const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const getOpenPortRows = (scanDetails) =>
  (scanDetails?.scan?.devices || []).flatMap((device) =>
    (device.open_ports || []).map((portInfo, index) => ({
      id: `${device._id || device.ip_address}-${portInfo.port}-${portInfo.protocol || 'tcp'}-${index}`,
      device,
      portInfo,
      policy: findPolicyForPort(scanDetails?.policies, portInfo),
    }))
  );

const PortScanDetails = ({ scanDetails }) => {
  const portRows = getOpenPortRows(scanDetails);

  if (portRows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-32 bg-white dark:bg-slate-800/40 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800 shadow-inner">
        <div className="size-20 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center mb-6">
          <span className="material-symbols-outlined text-5xl text-slate-300">sensors_off</span>
        </div>
        <p className="text-lg font-bold text-slate-700 dark:text-slate-200">No Ports Found</p>
        <p className="text-sm text-slate-500 mt-1 max-w-xs text-center leading-relaxed">The target responded to discovery but no open ports or services were detected in this pass.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 overflow-y-auto pr-3 custom-scrollbar flex-grow pb-4">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h4 className="text-xs uppercase font-bold text-slate-400 tracking-[0.2em]">Ports Found</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Policy-matched ports are highlighted using the policy risk color.</p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-bold text-slate-400">
            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-rose-500"></span>Critical</span>
            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-orange-500"></span>High</span>
            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-amber-500"></span>Medium</span>
            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-blue-500"></span>Low</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {portRows.map(({ id, device, portInfo, policy }) => {
            const style = policy ? policyRiskPortStyle(policy) : null;
            const isViolation = policy && isBlockingPolicy(policy);
            return (
              <div
                key={id}
                className={`flex items-center justify-between p-4 rounded-xl border transition-colors ${
                  style ? style.ring : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex flex-col items-center justify-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-12 h-12 rounded-lg shrink-0">
                    <span className="text-[9px] font-bold text-slate-400 uppercase leading-none mb-1">{portInfo.protocol || 'tcp'}</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-none">{portInfo.port}</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{device.ip_address}</span>
                      <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[8px] font-bold rounded-md uppercase tracking-wider">Open</span>
                      {policy && (
                        <span className={`px-1.5 py-0.5 text-[8px] font-bold rounded-md uppercase tracking-wider bg-white/70 dark:bg-slate-800/70 ${style.label}`} title={`Policy ${policy.policy_id}: ${policy.status}`}>
                          {policy.violation_risk_level || 'Policy'} Risk
                        </span>
                      )}
                      {isViolation && (
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[8px] font-black rounded-md uppercase tracking-wider ${riskBadgeClass(policy.violation_risk_level)}`} title={`Violates policy ${policy.policy_id}`}>
                          <span className="material-symbols-outlined text-[11px]">warning</span>
                          Violation
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5 truncate">
                      {policy ? `${policy.policy_id || 'Policy'} · ${policy.status}` : 'No matching policy'}
                    </span>
                  </div>
                </div>
                <div className={`size-2 rounded-full shrink-0 ${style ? style.dot : 'bg-emerald-500'}`} />
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h4 className="text-xs uppercase font-bold text-slate-400 tracking-[0.2em]">Services</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Running services and versions detected during the port scan.</p>
          </div>
          <span className="text-[10px] font-bold text-slate-400 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full uppercase">{portRows.length} Services</span>
        </div>

        <div className="bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <div className="grid grid-cols-12 gap-3 px-4 py-2.5 bg-slate-50 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-700 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span className="col-span-4">Service</span>
            <span className="col-span-3">Version</span>
            <span className="col-span-2">Port</span>
            <span className="col-span-3">Device</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {portRows.map(({ id, device, portInfo, policy }) => {
              const style = policy ? policyRiskPortStyle(policy) : null;
              return (
                <div key={`service-${id}`} className="grid grid-cols-12 gap-3 px-4 py-3 items-center text-sm">
                  <div className="col-span-4 flex items-center gap-2 min-w-0">
                    <span className={`size-2 rounded-full shrink-0 ${style ? style.dot : 'bg-emerald-500'}`} />
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate capitalize">{portInfo.service || 'Unknown'}</span>
                  </div>
                  <span className="col-span-3 text-slate-500 dark:text-slate-400 truncate">{portInfo.version || 'Unknown version'}</span>
                  <span className="col-span-2 text-slate-700 dark:text-slate-300 font-mono text-xs">{portInfo.port}/{portInfo.protocol || 'tcp'}</span>
                  <span className="col-span-3 text-slate-500 dark:text-slate-400 truncate">{device.hostname || device.ip_address}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};

const PortScanResults = ({ scanDetails }) => {
  const devices = scanDetails?.scan?.devices || [];
  const portRows = getOpenPortRows(scanDetails);
  const showDevicesSection = isFullPortsOsScan(scanDetails?.scan?.scan_type);

  if (devices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-32 bg-white dark:bg-slate-800/40 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800 shadow-inner">
        <div className="size-20 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center mb-6">
          <span className="material-symbols-outlined text-5xl text-slate-300">sensors_off</span>
        </div>
        <p className="text-lg font-bold text-slate-700 dark:text-slate-200">No Port Data Found</p>
        <p className="text-sm text-slate-500 mt-1 max-w-xs text-center leading-relaxed">No device record with open port data is linked to this scan yet.</p>
      </div>
    );
  }

  const header = (title, description, countLabel) => (
    <div className="flex items-center justify-between gap-4 flex-wrap">
      <div>
        <h4 className="text-xs uppercase font-bold text-slate-400 tracking-[0.2em]">{title}</h4>
        {description && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{description}</p>}
      </div>
      {countLabel && <span className="text-[10px] font-bold text-slate-400 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full uppercase">{countLabel}</span>}
    </div>
  );

  const renderPortCard = (device, portInfo, idx) => {
    const policy = findPolicyForPort(scanDetails?.policies, portInfo);
    const style = policy ? policyRiskPortStyle(policy) : null;
    const isViolation = policy && isBlockingPolicy(policy);

    return (
      <div
        key={`${device._id || device.ip_address}-${portInfo.port}-${portInfo.protocol || 'tcp'}-${idx}`}
        className={`flex items-center justify-between p-4 rounded-xl border transition-colors ${style ? style.ring : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'}`}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex flex-col items-center justify-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-12 h-12 rounded-lg shrink-0">
            <span className="text-[9px] font-bold text-slate-400 uppercase leading-none mb-1">{portInfo.protocol || 'tcp'}</span>
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-none">{portInfo.port}</span>
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{device.ip_address}</span>
              <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[8px] font-bold rounded-md uppercase tracking-wider">Open</span>
              {policy && (
                <span className={`px-1.5 py-0.5 text-[8px] font-bold rounded-md uppercase tracking-wider bg-white/70 dark:bg-slate-800/70 ${style.label}`} title={`Policy ${policy.policy_id}: ${policy.status}`}>
                  {policy.violation_risk_level || 'Policy'} Risk
                </span>
              )}
              {isViolation && (
                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[8px] font-black rounded-md uppercase tracking-wider ${riskBadgeClass(policy.violation_risk_level)}`} title={`Violates policy ${policy.policy_id}`}>
                  <span className="material-symbols-outlined text-[11px]">warning</span>
                  Violation
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5 truncate">
              {policy ? `${policy.policy_id || 'Policy'} - ${policy.status}` : 'No matching policy'}
            </span>
          </div>
        </div>
        <div className={`size-2 rounded-full shrink-0 ${style ? style.dot : 'bg-emerald-500'}`} />
      </div>
    );
  };

  return (
    <div className="space-y-8 overflow-y-auto pr-3 custom-scrollbar flex-grow pb-4">
      {showDevicesSection && (
        <section className="space-y-4">
          {header('Devices Found', 'Devices included in this full ports and OS scan.', `${devices.length} Devices`)}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {devices.map((device) => {
              const portCount = (device.open_ports || []).length;
              return (
                <div key={device._id || device.ip_address} className="flex items-center gap-4 p-4 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl">
                  <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">router</span>
                  </div>
                  <div className="flex flex-col min-w-0 flex-grow">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{device.ip_address}</span>
                    <span className="text-[11px] font-bold text-slate-500 truncate">{device.hostname || 'Unknown Host'} - {device.operating_system || 'Generic OS'}</span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-900/50 px-2.5 py-1 rounded-full shrink-0 uppercase tracking-wider">
                    {portCount} {portCount === 1 ? 'Port' : 'Ports'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-4">
        {header('Ports Found', 'Policy-matched ports are highlighted using the policy risk color.', `${portRows.length} Ports`)}
        {portRows.length > 0 ? (
          <div className="space-y-4">
            {devices.map((device) => {
              const ports = device.open_ports || [];
              if (ports.length === 0) return null;
              return (
                <div key={`ports-${device._id || device.ip_address}`} className="space-y-3">
                  {showDevicesSection && <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{device.ip_address}</p>}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {ports.map((portInfo, idx) => renderPortCard(device, portInfo, idx))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 text-center bg-white dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">No open ports were detected.</p>
          </div>
        )}
      </section>

      <section className="space-y-4">
        {header('Services', 'Running services and versions detected during the port scan.', `${portRows.length} Services`)}
        <div className="space-y-4">
          {devices.map((device) => {
            const ports = device.open_ports || [];
            if (ports.length === 0) return null;
            return (
              <div key={`services-${device._id || device.ip_address}`} className="bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{device.ip_address}</span>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">{ports.length} Services</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ports.map((portInfo, idx) => {
                    const policy = findPolicyForPort(scanDetails?.policies, portInfo);
                    const style = policy ? policyRiskPortStyle(policy) : null;
                    return (
                      <div key={`service-${device._id || device.ip_address}-${idx}`} className="grid grid-cols-12 gap-3 px-4 py-3 items-center text-sm">
                        <div className="col-span-4 flex items-center gap-2 min-w-0">
                          <span className={`size-2 rounded-full shrink-0 ${style ? style.dot : 'bg-emerald-500'}`} />
                          <span className="font-bold text-slate-900 dark:text-slate-100 truncate capitalize">{portInfo.service || 'Unknown'}</span>
                        </div>
                        <span className="col-span-4 text-slate-500 dark:text-slate-400 truncate">{portInfo.version || 'Unknown version'}</span>
                        <span className="col-span-2 text-slate-700 dark:text-slate-300 font-mono text-xs">{portInfo.port}/{portInfo.protocol || 'tcp'}</span>
                        <span className="col-span-2 text-slate-500 dark:text-slate-400 truncate">{policy ? policy.violation_risk_level || 'Policy' : 'No policy'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

const ScansHistory = () => {
  const [scans, setScans] = useState([]);
  const savedFilters = getSavedScanHistoryFilters();
  const [searchQuery, setSearchQuery] = useState(savedFilters.searchQuery || '');
  const [statusFilter, setStatusFilter] = useState(savedFilters.statusFilter || 'All');
  const [scanCategoryFilter, setScanCategoryFilter] = useState(savedFilters.scanCategoryFilter || 'All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedScanDetails, setSelectedScanDetails] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('vulnerabilities');
  const [sortConfig, setSortConfig] = useState({ key: 'timing', direction: 'desc' });
  const [currentPage, setCurrentPage] = useState(1);
  const [highlightId, setHighlightId] = useState(null);
  const highlightRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const fetchScans = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch('http://localhost:5000/api/data/scans', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch scans');
        }

        const data = await response.json();
        // Sort scans by started_at descending (newest first)
        const sortedData = data.sort((a, b) => new Date(b.started_at) - new Date(a.started_at));
        setScans(sortedData);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchScans();
  }, []);

  useEffect(() => {
    localStorage.setItem(SCAN_HISTORY_FILTER_STORAGE_KEY, JSON.stringify({ searchQuery, statusFilter, scanCategoryFilter }));
  }, [searchQuery, statusFilter, scanCategoryFilter]);

  const handleViewDetails = async (scanId) => {
    setDetailsLoading(true);
    setIsModalOpen(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`http://localhost:5000/api/data/scans/${scanId}/details`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch scan details');
      const data = await response.json();
      setSelectedScanDetails(data);
      
      // Lead with the tab that matches what the scan produces.
      const category = getScanCategory(data.scan.scan_type);
      if (category === 'discovery') {
        setActiveTab('devices');
      } else if (category === 'ports') {
        setActiveTab('ports');
      } else {
        setActiveTab('vulnerabilities');
      }
    } catch (err) {
      console.error('Error fetching scan details:', err);
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleDeleteAll = async () => {
    if (!window.confirm('Are you sure you want to delete all scan history? This action cannot be undone.')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:5000/api/data/scans', {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to delete scans');
      }

      setScans([]);
    } catch (err) {
      alert(`Error deleting scans: ${err.message}`);
    }
  };

  const handleVulnerabilityStatusChange = async (vulnerabilityId, status) => {
    const res = await fetch(`http://localhost:5000/api/data/vulnerabilities/${vulnerabilityId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error('Failed to update vulnerability status');
    const updated = await res.json();
    setSelectedScanDetails(prev => prev ? ({
      ...prev,
      vulnerabilities: (prev.vulnerabilities || []).map(v => v._id === vulnerabilityId ? updated : v)
    }) : prev);
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'completed': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20';
      case 'running': return 'bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 border-blue-200 dark:border-blue-500/20';
      case 'failed': return 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400 border-red-200 dark:border-red-500/20';
      case 'pending': return 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border-amber-200 dark:border-amber-500/20';
      default: return 'bg-slate-100 text-slate-700 dark:bg-slate-500/10 dark:text-slate-400 border-slate-200 dark:border-slate-500/20';
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return '—';
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).format(date);
  };


  const scanLifecycle = ['Scheduled', 'Pending', 'Running', 'Completed'];
  const lifecycleIndex = (status) => {
    if (status === 'Failed' || status === 'Cancelled') return 2;
    const index = scanLifecycle.indexOf(status);
    return index === -1 ? 0 : index;
  };

  const filteredScans = scans.filter((scan) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch = !query ||
      (scan.scan_type || '').toLowerCase().includes(query) ||
      (scan.scan_profile || '').toLowerCase().includes(query) ||
      (scan.target || '').toLowerCase().includes(query) ||
      (scan.triggered_by?.name || '').toLowerCase().includes(query);
    const matchesStatus = statusFilter === 'All' || scan.status === statusFilter;
    const matchesCategory = scanCategoryFilter === 'All' || getScanCategory(scan.scan_type) === scanCategoryFilter;

    return matchesSearch && matchesStatus && matchesCategory;
  });

  // ── column sorting: 1st click on a column → asc, 2nd click → desc, then toggle ──
  const handleSort = (key) => {
    setSortConfig((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' }
    );
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) {
      return <span className="material-symbols-outlined text-[15px] opacity-0 group-hover:opacity-40 transition-opacity">unfold_more</span>;
    }
    return (
      <span className="material-symbols-outlined text-[15px] text-primary">
        {sortConfig.direction === 'asc' ? 'arrow_upward' : 'arrow_downward'}
      </span>
    );
  };

  const sortedScans = [...filteredScans].sort((a, b) => {
    const accessor = SORT_ACCESSORS[sortConfig.key] || SORT_ACCESSORS.timing;
    const av = accessor(a);
    const bv = accessor(b);
    if (av < bv) return sortConfig.direction === 'asc' ? -1 : 1;
    if (av > bv) return sortConfig.direction === 'asc' ? 1 : -1;
    return 0;
  });

  // ── pagination ──
  const totalPages = Math.max(1, Math.ceil(sortedScans.length / PAGE_SIZE));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedScans = sortedScans.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE);
  const pageStart = sortedScans.length === 0 ? 0 : (activePage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(activePage * PAGE_SIZE, sortedScans.length);

  useEffect(() => { setCurrentPage(1); }, [searchQuery, statusFilter, scanCategoryFilter, sortConfig]);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  // Read ?scan=<id> from the URL (e.g. arriving from Activity Center) to target a row.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('scan');
    setHighlightId(id || null);
  }, [location.search]);

  // Jump to the page containing the targeted scan.
  useEffect(() => {
    if (!highlightId || scans.length === 0) return;
    const index = sortedScans.findIndex((s) => s._id === highlightId);
    if (index !== -1) setCurrentPage(Math.floor(index / PAGE_SIZE) + 1);
  }, [highlightId, scans, sortConfig, statusFilter, scanCategoryFilter, searchQuery]);

  // Scroll the targeted row into view once it's rendered, then fade the highlight.
  // Depends on `loading` too: arriving from Activity Center sets highlightId while
  // the table is still loading (ref is null), so we re-run after data paints.
  useEffect(() => {
    if (!highlightId || loading) return;
    const node = highlightRef.current;
    if (node) {
      // Wait a frame so the row is laid out on the resolved page before scrolling.
      requestAnimationFrame(() => node.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }
    const timer = setTimeout(() => setHighlightId(null), 2600);
    return () => clearTimeout(timer);
  }, [highlightId, activePage, loading]);

  if (loading) {
    return <PageSkeleton rows={7} />;
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 rounded-xl">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
            <span className="material-symbols-outlined">error</span>
            <h3 className="font-semibold text-lg">Failed to load scans</h3>
          </div>
          <p className="text-red-600 dark:text-red-400/80 ml-8">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <BackLink />
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
            Scans History
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm max-w-2xl">
            Review the results and status of all previous vulnerability and discovery scans.
          </p>
        </div>

        {scans.length > 0 && (
          <button
            onClick={handleDeleteAll}
            className="flex items-center justify-center gap-2 px-3.5 py-2 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20 border border-red-200 dark:border-red-500/20 rounded-lg font-semibold transition-colors text-sm"
          >
            <span className="material-symbols-outlined text-lg">delete_sweep</span>
            <span className="hidden sm:inline">Delete All History</span>
          </button>
        )}
      </div>

      <section className="space-y-4">
        <SectionLabel>History</SectionLabel>
        <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700/60 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between bg-slate-50/60 dark:bg-slate-800/40">
          <div className="relative w-full sm:max-w-sm">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">search</span>
            <input
              type="text"
              placeholder="Search target, type, profile, or user..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-sm transition-shadow"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={scanCategoryFilter}
              onChange={(e) => setScanCategoryFilter(e.target.value)}
              className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-primary focus:border-primary"
            >
              {SCAN_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-primary focus:border-primary"
            >
              <option value="All">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Running">Running</option>
              <option value="Pending">Pending</option>
              <option value="Failed">Failed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60">
                {[
                  { key: 'type', label: 'Type / Profile', align: 'left' },
                  { key: 'target', label: 'Target', align: 'left' },
                  { key: 'user', label: 'Initiated By', align: 'left' },
                  { key: 'status', label: 'Status', align: 'left' },
                  { key: 'devices', label: 'Data Summary', align: 'left' },
                  { key: 'timing', label: 'Timing', align: 'right' }
                ].map((col) => (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key)}
                    aria-sort={sortConfig.key === col.key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className="py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer select-none group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className={`flex items-center gap-1 ${col.align === 'right' ? 'justify-end' : ''}`}>
                      {col.label}
                      {renderSortIcon(col.key)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
              {sortedScans.length === 0 ? (
                <tr>
                  <td colSpan="6">
                    <EmptyState
                      icon={scans.length === 0 ? 'history' : 'filter_alt_off'}
                      title={scans.length === 0 ? 'No scan history yet' : 'No scans match these filters'}
                      description={scans.length === 0 ? 'Launch a vulnerability scan or discovery scan to build an audit trail.' : 'Try another scan type, status, or search query.'}
                      actionLabel={scans.length === 0 ? 'Start Vulnerability Scan' : undefined}
                      onAction={scans.length === 0 ? () => navigate('/scans') : undefined}
                      secondaryLabel={scans.length === 0 ? 'Discover Devices' : 'Clear Filters'}
                      onSecondary={scans.length === 0 ? () => navigate('/discovery') : () => {
                        setSearchQuery('');
                        setStatusFilter('All');
                        setScanCategoryFilter('All');
                      }}
                    />
                  </td>
                </tr>
              ) : (
                paginatedScans.map((scan) => (
                  <tr
                    key={scan._id}
                    ref={scan._id === highlightId ? highlightRef : null}
                    onClick={() => handleViewDetails(scan._id)}
                    className={`transition-colors cursor-pointer group ${
                      scan._id === highlightId
                        ? 'bg-primary/5 dark:bg-primary/10 ring-2 ring-inset ring-primary/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-4 px-6">
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">{scan.scan_type}</span>
                        <span className="text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-700 w-fit px-1.5 py-0.5 rounded uppercase tracking-wider">
                          {scan.scan_profile}
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-sm text-slate-400">target</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">{scan.target}</span>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      {scan.triggered_by ? (
                        <div className="flex flex-col gap-1">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{scan.triggered_by.name}</span>
                          <span className="text-[10px] font-bold tracking-wider uppercase text-slate-500 bg-slate-100 dark:bg-slate-700 w-fit px-1.5 py-0.5 rounded">
                            {scan.triggered_by.role}
                          </span>
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400 italic">System</span>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(scan.status)}`}>
                        {scan.status === 'Running' && <div className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"></div>}
                        {scan.status}
                      </span>
                      <div className="mt-2 flex items-center gap-1.5" title="Scan lifecycle">
                        {scanLifecycle.map((stage, stageIndex) => {
                          const activeIndex = lifecycleIndex(scan.status);
                          const isProblem = scan.status === 'Failed' || scan.status === 'Cancelled';
                          const isActive = stageIndex <= activeIndex;
                          return (
                            <span
                              key={stage}
                              className={`h-1.5 flex-1 rounded-full ${isActive ? (isProblem && stageIndex === activeIndex ? 'bg-red-500' : 'bg-primary') : 'bg-slate-100 dark:bg-slate-700'}`}
                            />
                          );
                        })}
                      </div>
                      {(scan.status === 'Running' || scan.status === 'Pending') && (
                        <div className="mt-1 w-full max-w-[100px] h-1 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${scan.progress || 0}%` }}></div>
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      {(() => {
                        const category = getScanCategory(scan.scan_type);
                        let icon = 'devices';
                        let text = `${scan.devices?.length || 0} Devices`;
                        if (category === 'ports') {
                          icon = 'lan';
                          const ports = countOpenPorts(scan.devices);
                          text = `${ports} ${ports === 1 ? 'Port' : 'Ports'}`;
                        } else if (category === 'vulnerability') {
                          icon = 'bug_report';
                          const vulns = scan.vulnerability_count || 0;
                          text = `${vulns} ${vulns === 1 ? 'Vulnerability' : 'Vulnerabilities'}`;
                        }
                        return (
                          <div className="flex flex-col gap-1">
                            <span className="text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1">
                              <span className="material-symbols-outlined text-[16px]">{icon}</span>
                              {text}
                            </span>
                            {scan.result_summary && scan.result_summary !== "Pending..." && (
                              <span className="text-[10px] text-slate-500 line-clamp-1 max-w-[180px]" title={scan.result_summary}>
                                {scan.result_summary}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400 items-end">
                        <div className="flex items-center gap-1.5 font-medium">
                          <span className="material-symbols-outlined text-xs">calendar_today</span>
                          {formatDate(scan.started_at)}
                        </div>
                        {formatDuration(scan) && (
                          <div className="flex items-center gap-1.5 opacity-70">
                            <span className="material-symbols-outlined text-xs">timer</span>
                            {formatDuration(scan)} duration
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        {sortedScans.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{sortedScans.length}</span> scans
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={activePage === 1}
                aria-label="Previous page"
                className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">chevron_left</span>
              </button>
              {buildPageList(activePage, totalPages).map((page, i) =>
                page === '…' ? (
                  <span key={`gap-${i}`} className="w-9 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
                ) : (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-current={activePage === page ? 'page' : undefined}
                    className={`h-9 min-w-9 px-2 rounded-lg text-sm font-semibold tabular-nums transition-colors ${
                      activePage === page
                        ? 'bg-primary text-white shadow-sm shadow-primary/25'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    {page}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={activePage === totalPages}
                aria-label="Next page"
                className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">chevron_right</span>
              </button>
            </div>
          </div>
        )}
        </div>
      </section>

      {/* Details Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/70 animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-primary p-6 text-white shrink-0 relative shadow-lg">
              <button 
                onClick={() => {
                  setIsModalOpen(false);
                  setSelectedScanDetails(null);
                }}
                className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-all z-10"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
              
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center border border-white/20 shadow-inner">
                  <span className="material-symbols-outlined text-4xl">analytics</span>
                </div>
                <div className="flex-grow">
                  <h3 className="text-2xl font-bold leading-tight tracking-tight">
                    {detailsLoading ? 'Loading Scan Details...' : selectedScanDetails?.scan?.scan_type}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mt-1.5 text-primary-100/90 text-[13px] font-medium">
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] opacity-70">target</span>
                      Target Area: {selectedScanDetails?.scan?.target || '...'}
                    </span>
                    <span className="flex items-center gap-1.5 border-l border-white/20 pl-5">
                      <span className="material-symbols-outlined text-[16px] opacity-70">history</span>
                      Started: {selectedScanDetails?.scan ? formatDate(selectedScanDetails.scan.started_at) : '...'}
                    </span>
                    {selectedScanDetails?.scan?.scan_profile && (
                      <span className="flex items-center gap-1.5 border-l border-white/20 pl-5">
                        <span className="material-symbols-outlined text-[16px] opacity-70">description</span>
                        Profile: {selectedScanDetails.scan.scan_profile}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Blue Section Stats (Primary Visibility) */}
              {!detailsLoading && selectedScanDetails && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-emerald-500/20 flex items-center justify-center border border-emerald-500/20">
                      <span className="material-symbols-outlined text-emerald-400">check_circle</span>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase opacity-60 tracking-wider">Status</p>
                      <p className="text-sm font-bold">{selectedScanDetails.scan.status}</p>
                    </div>
                  </div>
                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-blue-500/20 flex items-center justify-center border border-blue-500/20">
                      <span className="material-symbols-outlined text-blue-400">devices</span>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase opacity-60 tracking-wider">Affected Assets</p>
                      <p className="text-sm font-bold">{selectedScanDetails.scan.devices?.length || 0} Units</p>
                    </div>
                  </div>
                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 flex items-center gap-3 overflow-hidden min-w-0">
                    <div className="size-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-white/70">router</span>
                    </div>
                    <div className="min-w-0 flex-grow">
                      <p className="text-[10px] font-bold uppercase opacity-60 tracking-wider">Key Targets</p>
                      <div className="flex items-center gap-1 mt-0.5 overflow-hidden">
                         {getScanCategory(selectedScanDetails.scan.scan_type) !== 'vulnerability' ? (
                           // Discovery / port scans run against a single IP/subnet — show what
                           // was scanned, not the hosts they happened to find.
                           <span className="text-[10px] font-bold bg-white/10 px-1.5 py-0.5 rounded whitespace-nowrap truncate">{selectedScanDetails.scan.target || '—'}</span>
                         ) : (
                           <>
                             {(selectedScanDetails.scan.devices || []).slice(0, 2).map((d, i) => (
                               <span key={i} className="text-[10px] font-bold bg-white/10 px-1.5 py-0.5 rounded whitespace-nowrap">{d.ip_address}</span>
                             ))}
                             {(selectedScanDetails.scan.devices || []).length > 2 && (
                               <span className="text-[10px] font-bold opacity-50">+{selectedScanDetails.scan.devices.length - 2}</span>
                             )}
                           </>
                         )}
                      </div>
                    </div>
                  </div>
                  {(() => {
                    const category = getScanCategory(selectedScanDetails.scan.scan_type);
                    let icon = 'report_problem';
                    let label = 'Total Risks';
                    let value = (selectedScanDetails.vulnerabilities || []).length;
                    if (category === 'discovery') {
                      icon = 'lan'; label = 'Devices Found'; value = selectedScanDetails.scan.devices?.length || 0;
                    } else if (category === 'ports') {
                      icon = 'settings_ethernet'; label = 'Open Ports'; value = countOpenPorts(selectedScanDetails.scan.devices);
                    }
                    return (
                      <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-rose-500/20 flex items-center justify-center border border-rose-500/20">
                          <span className="material-symbols-outlined text-rose-400">{icon}</span>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase opacity-60 tracking-wider">{label}</p>
                          <p className="text-sm font-bold">{value}</p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Tabs Header */}
            {!detailsLoading && selectedScanDetails && (
              <div className="flex px-6 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 shrink-0 sticky top-0 z-10">
                {(() => {
                  const category = getScanCategory(selectedScanDetails.scan.scan_type);
                  const tabClass = (tab) => `px-6 py-4 text-xs font-bold uppercase tracking-[0.1em] border-b-2 transition-all flex items-center gap-2 ${
                    activeTab === tab ? 'border-primary text-primary' : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`;
                  const portCount = countOpenPorts(selectedScanDetails.scan.devices);
                  const deviceCount = selectedScanDetails.scan.devices?.length || 0;
                  return (
                    <>
                      {category === 'ports' && (
                        <button onClick={() => setActiveTab('ports')} className={tabClass('ports')}>
                          <span className="material-symbols-outlined text-[18px]">hub</span>
                          {isFullPortsOsScan(selectedScanDetails.scan.scan_type) ? 'Scan Results' : 'Ports Found'} ({portCount})
                        </button>
                      )}
                      {category === 'discovery' && (
                        <button onClick={() => setActiveTab('devices')} className={tabClass('devices')}>
                          <span className="material-symbols-outlined text-[18px]">devices</span>
                          Found Devices ({deviceCount})
                        </button>
                      )}
                      {/* Vulnerabilities only surface on actual vulnerability scans. */}
                      {category === 'vulnerability' && (
                        <button onClick={() => setActiveTab('vulnerabilities')} className={tabClass('vulnerabilities')}>
                          <span className="material-symbols-outlined text-[18px]">bug_report</span>
                          Vulnerabilities ({(selectedScanDetails.vulnerabilities || []).length})
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {/* Modal Content */}
            <div className="flex-grow overflow-y-auto p-6 lg:p-8 custom-scrollbar bg-slate-50/30 dark:bg-slate-900/10">
              {detailsLoading ? (
                <div className="flex flex-col items-center justify-center py-32 gap-6 text-slate-400">
                  <div className="w-16 h-16 border-[5px] border-slate-200 border-t-primary rounded-full animate-spin"></div>
                  <div className="text-center">
                    <p className="font-bold text-lg text-slate-600 dark:text-slate-300">Retrieving intelligence data...</p>
                    <p className="text-sm mt-1">Fetching vulnerabilities, service details and asset profiles</p>
                  </div>
                </div>
              ) : selectedScanDetails ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-full">
                  {/* Left Column: severity breakdown — only relevant for vulnerability scans */}
                  {getScanCategory(selectedScanDetails.scan.scan_type) === 'vulnerability' && (
                  <div className="lg:col-span-3 space-y-6">
                    <div className="bg-white dark:bg-slate-800/80 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                      <h4 className="text-[11px] uppercase font-bold text-slate-400 mb-5 tracking-[0.15em] flex items-center gap-2">
                         <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                         Risk Distribution
                      </h4>
                      <div className="space-y-4">
                        {[
                          { label: 'Critical', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'critical').length, color: 'bg-rose-500' },
                          { label: 'High', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'high').length, color: 'bg-orange-500' },
                          { label: 'Medium', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'medium').length, color: 'bg-amber-500' },
                          { label: 'Low', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'low').length, color: 'bg-blue-500' },
                          { label: 'Info', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'info').length, color: 'bg-slate-400' },
                        ].map((sev) => (
                          <div key={sev.label} className="group flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className={`w-3 h-3 rounded-full ${sev.color} shadow-sm group-hover:scale-125 transition-transform`}></div>
                              <span className="text-sm font-bold text-slate-600 dark:text-slate-400">{sev.label}</span>
                            </div>
                            <span className="text-base font-bold text-slate-900 dark:text-slate-100">{sev.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  )}

                  {/* Right Column: Tabbed Content */}
                  <div className={`${getScanCategory(selectedScanDetails.scan.scan_type) === 'vulnerability' ? 'lg:col-span-9' : 'lg:col-span-12'} flex flex-col min-h-0`}>
                    {activeTab === 'devices' ? (
                      <div className="flex flex-col h-full">
                        <div className="flex items-center justify-between mb-5">
                          <h4 className="text-xs uppercase font-bold text-slate-400 tracking-[0.2em]">Devices Found in This Scan</h4>
                          <span className="text-[10px] font-bold text-slate-400 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full uppercase">{selectedScanDetails.scan.devices?.length || 0} Hosts</span>
                        </div>

                        <div className="space-y-3 overflow-y-auto pr-3 custom-scrollbar flex-grow pb-4">
                          {(selectedScanDetails.scan.devices || []).length > 0 ? (
                            selectedScanDetails.scan.devices.map((device) => {
                              const portCount = (device.open_ports || []).length;
                              return (
                                <button
                                  key={device._id}
                                  onClick={() => {
                                    setIsModalOpen(false);
                                    navigate(`/discovery/${device._id}`);
                                  }}
                                  className="w-full text-left flex items-center gap-4 p-4 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-primary/40 transition-colors"
                                >
                                  <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-[20px]">router</span>
                                  </div>
                                  <div className="flex flex-col min-w-0 flex-grow">
                                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{device.ip_address}</span>
                                    <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500 truncate">
                                      <span className="truncate">{device.hostname || 'Unknown Host'}</span>
                                      <span className="w-1 h-1 rounded-full bg-slate-300 shrink-0"></span>
                                      <span className="text-primary uppercase truncate">{device.operating_system || 'Generic OS'}</span>
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-900/50 px-2.5 py-1 rounded-full shrink-0 uppercase tracking-wider">
                                    {portCount} {portCount === 1 ? 'Port' : 'Ports'}
                                  </span>
                                  <span className="material-symbols-outlined text-slate-300 shrink-0">chevron_right</span>
                                </button>
                              );
                            })
                          ) : (
                            <div className="flex flex-col items-center justify-center py-32 bg-white dark:bg-slate-800/40 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800">
                              <div className="size-20 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center mb-6">
                                <span className="material-symbols-outlined text-5xl text-slate-300">devices_off</span>
                              </div>
                              <p className="text-lg font-bold text-slate-700 dark:text-slate-200">No Devices Found</p>
                              <p className="text-sm text-slate-500 mt-1 max-w-xs text-center leading-relaxed">The discovery pass completed but no live hosts responded on the target range.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : activeTab === 'vulnerabilities' ? (
                      <div className="flex flex-col h-full">
                        <div className="flex items-center justify-between mb-5">
                          <h4 className="text-xs uppercase font-bold text-slate-400 tracking-[0.2em]">Detailed Vulnerability Findings</h4>
                          <span className="text-[10px] font-bold text-slate-400 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full">SORTED BY SEVERITY</span>
                        </div>

                        <div className="overflow-y-auto pr-3 custom-scrollbar flex-grow pb-4 bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl">
                          <VulnerabilityExplorer
                            vulnerabilities={selectedScanDetails.vulnerabilities || []}
                            onStatusChange={handleVulnerabilityStatusChange}
                          />
                        </div>
                      </div>
                    ) : (activeTab === '__legacy_ports' ? (() => {
                      // Match discovered ports to known policies (by port number) so we can
                      // colour-code them and flag any port that violates a blocking policy.
                      const policyByPort = new Map((selectedScanDetails.policies || []).map(p => [p.port, p]));
                      return (
                      <div className="flex flex-col h-full">
                        <div className="flex items-center justify-between mb-5 gap-4 flex-wrap">
                          <h4 className="text-xs uppercase font-bold text-slate-400 tracking-[0.2em]">Discovered Ports & Service Versions</h4>
                          {/* Legend for the policy colour-coding */}
                          <div className="flex items-center gap-3 text-[10px] font-bold text-slate-400">
                            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-500"></span>Allowed</span>
                            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary"></span>VPN Only</span>
                            <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-rose-500"></span>Violation</span>
                          </div>
                        </div>

                        <div className="space-y-8 overflow-y-auto pr-3 custom-scrollbar flex-grow pb-4">
                          {selectedScanDetails.scan.devices?.some(d => (d.open_ports || []).length > 0) ? (
                            selectedScanDetails.scan.devices.map((device) => (
                              (device.open_ports || []).length > 0 && (
                                <div key={device._id} className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                                  <div className="bg-slate-50 dark:bg-slate-900/50 px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                      <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                                        <span className="material-symbols-outlined text-[20px]">router</span>
                                      </div>
                                      <div className="flex flex-col">
                                        <span className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">{device.ip_address}</span>
                                        <div className="flex items-center gap-2">
                                          <span className="text-[11px] font-bold text-slate-500">{device.hostname || 'Unknown Host'}</span>
                                          <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                                          <span className="text-[11px] font-bold text-primary uppercase">{device.operating_system || 'GENERIC OS'}</span>
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex flex-col items-end">
                                       <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Discovery Result</span>
                                       <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{device.open_ports?.length || 0} OPEN SERVICES</span>
                                    </div>
                                  </div>
                                  <div className="p-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                                      {device.open_ports.map((p, idx) => {
                                        const policy = policyByPort.get(p.port);
                                        const style = policyPortStyle(policy);
                                        const isViolation = policy && isBlockingPolicy(policy);
                                        return (
                                        <div key={idx} className={`flex items-center justify-between p-4 rounded-2xl border transition-colors ${
                                          style ? style.ring : 'bg-slate-50 dark:bg-slate-900/40 border-slate-100 dark:border-slate-800 hover:border-primary/30 hover:bg-white dark:hover:bg-slate-800'
                                        }`}>
                                          <div className="flex items-center gap-4 min-w-0">
                                            <div className="flex flex-col items-center justify-center bg-white dark:bg-slate-800 border-2 border-slate-100 dark:border-slate-700 w-12 h-12 rounded-xl shrink-0">
                                              <span className="text-[9px] font-bold text-slate-400 uppercase leading-none mb-1">{p.protocol}</span>
                                              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-none">{p.port}</span>
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-sm font-bold text-slate-800 dark:text-slate-200 capitalize">{p.service || 'Unknown'}</span>
                                                <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500 text-[8px] font-bold rounded-md uppercase tracking-wider">Open</span>
                                                {policy && (
                                                  <span className={`px-1.5 py-0.5 text-[8px] font-bold rounded-md uppercase tracking-wider bg-white/60 dark:bg-slate-800/60 ${style.label}`} title={`Policy ${policy.policy_id}: ${policy.status}`}>
                                                    {policy.status}
                                                  </span>
                                                )}
                                                {isViolation && (
                                                  <span className={`px-1.5 py-0.5 text-[8px] font-black rounded-md uppercase tracking-wider ${riskBadgeClass(policy.violation_risk_level)}`} title={`Violates policy ${policy.policy_id}`}>
                                                    ⚠ {policy.violation_risk_level || 'High'} Risk
                                                  </span>
                                                )}
                                              </div>
                                              <span className="text-[11px] text-slate-500 font-bold mt-0.5 line-clamp-1">{p.version || 'Version hidden or unknown'}</span>
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-2 pr-2 shrink-0">
                                             <div className={`size-2 rounded-full ${style ? style.dot : 'bg-emerald-500'}`}></div>
                                          </div>
                                        </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>
                              )
                            ))
                          ) : (
                            <div className="flex flex-col items-center justify-center py-32 bg-white dark:bg-slate-800/40 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800 shadow-inner">
                              <div className="size-20 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center mb-6">
                                <span className="material-symbols-outlined text-5xl text-slate-300">sensors_off</span>
                              </div>
                              <p className="text-lg font-bold text-slate-700 dark:text-slate-200">No Services Discovered</p>
                              <p className="text-sm text-slate-500 mt-1 max-w-xs text-center leading-relaxed">The target responded to discovery but no open ports or services were detected in this pass.</p>
                            </div>
                          )}
                        </div>
                      </div>
                      );
                    })() : <PortScanResults scanDetails={selectedScanDetails} />)}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="p-5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 flex justify-end items-center gap-4 shrink-0">
              <p className="text-[11px] font-bold text-slate-400 mr-auto flex items-center gap-2">
                 <span className="material-symbols-outlined text-[16px]">verified</span>
                 End-to-End Encrypted Intelligence Data
              </p>
              <button 
                onClick={() => {
                  setIsModalOpen(false);
                  setSelectedScanDetails(null);
                }}
                className="px-8 py-3 rounded-xl text-slate-600 dark:text-slate-400 font-bold uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700 transition-all text-[11px]"
              >
                Dismiss Details
              </button>
              {!detailsLoading && selectedScanDetails && getScanCategory(selectedScanDetails.scan.scan_type) === 'vulnerability' && (selectedScanDetails?.vulnerabilities || []).length > 0 && (
                <button 
                  onClick={() => {
                      setIsModalOpen(false);
                      navigate('/findings');
                  }}
                  className="px-8 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold uppercase tracking-widest hover:bg-primary dark:hover:bg-primary dark:hover:text-white transition-all shadow-xl text-[11px] flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-lg">security</span>
                  View Global Trends
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScansHistory;
