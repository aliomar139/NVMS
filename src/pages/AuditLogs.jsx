import React, { useState, useEffect } from 'react';
import EmptyState from '../components/ui/EmptyState';

const AUDIT_FILTER_STORAGE_KEY = 'audit_logs_filter';
const PAGE_SIZE = 15;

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

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(localStorage.getItem(AUDIT_FILTER_STORAGE_KEY) || 'All');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    // Build a unified activity timeline purely from real persisted records.
    const token = localStorage.getItem('token');
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
    const isAdmin = currentUser.role === 'admin';
    Promise.all([
      fetch('http://localhost:5000/api/data/scans').then(r => r.json()).catch(() => []),
      fetch('http://localhost:5000/api/data/devices').then(r => r.json()).catch(() => []),
      isAdmin ? fetch('http://localhost:5000/api/data/policies').then(r => r.json()).catch(() => []) : Promise.resolve([]),
      isAdmin ? fetch('http://localhost:5000/api/data/users', { headers: authHeaders }).then(r => r.json()).catch(() => []) : Promise.resolve([])
    ]).then(([scans, devices, policies, users]) => {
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

      // Policy Rules Events — use the real modification/creation time recorded on the policy.
      (policies || []).forEach(p => {
        const when = p.last_modified_at || p.created_at;
        if (!when) return;
        unified.push({
          id: `pol-${p._id}`,
          timestamp: new Date(when),
          user: 'System Administrator',
          action: p.last_action === 'Added'
            ? 'Security Policy Created'
            : (p.status === 'Allowed' ? 'Security Policy Allowed' : 'Security Policy Blocked'),
          target: `${p.protocol} Port ${p.port}`,
          type: p.status === 'Allowed' ? 'success' : 'error',
          icon: 'policy'
        });
      });

      // User account + authentication events — from real records in the users collection.
      (Array.isArray(users) ? users : []).forEach(u => {
        if (u.created_at) {
          unified.push({
            id: `user-${u._id}`,
            timestamp: new Date(u.created_at),
            user: u.name || u.email || 'Unknown user',
            action: `Account Provisioned (${u.role || 'User'})`,
            target: u.email || u.name || '—',
            type: 'info',
            icon: 'person_add'
          });
        }
        if (u.last_session_at) {
          unified.push({
            id: `login-${u._id}`,
            timestamp: new Date(u.last_session_at),
            user: u.name || u.email || 'Unknown user',
            action: 'User Session Authenticated',
            target: u.email || 'System Console',
            type: 'info',
            icon: 'login'
          });
        }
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

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const pageItems = filteredLogs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageStart = filteredLogs.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, filteredLogs.length);
  useEffect(() => { setCurrentPage(1); }, [filter]);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white flex items-center gap-3 mb-1">
            <span className="material-symbols-outlined text-3xl text-primary">receipt_long</span>
            Unified Audit Logs
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Chronological record of events, scans, and device activity in your permitted scope.
          </p>
        </div>

        {/* Filter Badges */}
        <div className="flex flex-wrap gap-2.5">
          {['All', 'Info', 'Warning', 'Error', 'Success'].map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                filter === f
                  ? 'bg-primary text-white shadow-sm shadow-primary/25'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <section className="space-y-4">
        <SectionLabel>Activity Timeline</SectionLabel>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex justify-center items-center py-20 text-primary animate-spin">
              <span className="material-symbols-outlined text-4xl">sync</span>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={logs.length === 0 ? 'receipt_long' : 'filter_alt_off'}
                title={logs.length === 0 ? 'No system events recorded' : `No ${filter.toLowerCase()} events found`}
                description={logs.length === 0 ? 'Activity will appear here after scans, device changes, and policy updates.' : 'Try another event type or clear the current filter.'}
                secondaryLabel={logs.length > 0 ? 'Show All Events' : undefined}
                onSecondary={logs.length > 0 ? () => setFilter('All') : undefined}
              />
            </div>
          ) : (
            <>
              <div className="relative pl-6 py-4 sm:px-6">
                {/* Timeline Vertical Track */}
                <div className="absolute left-[38px] top-4 bottom-4 w-0.5 bg-slate-200 dark:bg-slate-700/50"></div>

                <div className="flex flex-col gap-8">
                  {pageItems.map((log, idx) => (
                    <div key={log.id} className={`flex gap-6 relative group animate-in slide-in-from-bottom-5 duration-500`} style={{ animationDelay: `${Math.min(idx * 50, 500)}ms` }}>
                      {/* Timeline Node */}
                      <div className="relative mt-1">
                        <div className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center border-2 z-10 relative bg-white dark:bg-slate-900 transition-transform group-hover:scale-110 duration-300 ${getTypeStyle(log.type)}`}>
                          <span className="material-symbols-outlined text-[18px]">{log.icon}</span>
                        </div>
                      </div>

                      {/* Log Card */}
                      <div className="flex-1 min-w-0 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-slate-50 dark:hover:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl p-4 sm:p-5 transition-colors group-hover:shadow-md">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 mb-2">
                           <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight">
                             {log.action}
                           </h3>
                           <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 whitespace-nowrap tabular-nums">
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
                            <span className="font-mono text-primary bg-primary/10 px-2 py-0.5 rounded text-xs font-bold">{log.target}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {filteredLogs.length > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{filteredLogs.length}</span> logs
                  </p>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous page" className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                    </button>
                    {buildPageList(currentPage, totalPages).map((page, i) => page === '…' ? (
                      <span key={`gap-${i}`} className="w-9 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
                    ) : (
                      <button key={page} type="button" onClick={() => setCurrentPage(page)} aria-current={currentPage === page ? 'page' : undefined} className={`h-9 min-w-9 px-2 rounded-lg text-sm font-semibold tabular-nums transition-colors ${currentPage === page ? 'bg-primary text-white shadow-sm shadow-primary/25' : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'}`}>{page}</button>
                    ))}
                    <button type="button" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Next page" className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                      <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
};

export default AuditLogs;
