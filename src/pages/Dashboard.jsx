import React from 'react';
import KPICard from '../components/dashboard/KPICard';
import ActivityChart from '../components/dashboard/ActivityChart';
import ThreatHeatmap from '../components/dashboard/ThreatHeatmap';
import DeviceTable from '../components/dashboard/DeviceTable';

const Dashboard = () => {
  const kpiData = [
    {
      title: 'Network Status',
      value: 'Online',
      icon: 'sensors',
      iconColor: 'text-green-500',
      trend: { value: 'Uptime: 99.98%', icon: 'arrow_upward', color: 'text-green-600 dark:text-green-400' }
    },
    {
      title: 'Active Vulnerabilities',
      value: '14 Issues',
      icon: 'warning',
      iconColor: 'text-amber-500',
      trend: { value: '3 Critical Risks', icon: 'priority_high', color: 'text-amber-600 dark:text-amber-400' }
    },
    {
      title: 'Recent Alerts',
      value: '8 Threats',
      icon: 'emergency_home',
      iconColor: 'text-red-500',
      trend: { value: '+12% vs last week', icon: 'trending_up', color: 'text-red-600 dark:text-red-400' }
    },
    {
      title: 'Protected Nodes',
      value: '1,248 Units',
      icon: 'lan',
      iconColor: 'text-primary',
      trend: { value: 'All agents active', icon: 'check_circle', color: 'text-primary' }
    }
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-slate-900 dark:text-white text-3xl font-extrabold leading-tight tracking-tight">
            Network Security Dashboard
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-base">
            Real-time monitoring and active vulnerability oversight for Enterprise-A
          </p>
        </div>
        <div className="flex gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-semibold text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700">
            <span className="material-symbols-outlined text-[20px]">download</span>
            Export PDF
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ActivityChart />
        <ThreatHeatmap />
      </div>

      <DeviceTable />
    </div>
  );
};

export default Dashboard;
