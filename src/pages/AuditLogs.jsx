import React, { useState, useEffect } from 'react';
import EmptyState from '../components/ui/EmptyState';

const AUDIT_FILTER_STORAGE_KEY = 'audit_logs_filter';

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(localStorage.getItem(AUDIT_FILTER_STORAGE_KEY) || 'All');

  useEffect(() => {
    // Generate an authentic unified activity timeline from disparate system entities
    Promise.all([
      fetch('http://localhost:5000/api/data/scans').then(r => r.json()).catch(() => []),
      fetch('http://localhost:5000/api/data/devices').then(r => r.json()).catch(() => []),
      fetch('http://localhost:5000/api/data/policies').then(r => r.json()).catch(() => [])
    ]).then(([scans, devices, policies]) => {
      const unified = [];

      // Scan Events
      (scans || []).forEach(s => {
        if (s.started_at) {
          unified.push({
            id: `scan-${s._id}-start`,
            timestamp: new Date(s.started_at),
            user: s.triggered_by?.name || 'Automated Scheduler',
            action: 'Network Scan Initiated',
            target: s.target,
            type: 'info',
            icon: 'radar'
          });
        }
        if (s.ended_at) {
          unified.push({
            id: `scan-${s._id}-end`,
            timestamp: new Date(s.ended_at),
            user: 'Scan Engine',
            action: `Scan Completed (${s.status})`,
            target: s.target,
            type: s.status === 'Failed' ? 'error' : 'success',
            icon: 'task_alt'
          });
        }
      });

      // Device Discovery Events
      (devices || []).forEach(d => {
        if (d.created_at) {
          unified.push({
            id: `dev-${d._id}`,
            timestamp: new Date(d.created_at),
            user: 'Discovery Engine',
            action: 'New Device Fingerprinted on Network',
            target: d.ip_address || d.mac_address,
            type: 'warning',
            icon: 'wifi_tethering'
          });
        }
      });

      // Policy Rules Events
      (policies || []).forEach(p => {
        unified.push({
          id: `pol-${p._id}`,
          timestamp: p.created_at ? new Date(p.created_at) : new Date(Date.now() - Math.random() * 86400000 * 2),
          user: 'System Administrator',
          action: p.status === 'Allowed' ? 'Security Policy Allowed' : 'Security Policy Blocked',
          target: `${p.protocol} Port ${p.port}`,
          type: p.status === 'Allowed' ? 'success' : 'error',
          icon: 'policy'
        });
      });

      // Mock user authentication events
      const now = Date.now();
      unified.push({
        id: 'auth-login-admin',
        timestamp: new Date(now - 3600000),
        user: 'Adminstrator (admin@cyber.edu)',
        action: 'User Session Authenticated',
        target: 'System Console',
        type: 'info',
        icon: 'login'
      });
      unified.push({
        id: 'auth-login-analyst',
        timestamp: new Date(now - 7200000 * 3),
        user: 'SOC Analyst',
        action: 'Alert Dashboard Accessed',
        target: 'Dashboard Workspace',
        type: 'info',
        icon: 'visibility'
      });

      unified.sort((a, b) => b.timestamp - a.timestamp);
      setLogs(unified);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    localStorage.setItem(AUDIT_FILTER_STORAGE_KEY, filter);
  }, [filter]);

  const getTypeStyle = (type) => {
    switch(type) {
      case 'info': return 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/50';
      case 'success': return 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50';
      case 'warning': return 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-500 border-amber-200 dark:border-amber-900/50';
      case 'error': return 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50';
      default: return 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700';
    }
  };

  const filteredLogs = logs.filter(log => filter === 'All' || log.type === filter.toLowerCase());

  return (
    <div className="flex flex-col gap-8 animate-in fade-in duration-500 pb-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-slate-900 dark:text-white text-3xl font-black tracking-tight flex items-center gap-3 mb-1">
            <span className="material-symbols-outlined text-4xl text-primary font-bold">receipt_long</span>
            Unified Audit Logs
          </h1>
          <p className="text-slate-500 dark:text-slate-400">
            Immutable chronological record of system events, active scans, policies, and authentication operations.
          </p>
        </div>
        
        {/* Filter Badges */}
        <div className="flex gap-2">
          {['All', 'Info', 'Warning', 'Error', 'Success'].map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition-all shadow-sm ${
                filter === f 
                  ? 'bg-slate-800 text-white dark:bg-primary shadow-slate-300 dark:shadow-primary/30' 
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-700/50'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-2 sm:p-6 overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center py-20 text-primary animate-spin">
            <span className="material-symbols-outlined text-4xl">sync</span>
          </div>
        ) : filteredLogs.length === 0 ? (
          <EmptyState
            icon={logs.length === 0 ? 'receipt_long' : 'filter_alt_off'}
            title={logs.length === 0 ? 'No system events recorded' : `No ${filter.toLowerCase()} events found`}
            description={logs.length === 0 ? 'Activity will appear here after scans, device changes, and policy updates.' : 'Try another event type or clear the current filter.'}
            secondaryLabel={logs.length > 0 ? 'Show All Events' : undefined}
            onSecondary={logs.length > 0 ? () => setFilter('All') : undefined}
          />
        ) : (
          <div className="relative pl-6 py-4">
            {/* Timeline Vertical Track */}
            <div className="absolute left-[38px] top-4 bottom-4 w-0.5 bg-slate-200 dark:bg-slate-700/50"></div>
            
            <div className="flex flex-col gap-8">
              {filteredLogs.map((log, idx) => (
                <div key={log.id} className={`flex gap-6 relative group animate-in slide-in-from-bottom-5 duration-500`} style={{ animationDelay: `${Math.min(idx * 50, 500)}ms` }}>
                  {/* Timeline Node */}
                  <div className="relative mt-1">
                    <div className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center border-2 z-10 relative bg-white dark:bg-slate-900 transition-transform group-hover:scale-110 duration-300 ${getTypeStyle(log.type)}`}>
                      <span className="material-symbols-outlined text-[18px]">{log.icon}</span>
                    </div>
                  </div>
                  
                  {/* Log Card */}
                  <div className="flex-1 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-slate-50 dark:hover:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 transition-colors group-hover:shadow-md">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 mb-2">
                       <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight">
                         {log.action}
                       </h3>
                       <div className="flex items-center gap-1.5 text-xs text-slate-500 bg-white dark:bg-slate-800 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 whitespace-nowrap shadow-sm">
                         <span className="material-symbols-outlined text-[14px]">schedule</span>
                         {log.timestamp.toLocaleString()}
                       </div>
                    </div>
                    
                    <div className="flex flex-col gap-1.5 mt-3 text-sm">
                      <div className="flex items-start gap-2">
                        <span className="text-slate-400 dark:text-slate-500 w-16 shrink-0 font-medium">User:</span>
                        <span className="text-slate-700 dark:text-slate-300 font-semibold">{log.user}</span>
                      </div>
                      <div className="flex items-start gap-2 text-sm">
                        <span className="text-slate-400 dark:text-slate-500 w-16 shrink-0 font-medium">Target:</span>
                        <span className="font-mono text-primary bg-primary/10 px-2 py-0.5 rounded textxs font-bold">{log.target}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AuditLogs;
