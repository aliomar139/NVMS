import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';
import { PageSkeleton } from '../components/ui/Skeleton';

const formatTime = (value) => {
  if (!value) return 'Unknown time';
  const date = new Date(value);
  if (isNaN(date.getTime())) {
    return String(value);
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

const ActivityCenter = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [data, setData] = useState({ scans: [], vulnerabilities: [], devices: [], policies: [] });

  useEffect(() => {
    setLoading(true);
    setError(false);

    Promise.all([
      fetch('http://localhost:5000/api/data/scans').then(res => res.ok ? res.json() : Promise.reject(new Error('Scans failed'))),
      fetch('http://localhost:5000/api/data/vulnerabilities').then(res => res.ok ? res.json() : Promise.reject(new Error('Findings failed'))),
      fetch('http://localhost:5000/api/data/devices').then(res => res.ok ? res.json() : Promise.reject(new Error('Devices failed'))),
      fetch('http://localhost:5000/api/data/policies').then(res => res.ok ? res.json() : Promise.reject(new Error('Policies failed')))
    ]).then(([scans, vulnerabilities, devices, policies]) => {
      setData({ scans, vulnerabilities, devices, policies });
    }).catch(error => {
      console.error(error);
      setError(true);
    }).finally(() => setLoading(false));
  }, []);

  const activityItems = useMemo(() => {
    const scanItems = data.scans.map(scan => ({
      id: `scan-${scan._id}`,
      time: scan.ended_at || scan.started_at || scan.scheduled_at,
      icon: scan.status === 'Running' ? 'radar' : scan.status === 'Failed' ? 'error' : 'task_alt',
      tone: scan.status === 'Failed' ? 'text-red-500 bg-red-50 dark:bg-red-900/20' : scan.status === 'Running' ? 'text-primary bg-primary/10' : 'text-emerald-500 bg-emerald-50 dark:bg-emerald-900/20',
      title: `${scan.scan_type || 'Security scan'} ${scan.status || 'updated'}`,
      detail: `${scan.target || 'No target'} | ${scan.scan_profile || 'Default profile'}`,
      path: '/scans-history'
    }));

    const findingItems = data.vulnerabilities.map(vuln => ({
      id: `vuln-${vuln._id}`,
      time: vuln.last_seen || vuln.detected_at,
      icon: (vuln.severity_level || '').toLowerCase() === 'critical' ? 'priority_high' : 'bug_report',
      tone: (vuln.severity_level || '').toLowerCase() === 'critical' ? 'text-red-500 bg-red-50 dark:bg-red-900/20' : 'text-amber-500 bg-amber-50 dark:bg-amber-900/20',
      title: `${vuln.severity_level || 'Unknown'} finding opened`,
      detail: vuln.title || vuln.cve_id || 'Security finding',
      path: '/findings'
    }));

    const deviceItems = data.devices.map(device => ({
      id: `device-${device._id}`,
      time: device.last_seen || device.created_at,
      icon: 'devices',
      tone: (device.status || '').toLowerCase() === 'online' ? 'text-emerald-500 bg-emerald-50 dark:bg-emerald-900/20' : 'text-slate-500 bg-slate-100 dark:bg-slate-800',
      title: `${device.hostname || device.ip_address || 'Device'} ${device.status || 'seen'}`,
      detail: `${device.ip_address || 'No IP'} | ${device.operating_system || 'Unknown OS'}`,
      path: `/discovery/${device._id}`
    }));

    const policyItems = data.policies.map(policy => ({
      id: `policy-${policy._id}`,
      time: policy.created_at || policy.updatedAt || policy.createdAt || policy.last_modified,
      icon: 'rule',
      tone: 'text-primary bg-primary/10',
      title: `Policy ${policy.policy_id || policy.port || ''} active`,
      detail: `${policy.status || 'Unknown'} | ${policy.protocol || 'tcp'}/${policy.port || 'any'}`,
      path: '/policies'
    }));

    return [...scanItems, ...findingItems, ...deviceItems, ...policyItems]
      .filter(item => item.time)
      .sort((a, b) => {
        const timeA = new Date(a.time).getTime();
        const timeB = new Date(b.time).getTime();
        const isValidA = !isNaN(timeA);
        const isValidB = !isNaN(timeB);
        if (isValidA && isValidB) return timeB - timeA;
        if (!isValidA && !isValidB) return 0;
        return isValidA ? -1 : 1;
      })
      .slice(0, 80);
  }, [data]);

  if (loading) return <PageSkeleton rows={7} />;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-slate-900 dark:text-white text-3xl font-black tracking-tight">Activity Center</h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-2xl">
          A global operational timeline for scans, findings, devices, and policy activity.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: 'Scans', value: data.scans.length, icon: 'radar' },
          { label: 'Findings', value: data.vulnerabilities.length, icon: 'bug_report' },
          { label: 'Devices', value: data.devices.length, icon: 'devices' },
          { label: 'Policies', value: data.policies.length, icon: 'rule' }
        ].map(item => (
          <div key={item.label} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-slate-400">{item.label}</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">{item.value}</p>
            </div>
            <span className="material-symbols-outlined text-primary">{item.icon}</span>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-700 p-5">
          <h2 className="font-black text-slate-900 dark:text-white">Operational Timeline</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Most recent system activity across NVMS.</p>
        </div>

        {error ? (
          <EmptyState
            icon="sync_problem"
            title="Activity unavailable"
            description="One or more activity sources could not be reached."
          />
        ) : activityItems.length === 0 ? (
          <EmptyState
            icon="timeline"
            title="No activity yet"
            description="Run discovery, start a scan, or configure policies to populate this timeline."
            actionLabel="Start Scan"
            onAction={() => navigate('/scans')}
            secondaryLabel="Discover Devices"
            onSecondary={() => navigate('/discovery')}
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activityItems.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.path)}
                className="w-full text-left p-5 flex items-start gap-4 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <span className={`material-symbols-outlined rounded-lg p-2 ${item.tone}`}>{item.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-black text-slate-900 dark:text-white">{item.title}</span>
                  <span className="block text-sm text-slate-500 dark:text-slate-400 truncate mt-1">{item.detail}</span>
                </span>
                <span className="text-xs font-bold text-slate-400 shrink-0">{formatTime(item.time)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ActivityCenter;
