import React, { useCallback, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import KPICard from '../components/dashboard/KPICard';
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
    if (!date) return 'Not synced yet';
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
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
  let compliantDevices = 0;
  let nonCompliantDevices = 0;
  const atRiskDeviceIds = new Set(); // devices with any open finding (vuln or policy)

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
        if (risk === 'critical') policyViolationCounts.critical++;
        else if (risk === 'high') policyViolationCounts.high++;
        else if (risk === 'medium') policyViolationCounts.medium++;
        else policyViolationCounts.low++;
      }
    });

    if (policies.length > 0) {
      if (deviceViolated) nonCompliantDevices++;
      else compliantDevices++;
    }
    if (deviceViolated) atRiskDeviceIds.add(String(device._id));
  });

  // A device is also "at risk" if it carries any open vulnerability.
  openVulns.forEach(v => {
    const id = v.device_id && (v.device_id._id || v.device_id);
    if (id) atRiskDeviceIds.add(String(id));
  });
  const devicesAtRisk = atRiskDeviceIds.size;

  // Policy compliance across the fleet (null when there are no policies to check).
  const complianceScore = (policies.length > 0 && devices.length > 0)
    ? Math.round((compliantDevices / devices.length) * 100)
    : null;

  // Combine vulnerabilities and policy violations for final counts
  const severityCounts = {
    critical: (openVulnCounts.critical || 0) + policyViolationCounts.critical,
    high: (openVulnCounts.high || 0) + policyViolationCounts.high,
    medium: (openVulnCounts.medium || 0) + policyViolationCounts.medium,
    low: (openVulnCounts.low || 0) + policyViolationCounts.low
  };

  const highRiskCount = (severityCounts.critical || 0) + (severityCounts.high || 0);

  // Real derived gauges (no arbitrary constants):
  //  - scanCompletionRate: share of recorded scans that finished successfully.
  //  - riskPosture: share of open findings that are NOT high/critical (100 = all clear).
  const scanCompletionRate = scans.length
    ? Math.round((scans.filter(s => s.status === 'Completed').length / scans.length) * 100)
    : 0;
  const riskPosture = (stats.activeVulns || 0) === 0
    ? 100
    : Math.round(((stats.activeVulns - highRiskCount) / stats.activeVulns) * 100);

  const hasCritical = severityCounts.critical > 0;
  const hasHigh = severityCounts.high > 0;
  const hasMedium = severityCounts.medium > 0;
  const hasLow = severityCounts.low > 0;

  let calculatedPostureLevel = 'Stable';
  let calculatedRiskScore = 100;

  // Risk score is driven by what's shown on the posture tiles: open findings
  // weighted by severity (critical heaviest → high → medium → low) plus policy
  // violations. Higher score = safer.
  if (hasCritical) {
    calculatedPostureLevel = 'Critical';
    // Score range [0, 49]
    calculatedRiskScore = Math.max(10, 50 - severityCounts.critical * 12 - severityCounts.high * 4 - totalPolicyViolations * 2);
  } else if (hasHigh) {
    calculatedPostureLevel = 'Elevated';
    // Score range [50, 79]
    calculatedRiskScore = Math.max(50, 80 - severityCounts.high * 8 - severityCounts.medium * 3 - totalPolicyViolations * 2);
  } else if (hasMedium) {
    calculatedPostureLevel = 'Elevated';
    // Score range [80, 89]
    calculatedRiskScore = Math.max(80, 90 - severityCounts.medium * 4 - severityCounts.low * 1 - totalPolicyViolations * 2);
  } else if (hasLow || totalPolicyViolations > 0) {
    calculatedPostureLevel = 'Stable';
    // Score range [90, 98]
    calculatedRiskScore = Math.max(90, 98 - severityCounts.low * 2 - totalPolicyViolations * 2);
  } else {
    calculatedPostureLevel = 'Stable';
    calculatedRiskScore = 100;
  }

  // Ensure risk score is a clean integer
  calculatedRiskScore = Math.round(calculatedRiskScore);

  const postureLevel = dashboardLoading ? 'Loading' : dashboardError ? 'Unavailable' : calculatedPostureLevel;
  const riskScore = dashboardLoading || dashboardError ? null : calculatedRiskScore;
  const postureConfig = {
    Loading: {
      icon: 'pending',
      bar: 'bg-slate-300 dark:bg-slate-600',
      text: 'text-slate-500 dark:text-slate-400',
      bg: 'bg-slate-50 dark:bg-slate-800/40',
      border: 'border-slate-200 dark:border-slate-700',
      message: 'Collecting live telemetry before calculating network posture.'
    },
    Unavailable: {
      icon: 'sync_problem',
      bar: 'bg-slate-400 dark:bg-slate-600',
      text: 'text-slate-500 dark:text-slate-400',
      bg: 'bg-slate-50 dark:bg-slate-800/40',
      border: 'border-slate-200 dark:border-slate-700',
      message: 'Dashboard telemetry is unavailable. Refresh or check the API connection.'
    },
    Stable: {
      icon: 'verified_user',
      bar: 'bg-emerald-500',
      text: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-900/10',
      border: 'border-emerald-200 dark:border-emerald-800/60',
      message: 'Core services are reachable and current risk is within target range.'
    },
    Elevated: {
      icon: 'shield_lock',
      bar: 'bg-amber-500',
      text: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-900/10',
      border: 'border-amber-200 dark:border-amber-800/60',
      message: 'Open findings or offline nodes need review before posture returns to target.'
    },
    Critical: {
      icon: 'emergency_home',
      bar: 'bg-red-500',
      text: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-50 dark:bg-red-900/10',
      border: 'border-red-200 dark:border-red-800/60',
      message: 'Critical exposure is active. Prioritize remediation and verification scans.'
    }
  }[postureLevel];
  const latestScan = [...scans]
    .filter(scan => scan.started_at || scan.ended_at || scan.scheduled_at)
    .sort((a, b) => new Date(b.started_at || b.ended_at || b.scheduled_at) - new Date(a.started_at || a.ended_at || a.scheduled_at))[0];
  const priorityItems = dashboardLoading || dashboardError
    ? [
        {
          icon: dashboardError ? 'sync_problem' : 'pending',
          label: dashboardError ? 'Priority data unavailable' : 'Loading priority signals',
          detail: dashboardError ? 'Unable to reach dashboard telemetry.' : 'Waiting for findings, scans, and asset status.',
          color: 'text-slate-400 dark:text-slate-500'
        }
      ]
    : [
        {
          icon: 'priority_high',
          label: `${severityCounts.critical || 0} critical risks open`,
          detail: highRiskCount ? `${highRiskCount} high-priority findings need triage` : 'No high-priority findings detected',
          color: (severityCounts.critical || 0) > 0 ? 'text-red-500' : 'text-emerald-500',
          path: '/findings'
        },
        {
          icon: 'lan',
          label: `${offlineNodes} protected nodes offline`,
          detail: devices.length ? `${onlineRate}% of known assets are currently online` : 'No assets registered yet',
          color: offlineNodes > 0 ? 'text-amber-500' : 'text-emerald-500',
          path: '/discovery'
        },
        {
          icon: hasActiveScans ? 'radar' : 'history',
          label: hasActiveScans ? `${activeScans.length} scan in progress` : `${scans.length} scans recorded`,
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
      detail: environment?.zap?.online ? `${environment.zap.host}:${environment.zap.port}` : 'Checking...'
    },
    {
      label: 'Scanner Tools',
      ok: environment?.tools?.filter(t => ['ffuf', 'nuclei', 'nmap'].includes(t.key)).every(t => t.installed),
      detail: environment ? 'ffuf, nuclei, nmap' : 'Checking...'
    }
  ];

  const kpiData = [
    {
      title: 'Policy Compliance',
      value: dashboardLoading ? '--' : (complianceScore === null ? 'N/A' : `${complianceScore}%`),
      icon: 'verified_user',
      iconColor: complianceScore === null ? 'text-slate-500' : complianceScore >= 90 ? 'text-emerald-500' : complianceScore >= 70 ? 'text-amber-500' : 'text-red-500',
      state: dashboardLoading ? 'Loading' : (policies.length ? `${nonCompliantDevices} non-compliant` : 'No policies'),
      progress: complianceScore === null ? 0 : complianceScore,
      accent: 'border-l-emerald-500',
      loading: dashboardLoading,
      link: '/policies',
      linkLabel: 'View policies',
      trend: dashboardLoading
        ? { value: 'Syncing telemetry', icon: 'sync', color: 'text-slate-500 dark:text-slate-400' }
        : policies.length
          ? { value: `${compliantDevices}/${devices.length} devices comply`, icon: 'policy', color: 'text-primary' }
          : { value: 'Define policies to measure', icon: 'add_circle', color: 'text-slate-600 dark:text-slate-400' }
    },
    {
      title: 'Open Risks',
      value: dashboardLoading ? '--' : `${stats.activeVulns} Issues`,
      icon: 'warning',
      iconColor: 'text-amber-500',
      state: dashboardLoading ? 'Loading' : `${highRiskCount} high priority`,
      progress: riskPosture,
      accent: highRiskCount > 0 ? 'border-l-amber-500' : 'border-l-emerald-500',
      loading: dashboardLoading,
      link: '/findings',
      linkLabel: 'View all findings',
      trend: dashboardLoading
        ? { value: 'Waiting for findings', icon: 'pending', color: 'text-slate-500 dark:text-slate-400' }
        : { value: `${stats.criticalVulns} Critical Risks`, icon: 'priority_high', color: 'text-amber-600 dark:text-amber-400' }
    },
    {
      title: 'Scan Coverage',
      value: dashboardLoading ? '--' : `${stats.recentAlerts} Scans`,
      icon: 'policy',
      iconColor: 'text-primary',
      state: dashboardLoading ? 'Loading' : hasActiveScans ? 'Running now' : 'Recorded',
      progress: scanCompletionRate,
      accent: hasActiveScans ? 'border-l-primary' : 'border-l-slate-300',
      loading: dashboardLoading,
      link: '/scans-history',
      linkLabel: 'View scan history',
      trend: dashboardLoading
        ? { value: 'Loading scan history', icon: 'pending', color: 'text-slate-500 dark:text-slate-400' }
        : { value: hasActiveScans ? `${activeScans.length} active scan` : 'Recorded in system', icon: hasActiveScans ? 'radar' : 'history', color: hasActiveScans ? 'text-primary' : 'text-slate-600 dark:text-slate-400' }
    },
    {
      title: 'Protected Assets',
      value: dashboardLoading ? '--' : `${stats.protectedNodes} Units`,
      icon: 'lan',
      iconColor: 'text-primary',
      state: dashboardLoading ? 'Loading' : `${stats.onlineNodes} reachable`,
      progress: onlineRate,
      accent: offlineNodes > 0 ? 'border-l-amber-500' : 'border-l-primary',
      loading: dashboardLoading,
      link: '/discovery',
      linkLabel: 'View protected assets',
      trend: dashboardLoading
        ? { value: 'Discovering assets', icon: 'pending', color: 'text-slate-500 dark:text-slate-400' }
        : { value: `${stats.onlineNodes} agents active`, icon: 'check_circle', color: 'text-primary' }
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

  return (
    <div id="dashboard-content" className="-mx-8 -my-6 px-8 py-8 bg-background-light dark:bg-background-dark min-h-full space-y-10">
      {/* ── page header ── */}
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-slate-900 dark:text-white text-2xl sm:text-[28px] font-bold leading-tight tracking-tight">
              Security Dashboard
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
              </span>
              Live
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Real-time monitoring and vulnerability oversight for Enterprise-A
            <span className="text-slate-400 dark:text-slate-500"> · Synced {formatLastUpdated(lastUpdated)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5" data-html2canvas-ignore="true">
          <button
            type="button"
            onClick={handleRefreshTelemetry}
            disabled={isRefreshing || dashboardLoading}
            title="Refresh telemetry"
            className="flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-semibold text-sm transition-colors border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 disabled:cursor-wait"
          >
            <span className={`material-symbols-outlined text-[20px] ${isRefreshing ? 'animate-spin' : ''}`}>
              {isRefreshing ? 'autorenew' : 'refresh'}
            </span>
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            onClick={handleExportPdf}
            disabled={isExporting}
            className={`flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-semibold text-sm transition-colors border border-slate-200 dark:border-slate-700 ${isExporting ? 'opacity-70 cursor-wait' : 'hover:bg-slate-100 dark:hover:bg-slate-700'}`}
          >
            <span className={`material-symbols-outlined text-[20px] ${isExporting ? 'animate-spin' : ''}`}>
              {isExporting ? 'autorenew' : 'download'}
            </span>
            <span className="hidden sm:inline">{isExporting ? 'Exporting…' : 'Export PDF'}</span>
          </button>
          <button
            onClick={() => navigate('/scans')}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25"
          >
            <span className="material-symbols-outlined text-[20px]">bolt</span>
            Quick Scan
          </button>
        </div>
      </div>

      {/* ── posture hero ── */}
      <section className={`${postureConfig.bg} ${postureConfig.border} rounded-2xl border shadow-sm overflow-hidden`}>
        <div className={`h-1 ${postureConfig.bar}`} />
        <div className="p-6 lg:p-7 grid grid-cols-1 xl:grid-cols-[1fr_auto] gap-6 xl:gap-10 xl:items-center">
          <div className="flex items-start gap-4">
            <span className={`shrink-0 w-12 h-12 rounded-xl flex items-center justify-center bg-white/70 dark:bg-slate-900/40 ${postureConfig.text}`}>
              <span className="material-symbols-outlined text-[26px]">{postureConfig.icon}</span>
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                Current Posture
                <span
                  className="material-symbols-outlined text-[15px] text-slate-400 cursor-help"
                  title={'Risk score (0–100, higher is safer) is driven by the figures on the right:\n• Open findings — critical count most, then high, then medium/low\n• Policy violations — each open breach lowers the score\nPosture level: Critical if any critical finding · Elevated if high/medium findings · Stable otherwise.'}
                >
                  info
                </span>
              </p>
              <div className="flex flex-wrap items-baseline gap-3 mt-1.5">
                <h2 className={`text-3xl font-bold ${postureConfig.text}`}>
                  {postureLevel}
                </h2>
                <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  {riskScore === null ? 'Risk score pending' : `Risk score ${riskScore}/100 · higher is safer`}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-2xl leading-relaxed">
                {postureConfig.message}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                What moves the score: open findings (critical &amp; high weigh most) and policy violations. Tap any figure to jump to the reported items.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 xl:min-w-[440px]">
            {[
              { label: 'Critical', value: dashboardLoading || dashboardError ? '--' : severityCounts.critical || 0, tone: dashboardLoading || dashboardError ? 'text-slate-400' : 'text-red-500', hint: 'Open critical findings', link: '/findings', focus: { focusSeverity: 'Critical' } },
              { label: 'High', value: dashboardLoading || dashboardError ? '--' : severityCounts.high || 0, tone: dashboardLoading || dashboardError ? 'text-slate-400' : 'text-orange-500', hint: 'Open high findings', link: '/findings', focus: { focusSeverity: 'High' } },
              { label: 'Policy Violations', value: dashboardLoading || dashboardError ? '--' : totalPolicyViolations, tone: dashboardLoading || dashboardError ? 'text-slate-400' : (totalPolicyViolations > 0 ? 'text-amber-500' : 'text-emerald-500'), hint: 'Ports breaching policy', link: '/findings', focus: { focusCategory: 'Policy Violation' } },
              { label: 'Devices at Risk', value: dashboardLoading || dashboardError ? '--' : devicesAtRisk, tone: dashboardLoading || dashboardError ? 'text-slate-400' : (devicesAtRisk > 0 ? 'text-rose-500' : 'text-emerald-500'), hint: 'Assets with open issues', link: '/discovery', focus: { focusAtRisk: true } }
            ].map(item => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(item.link, { state: { from: '/dashboard', fromLabel: 'Dashboard', ...item.focus } })}
                title={`${item.hint} — click to view`}
                className="group text-left rounded-xl bg-white/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-700/50 px-4 py-3.5 hover:border-primary/50 hover:bg-white dark:hover:bg-slate-900/70 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">{item.label}</p>
                  <span className="material-symbols-outlined text-[15px] text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 group-hover:text-primary transition-opacity">arrow_forward</span>
                </div>
                <p className={`text-2xl font-bold mt-0.5 ${item.tone}`}>{item.value}</p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 leading-tight">{item.hint}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── overview KPIs ── */}
      <section className="space-y-4">
        <SectionLabel>Overview</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {kpiData.map((kpi, index) => (
            <KPICard key={index} {...kpi} linkState={{ from: '/dashboard', fromLabel: 'Dashboard' }} />
          ))}
        </div>
      </section>

      {/* ── analytics ── */}
      <section className="space-y-4">
        <SectionLabel>Analytics &amp; Insights</SectionLabel>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Priority Attention</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Next checks to review</p>
              </div>
              <span className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                <span className="material-symbols-outlined text-primary text-[20px]">rule_settings</span>
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {priorityItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => item.path && navigate(item.path)}
                  disabled={!item.path}
                  className={`group flex items-start gap-3 text-left rounded-lg transition-colors ${item.path ? 'hover:bg-slate-50 dark:hover:bg-slate-800/60 -mx-2 px-2 py-2.5 cursor-pointer' : 'cursor-default py-2'}`}
                >
                  <span className={`material-symbols-outlined ${item.color} text-[22px] mt-0.5`}>{item.icon}</span>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1">
                      {item.label}
                      {item.path && (
                        <span className="material-symbols-outlined text-[15px] text-slate-300 dark:text-slate-600 group-hover:text-primary group-hover:translate-x-0.5 transition-all">
                          arrow_forward
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{item.detail}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="lg:col-span-2">
            <ActivityChart refreshKey={refreshKey} />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ComplianceWidget refreshKey={refreshKey} />
          <div className="lg:col-span-2">
            <ThreatHeatmap refreshKey={refreshKey} />
          </div>
        </div>
      </section>

      {/* ── environment ── */}
      <section className="space-y-4" data-html2canvas-ignore="true">
        <SectionLabel>Environment</SectionLabel>
        <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 rounded-xl shadow-sm p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-primary text-[22px]">construction</span>
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Lab Readiness</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  {hasActiveScans ? 'Refresh paused while scans are running.' : 'Live scanner and lab readiness, refreshed every 30 seconds.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 lg:border-l lg:border-slate-200 lg:dark:border-slate-700 lg:pl-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Readiness</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {environmentLoading ? '--' : environment ? `${environment.readiness.ready}/${environment.readiness.total}` : '--'}
                </p>
              </div>
            </div>
          </div>

          {environmentLoading ? (
            <div className="mt-5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 p-8 flex items-center justify-center">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-400">
                <span className="material-symbols-outlined animate-spin text-[20px]">autorenew</span>
                Checking lab readiness
              </div>
            </div>
          ) : environmentError ? (
            <EmptyState
              icon="construction"
              title="Lab readiness unavailable"
              description="Scanner and lab tool status could not be reached. Check the toolchain service or refresh telemetry."
              actionLabel="Open Toolchain"
              onAction={() => navigate('/toolchain')}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-5">
              {labItems.map(item => (
                <div key={item.label} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 flex items-center gap-3">
                  <span className={`material-symbols-outlined text-[22px] ${item.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {item.ok ? 'check_circle' : 'error'}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">{item.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── assets ── */}
      <section className="space-y-4" data-html2canvas-ignore="true">
        <SectionLabel>Assets</SectionLabel>
        <DeviceTable refreshKey={refreshKey} />
      </section>
    </div>
  );
};

// Lightweight section divider used to segment the dashboard into scannable zones.
const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

export default Dashboard;
