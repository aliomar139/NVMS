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
  const [collections, setCollections] = useState({ devices: [], vulns: [], scans: [] });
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
      const [devices, vulns, scans] = await Promise.all([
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
        })
      ]);
      const onlineDevicesCount = devices.filter(d => d.status && d.status.toLowerCase() === 'online').length;
      setCollections({ devices, vulns, scans });
      setStats({
        networkStatus: onlineDevicesCount > 0 ? 'Online' : (devices.length ? 'Offline' : 'Unknown'),
        networkTrend: devices.length > 0 ? `${Math.round((onlineDevicesCount/devices.length)*100)}% Online` : 'N/A',
        activeVulns: vulns.length,
        criticalVulns: vulns.filter(v => (v.severity_level || '').toLowerCase() === 'critical').length,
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
  const onlineRate = devices.length > 0 ? Math.round((stats.onlineNodes / devices.length) * 100) : 0;
  const offlineNodes = Math.max(0, stats.protectedNodes - stats.onlineNodes);
  const severityCounts = vulns.reduce((acc, vuln) => {
    const severity = (vuln.severity_level || 'low').toLowerCase();
    acc[severity] = (acc[severity] || 0) + 1;
    return acc;
  }, {});
  const highRiskCount = (severityCounts.critical || 0) + (severityCounts.high || 0);
  const calculatedRiskScore = Math.max(0, Math.min(100, 100 - (severityCounts.critical || 0) * 28 - (severityCounts.high || 0) * 12 - offlineNodes * 6));
  const calculatedPostureLevel = (severityCounts.critical || 0) >= 3 || calculatedRiskScore < 55
    ? 'Critical'
    : (severityCounts.critical || 0) > 0 || (severityCounts.high || 0) > 0 || offlineNodes > 0 || calculatedRiskScore < 82
      ? 'Elevated'
      : 'Stable';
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
          path: '/scans-history'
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
      title: 'Network Health',
      value: dashboardLoading ? '--' : stats.networkStatus,
      icon: 'sensors',
      iconColor: stats.networkStatus === 'Online' ? 'text-green-500' : (stats.networkStatus === 'Checking...' ? 'text-slate-500' : 'text-red-500'),
      state: postureLevel,
      progress: onlineRate,
      accent: stats.networkStatus === 'Online' ? 'border-l-emerald-500' : 'border-l-red-500',
      loading: dashboardLoading,
      trend: dashboardLoading
        ? { value: 'Syncing telemetry', icon: 'sync', color: 'text-slate-500 dark:text-slate-400' }
        : { value: stats.networkTrend, icon: stats.networkStatus === 'Online' ? 'arrow_upward' : 'remove', color: stats.networkStatus === 'Online' ? 'text-green-600 dark:text-green-400' : 'text-slate-600 dark:text-slate-400' }
    },
    {
      title: 'Open Risks',
      value: dashboardLoading ? '--' : `${stats.activeVulns} Issues`,
      icon: 'warning',
      iconColor: 'text-amber-500',
      state: dashboardLoading ? 'Loading' : `${highRiskCount} high priority`,
      progress: Math.max(0, 100 - (severityCounts.critical || 0) * 30 - (severityCounts.high || 0) * 12),
      accent: highRiskCount > 0 ? 'border-l-amber-500' : 'border-l-emerald-500',
      loading: dashboardLoading,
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
      progress: scans.length ? Math.min(100, 55 + scans.length * 8) : 15,
      accent: hasActiveScans ? 'border-l-primary' : 'border-l-slate-300',
      loading: dashboardLoading,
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
    <div id="dashboard-content" className="flex flex-col gap-8 p-4 bg-slate-50 dark:bg-slate-900 min-h-screen relative -m-4">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-slate-900 dark:text-white text-3xl font-extrabold leading-tight tracking-tight">
            Network Security Dashboard
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-base">
            Real-time monitoring and active vulnerability oversight for Enterprise-A
          </p>
        </div>
        <div className="flex flex-wrap gap-3" data-html2canvas-ignore="true">
          <button
            type="button"
            onClick={handleRefreshTelemetry}
            disabled={isRefreshing || dashboardLoading}
            title="Refresh telemetry"
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-semibold text-sm transition-colors border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 disabled:cursor-wait"
          >
            <span className={`material-symbols-outlined text-[20px] ${isRefreshing ? 'animate-spin' : ''}`}>
              {isRefreshing ? 'autorenew' : 'refresh'}
            </span>
            Refresh
          </button>
          <button 
            onClick={handleExportPdf}
            disabled={isExporting}
            className={`flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-semibold text-sm transition-colors border border-slate-200 dark:border-slate-700 ${isExporting ? 'opacity-70 cursor-wait' : 'hover:bg-slate-200 dark:hover:bg-slate-700'}`}
          >
            <span className={`material-symbols-outlined text-[20px] ${isExporting ? 'animate-spin' : ''}`}>
              {isExporting ? 'autorenew' : 'download'}
            </span>
            {isExporting ? 'Exporting...' : 'Export PDF'}
          </button>
          <button
            onClick={() => navigate('/scans')}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
          >
            <span className="material-symbols-outlined text-[20px]">bolt</span>
            Quick Scan
          </button>
        </div>
      </div>

      <div className={`${postureConfig.bg} ${postureConfig.border} rounded-lg border shadow-sm overflow-hidden`}>
        <div className={`h-1.5 ${postureConfig.bar}`} />
        <div className="p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className={`material-symbols-outlined ${postureConfig.text} text-[32px] mt-1`}>
              {postureConfig.icon}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Current Posture
                </p>
                <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500">
                  Last updated {formatLastUpdated(lastUpdated)}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-3 mt-1">
                <h2 className={`text-3xl font-black ${postureConfig.text}`}>
                  {postureLevel}
                </h2>
                <span className="text-sm font-bold text-slate-600 dark:text-slate-300">
                  {riskScore === null ? 'Risk score pending' : `Risk score ${riskScore}/100`}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-2xl">
                {postureConfig.message}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 xl:min-w-[520px]">
            {[
              { label: 'Critical', value: dashboardLoading || dashboardError ? '--' : severityCounts.critical || 0, tone: dashboardLoading || dashboardError ? 'text-slate-400' : 'text-red-500' },
              { label: 'High', value: dashboardLoading || dashboardError ? '--' : severityCounts.high || 0, tone: dashboardLoading || dashboardError ? 'text-slate-400' : 'text-orange-500' },
              { label: 'Offline', value: dashboardLoading || dashboardError ? '--' : offlineNodes, tone: dashboardLoading || dashboardError ? 'text-slate-400' : 'text-amber-500' },
              { label: 'Online', value: dashboardLoading || dashboardError ? '--' : `${onlineRate}%`, tone: dashboardLoading || dashboardError ? 'text-slate-400' : 'text-emerald-500' }
            ].map(item => (
              <div key={item.label} className="rounded-lg bg-white/80 dark:bg-slate-900/40 border border-white/70 dark:border-slate-700/70 px-4 py-3">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">{item.label}</p>
                <p className={`text-2xl font-black ${item.tone}`}>{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiData.map((kpi, index) => (
          <KPICard key={index} {...kpi} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Priority Attention</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">The next checks an operator should review</p>
            </div>
            <span className="material-symbols-outlined text-primary">rule_settings</span>
          </div>
          <div className="flex flex-col gap-4">
            {priorityItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => item.path && navigate(item.path)}
                disabled={!item.path}
                className={`group flex items-start gap-3 text-left rounded-lg transition-colors ${item.path ? 'hover:bg-slate-50 dark:hover:bg-slate-800/60 -mx-2 px-2 py-2' : 'cursor-default py-1'}`}
              >
                <span className={`material-symbols-outlined ${item.color} text-[22px] mt-0.5`}>{item.icon}</span>
                <div className="min-w-0">
                  <p className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1">
                    {item.label}
                    {item.path && (
                      <span className="material-symbols-outlined text-[15px] text-slate-300 group-hover:text-primary group-hover:translate-x-0.5 transition-all">
                        arrow_forward
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{item.detail}</p>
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

      <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm p-5" data-html2canvas-ignore="true">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <h2 className="font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">construction</span>
              Lab Readiness
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {hasActiveScans ? 'Refresh paused while scans are running.' : 'Live scanner and lab readiness, refreshed every 30 seconds.'}
            </p>
          </div>
          <div className="flex items-center gap-3 lg:border-l lg:border-slate-200 lg:dark:border-slate-700 lg:pl-5">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-slate-400">Readiness</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {environmentLoading ? '--' : environment ? `${environment.readiness.ready}/${environment.readiness.total}` : '--'}
              </p>
            </div>
          </div>
        </div>

        {environmentLoading ? (
          <div className="mt-5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 p-8 flex items-center justify-center">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-400">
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
            <div key={item.label} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 flex items-center gap-3">
              <span className={`material-symbols-outlined text-[22px] ${item.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                {item.ok ? 'check_circle' : 'error'}
              </span>
              <div className="min-w-0">
                <p className="font-black text-sm text-slate-900 dark:text-slate-100">{item.label}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>

      <div data-html2canvas-ignore="true">
        <DeviceTable refreshKey={refreshKey} />
      </div>
    </div>
  );
};

export default Dashboard;
