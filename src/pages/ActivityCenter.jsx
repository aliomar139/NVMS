import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';
import { PageSkeleton } from '../components/ui/Skeleton';

const PAGE_SIZE = 15; // scan activity rows per page

// Icon + tint for a scan's lifecycle status.
const scanStatusMeta = (status) => {
  const s = (status || '').toLowerCase();
  if (s === 'completed') return { icon: 'task_alt', tone: 'text-emerald-500 bg-emerald-500/10', badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' };
  if (s === 'running') return { icon: 'radar', tone: 'text-primary bg-primary/10', badge: 'bg-primary/10 text-primary' };
  if (s === 'failed') return { icon: 'error', tone: 'text-red-500 bg-red-500/10', badge: 'bg-red-500/10 text-red-600 dark:text-red-400' };
  if (s === 'cancelled') return { icon: 'cancel', tone: 'text-slate-500 bg-slate-500/10', badge: 'bg-slate-500/10 text-slate-500 dark:text-slate-400' };
  if (s === 'pending' || s === 'scheduled') return { icon: 'schedule', tone: 'text-amber-500 bg-amber-500/10', badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' };
  return { icon: 'history', tone: 'text-slate-500 bg-slate-500/10', badge: 'bg-slate-500/10 text-slate-500 dark:text-slate-400' };
};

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

// Compact page list with ellipses for large result sets.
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

const ActivityCenter = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [data, setData] = useState({ scans: [], vulnerabilities: [], devices: [], policies: [] });
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setLoading(true);
    setError(false);
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
    const isAdmin = currentUser.role === 'admin';

    Promise.all([
      fetch('http://localhost:5000/api/data/scans').then(res => res.ok ? res.json() : Promise.reject(new Error('Scans failed'))),
      fetch('http://localhost:5000/api/data/vulnerabilities').then(res => res.ok ? res.json() : Promise.reject(new Error('Findings failed'))),
      fetch('http://localhost:5000/api/data/devices').then(res => res.ok ? res.json() : Promise.reject(new Error('Devices failed'))),
      isAdmin
        ? fetch('http://localhost:5000/api/data/policies').then(res => res.ok ? res.json() : Promise.reject(new Error('Policies failed')))
        : Promise.resolve([])
    ]).then(([scans, vulnerabilities, devices, policies]) => {
      setData({ scans, vulnerabilities, devices, policies });
    }).catch(error => {
      console.error(error);
      setError(true);
    }).finally(() => setLoading(false));
  }, []);

  // One compact, grouped row per scan that was triggered: what ran, how many
  // devices it affected, and when — newest first.
  const activityItems = useMemo(() => {
    return data.scans
      .map(scan => ({
        id: scan._id,
        time: scan.ended_at || scan.started_at || scan.scheduled_at,
        status: scan.status || 'Unknown',
        scanType: scan.scan_type || 'Security scan',
        devices: scan.devices?.length || 0
      }))
      .filter(item => item.time)
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 300);
  }, [data.scans]);

  // ── pagination (15 rows per page) ──
  const totalPages = Math.max(1, Math.ceil(activityItems.length / PAGE_SIZE));
  const paginatedItems = activityItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageStart = activityItems.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, activityItems.length);

  // Reset to first page whenever the timeline changes shape.
  useEffect(() => { setCurrentPage(1); }, [activityItems.length]);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  if (loading) return <PageSkeleton rows={7} />;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* ── page header ── */}
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
              Activity Center
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
              </span>
              Live
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm max-w-2xl">
            A timeline of scans in your permitted scope - what ran, how many assets it touched, and when.
          </p>
        </div>
      </div>

      {/* ── overview KPIs ── */}
      <section className="space-y-4">
        <SectionLabel>Overview</SectionLabel>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { label: 'Scans', value: data.scans.length, icon: 'radar', color: 'text-primary', bg: 'bg-primary/10' },
            { label: 'Findings', value: data.vulnerabilities.length, icon: 'bug_report', color: 'text-amber-500', bg: 'bg-amber-500/10' },
            { label: 'Devices', value: data.devices.length, icon: 'devices', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
            { label: 'Policies', value: data.policies.length, icon: 'rule', color: 'text-sky-500', bg: 'bg-sky-500/10' }
          ].map(item => (
            <div key={item.label} className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60 p-5 flex items-center gap-4 shadow-sm hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${item.bg} ${item.color}`}>
                <span className="material-symbols-outlined text-[22px]">{item.icon}</span>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">{item.label}</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">{item.value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── scan activity ── */}
      <section className="space-y-4">
        <SectionLabel>Scan Activity</SectionLabel>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-slate-700/60 px-5 py-4 flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-primary text-[20px]">radar</span>
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Scans Triggered</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Every scan that has run, most recent first.</p>
            </div>
          </div>

          {error ? (
            <EmptyState
              icon="sync_problem"
              title="Activity unavailable"
              description="Scan activity could not be reached."
            />
          ) : activityItems.length === 0 ? (
            <EmptyState
              icon="radar"
              title="No scans yet"
              description="Launch a vulnerability or discovery scan to populate this timeline."
              actionLabel="Start Scan"
              onAction={() => navigate('/scans')}
              secondaryLabel="Discover Devices"
              onSecondary={() => navigate('/discovery')}
            />
          ) : (
            <>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
                {paginatedItems.map(item => {
                  const meta = scanStatusMeta(item.status);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/scans-history?scan=${item.id}`)}
                      className="w-full text-left px-5 py-4 flex items-center gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <span className={`material-symbols-outlined rounded-lg p-2 text-[20px] shrink-0 ${meta.tone}`}>{meta.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">{item.scanType}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${meta.badge}`}>{item.status}</span>
                        </span>
                        <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                          <span className="material-symbols-outlined text-[14px]">devices</span>
                          {item.devices} device{item.devices === 1 ? '' : 's'} affected
                        </span>
                      </span>
                      <span className="text-xs font-medium text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">{formatTime(item.time)}</span>
                    </button>
                  );
                })}
              </div>

              {/* Pagination footer */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{activityItems.length}</span> scans
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    aria-label="Previous page"
                    className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                  </button>
                  {buildPageList(currentPage, totalPages).map((page, i) =>
                    page === '…' ? (
                      <span key={`gap-${i}`} className="w-9 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
                    ) : (
                      <button
                        key={page}
                        type="button"
                        onClick={() => setCurrentPage(page)}
                        aria-current={currentPage === page ? 'page' : undefined}
                        className={`h-9 min-w-9 px-2 rounded-lg text-sm font-semibold tabular-nums transition-colors ${
                          currentPage === page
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
                    disabled={currentPage === totalPages}
                    aria-label="Next page"
                    className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
};

// Lightweight section divider, matching the dashboard/discovery scannable-zone pattern.
const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

export default ActivityCenter;
