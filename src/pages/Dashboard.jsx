import React, { useCallback, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import NetworkMap from '../components/dashboard/NetworkMap';
import Panel from '../components/ui/Panel';
import SeverityMark from '../components/ui/SeverityMark';
import ActivityChart from '../components/dashboard/ActivityChart';
import ThreatHeatmap from '../components/dashboard/ThreatHeatmap';
import DeviceTable from '../components/dashboard/DeviceTable';
import ComplianceWidget from '../components/dashboard/ComplianceWidget';
import EmptyState from '../components/ui/EmptyState';
import { useScan } from '../context/ScanContext';

const Dashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    networkStatus: 'Checking...',
    networkTrend: 'Loading...',
    activeVulns: 0,
    criticalVulns: 0,
    recentAlerts: 0,
    protectedNodes: 0,
    onlineNodes: 0
  });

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
      const onlineDevicesCount = devices.filter(d => d.status && d.status.toLowerCase() === 'online').length;
      
      // Calculate real-time policy violations for stats
      let totalPolicyViolations = 0;
      let criticalPolicyViolations = 0;
      devices.forEach(device => {
        (policies || []).forEach(policy => {
          let isViolated = false;
          if (policy.status === 'Closed') {
            const hasOpenPort = device.open_ports.some(p => 
              parseInt(p.port) === parseInt(policy.port) && 
              (p.protocol || '').toLowerCase() === (policy.protocol || '').toLowerCase()
            );
            if (hasOpenPort) {
              isViolated = true;
            }
          } else if (policy.status === 'Open') {
            const hasOpenPort = device.open_ports.some(p => 
              parseInt(p.port) === parseInt(policy.port) && 
              (p.protocol || '').toLowerCase() === (policy.protocol || '').toLowerCase()
            );
            if (!hasOpenPort && device.open_ports.length > 0) {
              isViolated = true;
            }
          }

          if (isViolated) {
            totalPolicyViolations++;
            if ((policy.violation_risk_level || 'High').toLowerCase() === 'critical') {
              criticalPolicyViolations++;
            }
          }
        });
      });

      const openVulns = vulns.filter(v => 
        (v.status || 'Open').toLowerCase() === 'open' && 
        !v.policy_id && 
        !(v.cve_id && v.cve_id.startsWith('POLICY-'))
      );

      const activeIssuesCount = openVulns.length + totalPolicyViolations;
      const criticalIssuesCount = openVulns.filter(v => (v.severity_level || '').toLowerCase() === 'critical').length + criticalPolicyViolations;

      setCollections({ devices, vulns, scans, policies });
      setStats({
        networkStatus: onlineDevicesCount > 0 ? 'Online' : (devices.length ? 'Offline' : 'Unknown'),
        networkTrend: devices.length > 0 ? `${Math.round((onlineDevicesCount/devices.length)*100)}% Online` : 'N/A',
        activeVulns: activeIssuesCount,
        criticalVulns: criticalIssuesCount,
        recentAlerts: scans.length,
        protectedNodes: devices.length,
        onlineNodes: onlineDevicesCount
      });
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
  
  const onlineRate = devices.length > 0 ? Math.round((stats.onlineNodes / devices.length) * 100) : 0;
  const offlineNodes = Math.max(0, stats.protectedNodes - stats.onlineNodes);
  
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
    const openPorts = device.open_ports || [];
    let deviceViolated = false;

    policies.forEach(policy => {
      let isViolated = false;
      if (policy.status === 'Closed') {
        const hasOpenPort = openPorts.some(p =>
          parseInt(p.port) === parseInt(policy.port) &&
          (p.protocol || '').toLowerCase() === (policy.protocol || '').toLowerCase()
        );
        if (hasOpenPort) isViolated = true;
      } else if (policy.status === 'Open') {
        const hasOpenPort = openPorts.some(p =>
          parseInt(p.port) === parseInt(policy.port) &&
          (p.protocol || '').toLowerCase() === (policy.protocol || '').toLowerCase()
        );
        if (!hasOpenPort && openPorts.length > 0) isViolated = true;
      }

      if (isViolated) {
        totalPolicyViolations++;
        deviceViolated = true;
        const risk = (policy.violation_risk_level || 'High').toLowerCase();
        noteRisk(String(device._id), risk);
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

  // Combine vulnerabilities and policy violations for final counts
  const severityCounts = {
    critical: (openVulnCounts.critical || 0) + policyViolationCounts.critical,
    high: (openVulnCounts.high || 0) + policyViolationCounts.high,
    medium: (openVulnCounts.medium || 0) + policyViolationCounts.medium,
    low: (openVulnCounts.low || 0) + policyViolationCounts.low
  };

  const highRiskCount = (severityCounts.critical || 0) + (severityCounts.high || 0);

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
  const latestScan = [...scans]
    .filter(scan => scan.started_at || scan.ended_at || scan.scheduled_at)
    .sort((a, b) => new Date(b.started_at || b.ended_at || b.scheduled_at) - new Date(a.started_at || a.ended_at || a.scheduled_at))[0];
  const priorityItems = dashboardLoading || dashboardError
    ? [
        {
          icon: dashboardError ? 'sync_problem' : 'pending',
          label: dashboardError ? 'Data unavailable' : 'Loading',
          detail: dashboardError ? 'Unable to reach the API. Check that the server is running.' : 'Waiting for findings, scans, and asset status.',
          color: 'text-slate-400 dark:text-slate-500'
        }
      ]
    : [
        {
          icon: 'priority_high',
          label: `${severityCounts.critical || 0} critical ${severityCounts.critical === 1 ? 'finding' : 'findings'} open`,
          detail: highRiskCount ? `${highRiskCount} critical or high ${highRiskCount === 1 ? 'finding needs' : 'findings need'} triage` : 'No high-priority findings detected',
          color: (severityCounts.critical || 0) > 0 ? 'text-red-500' : 'text-emerald-500',
          path: '/findings'
        },
        {
          icon: 'lan',
          label: `${offlineNodes} ${offlineNodes === 1 ? 'device' : 'devices'} offline`,
          detail: devices.length ? `${onlineRate}% of known devices are online` : 'No devices discovered yet',
          color: offlineNodes > 0 ? 'text-amber-500' : 'text-emerald-500',
          path: '/discovery'
        },
        {
          icon: hasActiveScans ? 'radar' : 'history',
          label: hasActiveScans ? `${activeScans.length} ${activeScans.length === 1 ? 'scan' : 'scans'} in progress` : `${scans.length} ${scans.length === 1 ? 'scan' : 'scans'} recorded`,
          detail: latestScan ? `Latest ${latestScan.scan_type || 'scan'}: ${latestScan.status}` : 'Run a scan to establish coverage',
          color: hasActiveScans ? 'text-primary' : 'text-slate-500 dark:text-slate-400',
          path: scans.length || hasActiveScans ? '/scans-history' : '/scans'
        }
      ];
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
    setIsExporting(true);
    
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
        jsPDF:        { unit: 'in', format: 'a3', orientation: 'landscape' }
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
      setIsExporting(false);
    }
  };

  const noData = dashboardLoading || dashboardError;
  const open = (path, focus) => navigate(path, { state: { from: '/dashboard', fromLabel: 'Overview', ...focus } });
  const postureTone = {
    Critical: 'text-red-600 dark:text-red-400',
    Elevated: 'text-amber-700 dark:text-amber-400',
    Stable: 'text-emerald-700 dark:text-emerald-400'
  }[postureLevel] || 'text-slate-500 dark:text-slate-400';
  const postureRows = [
    { label: 'Critical findings', severity: 'critical', value: severityCounts.critical, go: () => open('/findings', { focusSeverity: 'Critical' }) },
    { label: 'High findings', severity: 'high', value: severityCounts.high, go: () => open('/findings', { focusSeverity: 'High' }) },
    { label: 'Medium findings', severity: 'medium', value: severityCounts.medium, go: () => open('/findings', { focusSeverity: 'Medium' }) },
    { label: 'Policy violations', value: totalPolicyViolations, go: () => open('/findings', { focusCategory: 'Policy Violation' }) },
    { label: 'Devices at risk', value: devicesAtRisk, go: () => open('/discovery', { focusAtRisk: true }) }
  ];
  const secondaryButton = 'inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-60';

  return (
    <div id="dashboard-content" className="bg-background-light dark:bg-background-dark min-h-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Network overview</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
            {dashboardLoading ? 'Loading' : dashboardError ? 'Could not reach the API' : `Updated ${formatLastUpdated(lastUpdated)}`}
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

      {/* The map leads: every device, coloured by its worst open finding. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          bodyClassName=""
          title="Devices by subnet"
          description={noData ? 'Waiting for device data' : `${stats.onlineNodes} of ${devices.length} online`}
          action={<button type="button" onClick={() => open('/discovery')} className="text-sm font-medium text-primary hover:underline underline-offset-4" data-html2canvas-ignore="true">All devices</button>}
        >
          {dashboardLoading ? (
            <div className="px-6 pb-6"><div className="h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" /></div>
          ) : dashboardError ? (
            <EmptyState icon="sync_problem" title="Devices could not be loaded" description="Check that the server and MongoDB are running, then try again." actionLabel="Try again" onAction={() => fetchDashboardTelemetry()} />
          ) : devices.length === 0 ? (
            <EmptyState icon="lan" title="No devices yet" description="Run a discovery scan to find what is on your network." actionLabel="Discover devices" onAction={() => navigate('/discovery')} />
          ) : (
            <NetworkMap devices={devices} risk={deviceRisk} onSelect={(device) => open(`/discovery/${device._id}`)} />
          )}
        </Panel>

        <Panel
          title="Current risk"
          bodyClassName="px-3 pb-3"
          action={riskScore !== null && (
            <span
              className="cursor-help text-sm text-slate-500 dark:text-slate-400"
              title={'Score from 0 to 100, higher is riskier. Critical findings count most, then high, medium and low. Each policy violation adds to it.'}
            >
              Score <span className="font-mono text-slate-900 dark:text-white">{riskScore}</span> of 100
            </span>
          )}
        >
          <p className={`px-3 pb-4 text-3xl font-semibold ${postureTone}`}>{postureLevel}</p>
          <ul>
            {postureRows.map((row) => (
              <li key={row.label}>
                <button type="button" onClick={row.go} className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                  <span className="flex w-2.5 shrink-0">{row.severity && <SeverityMark severity={row.severity} />}</span>
                  {row.label}
                  <span className={`ml-auto font-mono text-base ${!noData && row.value > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                    {noData ? '–' : row.value}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2"><ThreatHeatmap refreshKey={refreshKey} /></div>
        <Panel title="Needs attention" bodyClassName="px-3 pb-3">
          <ul>
            {priorityItems.map((item) => (
              <li key={item.label}>
                <button
                  type="button"
                  onClick={() => item.path && navigate(item.path)}
                  disabled={!item.path}
                  className="flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left enabled:hover:bg-slate-100 dark:enabled:hover:bg-slate-800 transition-colors"
                >
                  <span className="material-symbols-outlined mt-px text-[18px] text-slate-500 dark:text-slate-400">{item.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-900 dark:text-white">{item.label}</span>
                    <span className="mt-0.5 block text-sm text-slate-500 dark:text-slate-400">{item.detail}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <ComplianceWidget refreshKey={refreshKey} />
        <div className="min-w-0 xl:col-span-2"><ActivityChart refreshKey={refreshKey} /></div>
      </div>

      <div data-html2canvas-ignore="true"><DeviceTable refreshKey={refreshKey} /></div>

      <div data-html2canvas-ignore="true">
        <Panel
          title="Tools and practice labs"
          description={hasActiveScans ? 'Checks are paused while a scan runs' : environment ? `${environment.readiness.ready} of ${environment.readiness.total} checks pass` : 'Checking'}
          bodyClassName="px-6 pb-5"
        >
          {environmentError ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">Tool status could not be loaded. Refresh to try again.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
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
  );
};

export default Dashboard;
