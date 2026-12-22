import React, { useCallback, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import NetworkMap, { MapLegend } from '../components/dashboard/NetworkMap';
import Panel from '../components/ui/Panel';
import NetworkTopology, { MAX_SUBNETS } from '../components/dashboard/NetworkTopology';
import { groupBySubnet, isOnline, RANK } from '../components/dashboard/networkModel';
import RiskGauge from '../components/dashboard/RiskGauge';
import DeviceInspector from '../components/dashboard/DeviceInspector';
import FindingsTimeline from '../components/dashboard/FindingsTimeline';
import FixFirst from '../components/dashboard/FixFirst';
import ExposedServices from '../components/dashboard/ExposedServices';
import RecentScans from '../components/dashboard/RecentScans';
import DeviceTable from '../components/dashboard/DeviceTable';
import ComplianceWidget from '../components/dashboard/ComplianceWidget';
import EmptyState from '../components/ui/EmptyState';
import ViewSwitch, { useView } from '../components/ui/ViewSwitch';
import { useScan } from '../context/ScanContext';
const { breaksPolicy, isBlockingPolicy } = require('../shared/policyRules');

const TOPICS = ['fix', 'exposure', 'scans', 'devices'];

const Dashboard = () => {
  const navigate = useNavigate();
  const [isExporting, setIsExporting] = useState(false);
  const [environment, setEnvironment] = useState(null);
  const [environmentLoading, setEnvironmentLoading] = useState(true);
  const [environmentError, setEnvironmentError] = useState(false);
  const [collections, setCollections] = useState({ devices: [], vulns: [], scans: [], policies: [] });
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [topic, setTopic] = useView(TOPICS);
  const [view, setView] = useState(null); // map | list, or null to decide by size
  const { activeScans } = useScan();
  const hasActiveScans = (activeScans || []).length > 0;

  const fetchDashboardTelemetry = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setIsRefreshing(true);
    } else {
      setDashboardLoading(true);
    }
    setDashboardError(false);

    try {
      const [devices, vulns, scans, policies] = await Promise.all([
        fetch('http://localhost:5000/api/data/devices').then(res => {
          if (!res.ok) throw new Error('Failed to load devices');
          return res.json();
        }),
        fetch('http://localhost:5000/api/data/vulnerabilities').then(res => {
          if (!res.ok) throw new Error('Failed to load vulnerabilities');
          return res.json();
        }),
        fetch('http://localhost:5000/api/data/scans').then(res => {
          if (!res.ok) throw new Error('Failed to load scans');
          return res.json();
        }),
        fetch('http://localhost:5000/api/data/policies').then(res => {
          if (!res.ok) throw new Error('Failed to load policies');
          return res.json();
        }).catch(() => [])
      ]);
      setCollections({ devices, vulns, scans, policies });
      setLastUpdated(new Date());
      setDashboardLoading(false);
    } catch (error) {
      console.error(error);
      setDashboardError(true);
      setDashboardLoading(false);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const fetchEnvironment = useCallback(async () => {
    setEnvironmentLoading(true);
    setEnvironmentError(false);

    try {
      const res = await fetch('http://localhost:5000/api/data/toolchain/status');
      if (!res.ok) throw new Error('Failed to load environment status');
      const payload = await res.json();
      setEnvironment(payload);
      setEnvironmentLoading(false);
    } catch (error) {
      setEnvironment(null);
      setEnvironmentError(true);
      setEnvironmentLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardTelemetry();
  }, [fetchDashboardTelemetry]);

  useEffect(() => {
    let cancelled = false;

    const guardedFetchEnvironment = async () => {
      setEnvironmentLoading(true);
      setEnvironmentError(false);

      try {
        const res = await fetch('http://localhost:5000/api/data/toolchain/status');
        if (!res.ok) throw new Error('Failed to load environment status');
        const payload = await res.json();
        if (!cancelled) {
          setEnvironment(payload);
          setEnvironmentLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          setEnvironment(null);
          setEnvironmentError(true);
          setEnvironmentLoading(false);
        }
      }
    };

    if (!hasActiveScans) guardedFetchEnvironment();
    const interval = setInterval(() => {
      if (!hasActiveScans) guardedFetchEnvironment();
    }, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [hasActiveScans]);

  const handleRefreshTelemetry = async () => {
    await Promise.all([
      fetchDashboardTelemetry({ silent: true }),
      hasActiveScans ? Promise.resolve() : fetchEnvironment()
    ]);
    setRefreshKey((key) => key + 1);
  };

  const formatLastUpdated = (date) => {
    if (!date) return '';
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  };

  const devices = collections.devices;
  const vulns = collections.vulns;
  const scans = collections.scans;
  const policies = collections.policies || [];
  
  // Filter out policy-based vulnerabilities to avoid double counting, and only count Open ones
  const openVulns = vulns.filter(v => 
    (v.status || 'Open').toLowerCase() === 'open' && 
    !v.policy_id && 
    !(v.cve_id && v.cve_id.startsWith('POLICY-'))
  );

  const openVulnCounts = openVulns.reduce((acc, vuln) => {
    const severity = (vuln.severity_level || 'low').toLowerCase();
    acc[severity] = (acc[severity] || 0) + 1;
    return acc;
  }, {});

  // Compute real-time policy violations + per-device compliance in one pass.
  let policyViolationCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  let totalPolicyViolations = 0;
  const atRiskDeviceIds = new Set(); // devices with any open finding (vuln or policy)
  const policyIssues = [];
  const deviceRisk = {}; // device id -> worst open severity and number of findings
  const noteRisk = (id, severity) => {
    const rank = ['low', 'medium', 'high', 'critical'];
    const level = rank.includes(severity) ? severity : 'low';
    const current = deviceRisk[id] || { severity: level, count: 0 };
    deviceRisk[id] = {
      severity: rank.indexOf(level) > rank.indexOf(current.severity) ? level : current.severity,
      count: current.count + 1
    };
  };

  devices.forEach(device => {
    let deviceViolated = false;

    policies.forEach(policy => {
      if (breaksPolicy(device, policy)) {
        totalPolicyViolations++;
        deviceViolated = true;
        const risk = (policy.violation_risk_level || 'High').toLowerCase();
        noteRisk(String(device._id), risk);
        policyIssues.push({
          id: `${device._id}-${policy._id}`,
          deviceId: String(device._id),
          host: device.hostname || device.ip_address,
          severity: RANK[risk] ? risk : 'low',
          title: isBlockingPolicy(policy) ? `Port ${policy.port} is open but policy closes it` : `Port ${policy.port} is closed but policy requires it`,
          policy: true
        });
        if (risk === 'critical') policyViolationCounts.critical++;
        else if (risk === 'high') policyViolationCounts.high++;
        else if (risk === 'medium') policyViolationCounts.medium++;
        else policyViolationCounts.low++;
      }
    });

    if (deviceViolated) atRiskDeviceIds.add(String(device._id));
  });

  // A device is also "at risk" if it carries any open vulnerability.
  openVulns.forEach(v => {
    const id = v.device_id && (v.device_id._id || v.device_id);
    if (id) {
      atRiskDeviceIds.add(String(id));
      noteRisk(String(id), (v.severity_level || 'low').toLowerCase());
    }
  });
  const devicesAtRisk = atRiskDeviceIds.size;

  // One list of everything open, for the ranking, the timeline and the inspector.
  const issues = [
    ...openVulns.map((v) => {
      const severity = (v.severity_level || 'low').toLowerCase();
      return {
        id: v._id,
        deviceId: String((v.device_id && (v.device_id._id || v.device_id)) || ''),
        host: v.device_id?.hostname || v.device_id?.ip_address || 'Unassigned',
        severity: RANK[severity] ? severity : 'low',
        title: v.title || v.cve_id || 'Untitled finding',
        cvss: v.cvss_score,
        date: v.detected_at || v.last_seen
      };
    }),
    ...policyIssues
  ];

  // Combine vulnerabilities and policy violations for final counts
  const severityCounts = {
    critical: (openVulnCounts.critical || 0) + policyViolationCounts.critical,
    high: (openVulnCounts.high || 0) + policyViolationCounts.high,
    medium: (openVulnCounts.medium || 0) + policyViolationCounts.medium,
    low: (openVulnCounts.low || 0) + (openVulnCounts.info || 0) + policyViolationCounts.low
  };

  const hasCritical = severityCounts.critical > 0;
  const hasHigh = severityCounts.high > 0;
  const hasMedium = severityCounts.medium > 0;
  const hasLow = severityCounts.low > 0;

  let calculatedPostureLevel = 'Stable';
  let calculatedRiskScore = 0;

  // Risk score is driven by what's shown on the posture tiles: open findings
  // weighted by severity (critical heaviest → high → medium → low) plus policy
  // violations. Higher score = higher risk.
  if (hasCritical) {
    calculatedPostureLevel = 'Critical';
    // Score range [51, 90]
    calculatedRiskScore = Math.min(90, 51 + severityCounts.critical * 12 + severityCounts.high * 4 + totalPolicyViolations * 2);
  } else if (hasHigh) {
    calculatedPostureLevel = 'Elevated';
    // Score range [21, 50]
    calculatedRiskScore = Math.min(50, 21 + severityCounts.high * 8 + severityCounts.medium * 3 + totalPolicyViolations * 2);
  } else if (hasMedium) {
    calculatedPostureLevel = 'Elevated';
    // Score range [11, 20]
    calculatedRiskScore = Math.min(20, 11 + severityCounts.medium * 4 + severityCounts.low * 1 + totalPolicyViolations * 2);
  } else if (hasLow || totalPolicyViolations > 0) {
    calculatedPostureLevel = 'Stable';
    // Score range [2, 10]
    calculatedRiskScore = Math.min(10, 2 + severityCounts.low * 2 + totalPolicyViolations * 2);
  } else {
    calculatedPostureLevel = 'Stable';
    calculatedRiskScore = 0;
  }

  // Ensure risk score is a clean integer
  calculatedRiskScore = Math.round(calculatedRiskScore);

  const postureLevel = dashboardLoading ? 'Loading' : dashboardError ? 'Unavailable' : calculatedPostureLevel;
  const riskScore = dashboardLoading || dashboardError ? null : calculatedRiskScore;
  const labItems = [
    {
      label: 'DVWA',
      ok: environment?.containers?.find(c => c.key === 'dvwa')?.running,
      detail: environment?.containers?.find(c => c.key === 'dvwa')?.status || 'Checking...'
    },
    {
      label: 'Juice Shop',
      ok: environment?.containers?.find(c => c.key === 'juice-shop')?.running,
      detail: environment?.containers?.find(c => c.key === 'juice-shop')?.status || 'Checking...'
    },
    {
      label: 'ZAP API',
      ok: environment?.zap?.online,
      detail: environment?.zap?.online ? `${environment.zap.host}:${environment.zap.port}` : environment ? 'Offline' : 'Checking...'
    },
    {
      label: 'Scanner tools',
      ok: environment?.tools?.filter(t => ['ffuf', 'nuclei', 'nmap'].includes(t.key)).every(t => t.installed),
      detail: environment ? 'ffuf, nuclei, nmap' : 'Checking...'
    }
  ];

  const handleExportPdf = async () => {
    setIsExporting(true); // shows every topic, so the file holds all of them
    const root = document.documentElement;
    root.style.setProperty('--map-width', `${document.querySelector('.topology')?.clientWidth || 0}px`);
    root.classList.add('exporting');
    await new Promise((resolve) => setTimeout(resolve, 100));
    
    // Find all ignored elements and forcefully hide them via the DOM
    const elementsToHide = document.querySelectorAll('[data-html2canvas-ignore="true"]');
    const originalDisplays = [];
    elementsToHide.forEach(el => {
      originalDisplays.push(el.style.display);
      el.style.display = 'none';
    });

    try {
      const element = document.getElementById('dashboard-content');
      const opt = {
        margin:       0.3,
        filename:     `cyberguard_dashboard_report_${new Date().getTime()}.pdf`,
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true },
        jsPDF:        { unit: 'in', format: 'a3', orientation: 'landscape' },
        pagebreak:    { mode: ['css', 'legacy'], avoid: '#dashboard-content > *' }
      };

      const html2pdf = (await import('html2pdf.js')).default;
      await html2pdf().from(element).set(opt).save();
    } catch (error) {
      console.error("Error generating PDF", error);
    } finally {
      // Revert the elements back to their original display states
      elementsToHide.forEach((el, i) => {
        el.style.display = originalDisplays[i];
      });
      root.classList.remove('exporting');
      setIsExporting(false);
    }
  };

  const noData = dashboardLoading || dashboardError;
  const open = (path, focus) => navigate(path, { state: { from: '/dashboard', fromLabel: 'Overview', ...focus } });
  const subnets = groupBySubnet(devices, deviceRisk);
  const worst = [...devices].sort((a, b) => {
    const [x, y] = [deviceRisk[a._id], deviceRisk[b._id]];
    return (RANK[y?.severity] || 0) - (RANK[x?.severity] || 0) || (y?.count || 0) - (x?.count || 0);
  })[0];
  const selected = devices.find((d) => String(d._id) === selectedId) || worst;
  const fitsMap = subnets.length <= MAX_SUBNETS;
  const activeView = fitsMap ? view || 'map' : 'list';
  const openFinding = (issue) => issue.policy
    ? open('/findings', { focusCategory: 'Policy Violation' })
    : open('/findings', { focusSeverity: issue.severity.charAt(0).toUpperCase() + issue.severity.slice(1) });
  const summary = devices.length === 0
    ? 'No devices discovered yet'
    : devicesAtRisk === 0
      ? `None of your ${devices.length} devices have open findings`
      : `${devicesAtRisk} of ${devices.length} devices have open findings. ${worst.hostname || worst.ip_address} is the worst.`;
  const only = (id) => (topic === id || isExporting ? '' : 'hidden');
  const secondaryButton = 'inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-60';

  return (
    <div id="dashboard-content" className="bg-background-light dark:bg-background-dark min-h-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Network overview</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
            {dashboardLoading ? 'Loading' : dashboardError ? 'Could not reach the API' : `${summary} Updated ${formatLastUpdated(lastUpdated)}.`.replace(/([^.]) Updated/, '$1. Updated')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" data-html2canvas-ignore="true">
          <button type="button" onClick={handleRefreshTelemetry} disabled={isRefreshing || dashboardLoading} aria-label="Refresh" className={secondaryButton}>
            <span className={`material-symbols-outlined text-[18px] ${isRefreshing ? 'animate-spin' : ''}`}>refresh</span>
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button type="button" onClick={handleExportPdf} disabled={isExporting} aria-label="Export PDF" className={secondaryButton}>
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span className="hidden sm:inline">{isExporting ? 'Exporting' : 'Export PDF'}</span>
          </button>
          <button type="button" onClick={() => navigate('/scans')} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90 transition-colors">
            Run scan
          </button>
        </div>
      </div>

      {/* One surface: how bad it is, where it is, and what the picked device looks like. */}
      <section aria-label="Network risk" className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-[260px_minmax(0,1fr)] lg:divide-y-0 xl:grid-cols-[264px_minmax(0,1fr)_280px]">
        <RiskGauge
          score={riskScore}
          level={postureLevel}
          counts={severityCounts}
          violations={totalPolicyViolations}
          atRisk={devicesAtRisk}
          deviceCount={devices.length}
          onSeverity={(focusSeverity) => open('/findings', { focusSeverity })}
          onViolations={() => open('/findings', { focusCategory: 'Policy Violation' })}
          onAtRisk={() => open('/discovery', { focusAtRisk: true })}
        />

        <div className="flex min-w-0 flex-col lg:border-l lg:border-slate-200 lg:dark:border-slate-800">
          <header className="flex flex-wrap items-start justify-between gap-3 px-6 pt-6 pb-4">
            <div>
              <h2 className="text-base font-medium text-slate-900 dark:text-white">Your network</h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{noData ? 'Waiting for device data' : `${devices.filter(isOnline).length} of ${devices.length} devices online, ${subnets.length} ${subnets.length === 1 ? 'subnet' : 'subnets'}`}</p>
            </div>
            {!noData && devices.length > 0 && fitsMap && (
              <div role="group" aria-label="View" className="hidden rounded-lg bg-slate-100 p-1 dark:bg-slate-800 md:flex" data-html2canvas-ignore="true">
                {['map', 'list'].map((item) => (
                  <button key={item} type="button" aria-pressed={activeView === item} onClick={() => setView(item)} className={`h-8 rounded-md px-3 text-xs font-medium capitalize transition-colors ${activeView === item ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}>{item}</button>
                ))}
              </div>
            )}
          </header>
          {dashboardLoading ? (
            <div className="px-6 pb-6"><div className="h-[480px] rounded-lg bg-slate-100 dark:bg-slate-800" /></div>
          ) : dashboardError ? (
            <EmptyState icon="sync_problem" title="Devices could not be loaded" description="Check that the server and MongoDB are running, then try again." actionLabel="Try again" onAction={() => fetchDashboardTelemetry()} />
          ) : devices.length === 0 ? (
            <EmptyState icon="lan" title="No devices yet" description="Run a discovery scan to find what is on your network." actionLabel="Discover devices" onAction={() => navigate('/discovery')} />
          ) : (
            <>
              {activeView === 'map' && (
                <div className="hidden flex-1 flex-col md:flex">
                  <NetworkTopology subnets={subnets} selectedId={selected && String(selected._id)} scanning={hasActiveScans} onSelect={(device) => setSelectedId(String(device._id))} onShowAll={() => setView('list')} />
                  <MapLegend />
                </div>
              )}
              <div className={`flex-1 ${activeView === 'map' ? 'md:hidden' : ''}`}>
                <NetworkMap subnets={subnets} selectedId={selected && String(selected._id)} onSelect={(device) => setSelectedId(String(device._id))} />
              </div>
            </>
          )}
        </div>

        {!noData && selected && (
          <div className="min-w-0 lg:col-span-2 lg:border-t lg:border-slate-200 lg:dark:border-slate-800 xl:col-span-1 xl:border-l xl:border-t-0">
            <DeviceInspector device={selected} issues={issues.filter((issue) => issue.deviceId === String(selected._id))} onOpen={(device) => open(`/discovery/${device._id}`)} onFinding={openFinding} />
          </div>
        )}
      </section>

      <div data-html2canvas-ignore="true">
        <ViewSwitch label="More about your network" value={topic} onChange={setTopic} options={[['fix', 'What to fix'], ['exposure', 'Exposure'], ['scans', 'Scans and tools'], ['devices', 'Devices', noData ? null : devices.length]]} />
      </div>

      <div className={`grid grid-cols-1 gap-6 xl:grid-cols-3 ${only('fix')}`}>
        <FindingsTimeline className="xl:col-span-2" findings={issues} scans={scans} loading={noData} />
        <FixFirst issues={issues} loading={noData} onFinding={openFinding} onAll={() => open('/findings')} />
      </div>

      <div className={`grid grid-cols-1 gap-6 md:grid-cols-2 ${only('exposure')}`}>
        <ExposedServices devices={devices} policies={policies} loading={noData} onScan={() => open('/discovery')} />
        <ComplianceWidget refreshKey={refreshKey} />
      </div>

      <div data-html2canvas-ignore="true" className={only('devices')}><DeviceTable refreshKey={refreshKey} /></div>

      <div className={`grid grid-cols-1 gap-6 lg:grid-cols-2 ${only('scans')}`}>
        <RecentScans scans={scans} loading={noData} onAll={() => open('/scans-history')} onRun={() => navigate('/scans')} />
        <div data-html2canvas-ignore="true" className="grid min-w-0">
        <Panel
          title="Tools and practice labs"
          description={hasActiveScans ? 'Checks are paused while a scan runs' : environment ? `${environment.readiness.ready} of ${environment.readiness.total} checks pass` : 'Checking'}
          bodyClassName="px-6 pb-5"
        >
          {environmentError ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">Tool status could not be loaded. Refresh to try again.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
              {labItems.map((item) => (
                <li key={item.label} className="flex items-start gap-2.5 text-sm">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${!environment ? 'bg-slate-300 dark:bg-slate-600' : item.ok ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                  <span className="min-w-0">
                    <span className="block font-medium text-slate-900 dark:text-white">{item.label}</span>
                    <span className="block truncate text-slate-500 dark:text-slate-400">{environment ? item.detail : 'Not checked yet'}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
