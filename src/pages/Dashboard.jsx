import React, { useState, useEffect } from 'react';
import KPICard from '../components/dashboard/KPICard';
import ActivityChart from '../components/dashboard/ActivityChart';
import ThreatHeatmap from '../components/dashboard/ThreatHeatmap';
import DeviceTable from '../components/dashboard/DeviceTable';
import ComplianceWidget from '../components/dashboard/ComplianceWidget';
import { useScan } from '../context/ScanContext';

const Dashboard = () => {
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
  const { activeScans } = useScan();
  const hasActiveScans = (activeScans || []).length > 0;

  useEffect(() => {
    Promise.all([
      fetch('http://localhost:5000/api/data/devices').then(res => res.json()),
      fetch('http://localhost:5000/api/data/vulnerabilities').then(res => res.json()),
      fetch('http://localhost:5000/api/data/scans').then(res => res.json())
    ]).then(([devices, vulns, scans]) => {
      const onlineDevicesCount = devices.filter(d => d.status && d.status.toLowerCase() === 'online').length;
      
      setStats({
        networkStatus: onlineDevicesCount > 0 ? 'Online' : (devices.length ? 'Offline' : 'Unknown'),
        networkTrend: devices.length > 0 ? `${Math.round((onlineDevicesCount/devices.length)*100)}% Online` : 'N/A',
        activeVulns: vulns.length,
        criticalVulns: vulns.filter(v => (v.severity_level || '').toLowerCase() === 'critical').length,
        recentAlerts: scans.length,
        protectedNodes: devices.length,
        onlineNodes: onlineDevicesCount
      });
    }).catch(console.error);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const fetchEnvironment = async () => {
      try {
        const res = await fetch('http://localhost:5000/api/data/toolchain/status');
        if (!res.ok) throw new Error('Failed to load environment status');
        const payload = await res.json();
        if (!cancelled) setEnvironment(payload);
      } catch (error) {
        if (!cancelled) setEnvironment(null);
      }
    };

    if (!hasActiveScans) fetchEnvironment();
    const interval = setInterval(() => {
      if (!hasActiveScans) fetchEnvironment();
    }, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [hasActiveScans]);

  const kpiData = [
    {
      title: 'Network Status',
      value: stats.networkStatus,
      icon: 'sensors',
      iconColor: stats.networkStatus === 'Online' ? 'text-green-500' : (stats.networkStatus === 'Checking...' ? 'text-slate-500' : 'text-red-500'),
      trend: { value: stats.networkTrend, icon: stats.networkStatus === 'Online' ? 'arrow_upward' : 'remove', color: stats.networkStatus === 'Online' ? 'text-green-600 dark:text-green-400' : 'text-slate-600 dark:text-slate-400' }
    },
    {
      title: 'Active Vulnerabilities',
      value: `${stats.activeVulns} Issues`,
      icon: 'warning',
      iconColor: 'text-amber-500',
      trend: { value: `${stats.criticalVulns} Critical Risks`, icon: 'priority_high', color: 'text-amber-600 dark:text-amber-400' }
    },
    {
      title: 'Security Scans',
      value: `${stats.recentAlerts} Scans`,
      icon: 'policy',
      iconColor: 'text-red-500',
      trend: { value: 'Recorded in system', icon: 'history', color: 'text-red-600 dark:text-red-400' }
    },
    {
      title: 'Protected Nodes',
      value: `${stats.protectedNodes} Units`,
      icon: 'lan',
      iconColor: 'text-primary',
      trend: { value: `${stats.onlineNodes} agents active`, icon: 'check_circle', color: 'text-primary' }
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
        <div className="flex gap-3" data-html2canvas-ignore="true">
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
          <button className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20">
            <span className="material-symbols-outlined text-[20px]">bolt</span>
            Quick Scan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiData.map((kpi, index) => (
          <KPICard key={index} {...kpi} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ComplianceWidget />
        <div className="lg:col-span-2">
          <ActivityChart />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm p-6" data-html2canvas-ignore="true">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">construction</span>
              Lab Environment
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {hasActiveScans ? 'Refresh paused while scans are running.' : 'Live scanner and lab readiness, refreshed every 30 seconds.'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-black uppercase tracking-widest text-slate-400">Readiness</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white">
              {environment ? `${environment.readiness.ready}/${environment.readiness.total}` : '...'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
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
          ].map(item => (
            <div key={item.label} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 flex items-center gap-3">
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
      </div>

      <div className="mt-6">
        <ThreatHeatmap />
      </div>

      <div data-html2canvas-ignore="true">
        <DeviceTable />
      </div>
    </div>
  );
};

export default Dashboard;
