import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import VulnerabilityExplorer from '../components/vulnerabilities/VulnerabilityExplorer';
import { PageSkeleton } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';

const SCAN_HISTORY_FILTER_STORAGE_KEY = 'scan_history_filters';
const PAGE_SIZE = 10; // scans per page

const getSavedScanHistoryFilters = () => {
  try {
    return JSON.parse(localStorage.getItem(SCAN_HISTORY_FILTER_STORAGE_KEY) || '{}');
  } catch (error) {
    return {};
  }
};

// Compact page list with ellipses for large histories.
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

// Value accessors for each sortable column.
const SORT_ACCESSORS = {
  type: (s) => (s.scan_type || '').toLowerCase(),
  target: (s) => (s.target || '').toLowerCase(),
  user: (s) => (s.triggered_by?.name || '').toLowerCase(),
  status: (s) => (s.status || '').toLowerCase(),
  devices: (s) => s.devices?.length || 0,
  timing: (s) => new Date(s.started_at || 0).getTime() || 0
};

// Lightweight section divider, matching the dashboard scannable-zone pattern.
const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const ScansHistory = () => {
  const [scans, setScans] = useState([]);
  const savedFilters = getSavedScanHistoryFilters();
  const [searchQuery, setSearchQuery] = useState(savedFilters.searchQuery || '');
  const [statusFilter, setStatusFilter] = useState(savedFilters.statusFilter || 'All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedScanDetails, setSelectedScanDetails] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('vulnerabilities');
  const [sortConfig, setSortConfig] = useState({ key: 'timing', direction: 'desc' });
  const [currentPage, setCurrentPage] = useState(1);
  const [highlightId, setHighlightId] = useState(null);
  const highlightRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const fetchScans = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch('http://localhost:5000/api/data/scans', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch scans');
        }

        const data = await response.json();
        // Sort scans by started_at descending (newest first)
        const sortedData = data.sort((a, b) => new Date(b.started_at) - new Date(a.started_at));
        setScans(sortedData);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchScans();
  }, []);

  useEffect(() => {
    localStorage.setItem(SCAN_HISTORY_FILTER_STORAGE_KEY, JSON.stringify({ searchQuery, statusFilter }));
  }, [searchQuery, statusFilter]);

  const handleViewDetails = async (scanId) => {
    setDetailsLoading(true);
    setIsModalOpen(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`http://localhost:5000/api/data/scans/${scanId}/details`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch scan details');
      const data = await response.json();
      setSelectedScanDetails(data);
      
      // Auto-switch tab based on scan content
      const type = (data.scan.scan_type || '').toLowerCase();
      const hasPorts = data.scan.devices?.some(d => (d.open_ports || []).length > 0);
      const hasVulns = (data.vulnerabilities || []).length > 0;

      if (hasPorts && !hasVulns) {
        setActiveTab('ports');
      } else if (hasVulns) {
        setActiveTab('vulnerabilities');
      } else {
        setActiveTab('ports'); 
      }
    } catch (err) {
      console.error('Error fetching scan details:', err);
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleDeleteAll = async () => {
    if (!window.confirm('Are you sure you want to delete all scan history? This action cannot be undone.')) {
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:5000/api/data/scans', {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to delete scans');
      }

      setScans([]);
    } catch (err) {
      alert(`Error deleting scans: ${err.message}`);
    }
  };

  const handleVulnerabilityStatusChange = async (vulnerabilityId, status) => {
    const res = await fetch(`http://localhost:5000/api/data/vulnerabilities/${vulnerabilityId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error('Failed to update vulnerability status');
    const updated = await res.json();
    setSelectedScanDetails(prev => prev ? ({
      ...prev,
      vulnerabilities: (prev.vulnerabilities || []).map(v => v._id === vulnerabilityId ? updated : v)
    }) : prev);
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'completed': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20';
      case 'running': return 'bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 border-blue-200 dark:border-blue-500/20';
      case 'failed': return 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400 border-red-200 dark:border-red-500/20';
      case 'pending': return 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border-amber-200 dark:border-amber-500/20';
      default: return 'bg-slate-100 text-slate-700 dark:bg-slate-500/10 dark:text-slate-400 border-slate-200 dark:border-slate-500/20';
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return '—';
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).format(date);
  };

  const getSeverityColor = (sev) => {
    const s = (sev || '').toLowerCase();
    if (s === 'critical') return 'bg-rose-500 text-white';
    if (s === 'high') return 'bg-orange-500 text-white';
    if (s === 'medium') return 'bg-amber-500 text-white';
    if (s === 'low') return 'bg-blue-500 text-white';
    return 'bg-slate-400 text-white';
  };

  const scanLifecycle = ['Scheduled', 'Pending', 'Running', 'Completed'];
  const lifecycleIndex = (status) => {
    if (status === 'Failed' || status === 'Cancelled') return 2;
    const index = scanLifecycle.indexOf(status);
    return index === -1 ? 0 : index;
  };

  const filteredScans = scans.filter((scan) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch = !query ||
      (scan.scan_type || '').toLowerCase().includes(query) ||
      (scan.scan_profile || '').toLowerCase().includes(query) ||
      (scan.target || '').toLowerCase().includes(query) ||
      (scan.triggered_by?.name || '').toLowerCase().includes(query);
    const matchesStatus = statusFilter === 'All' || scan.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // ── column sorting: 1st click on a column → asc, 2nd click → desc, then toggle ──
  const handleSort = (key) => {
    setSortConfig((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' }
    );
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) {
      return <span className="material-symbols-outlined text-[15px] opacity-0 group-hover:opacity-40 transition-opacity">unfold_more</span>;
    }
    return (
      <span className="material-symbols-outlined text-[15px] text-primary">
        {sortConfig.direction === 'asc' ? 'arrow_upward' : 'arrow_downward'}
      </span>
    );
  };

  const sortedScans = [...filteredScans].sort((a, b) => {
    const accessor = SORT_ACCESSORS[sortConfig.key] || SORT_ACCESSORS.timing;
    const av = accessor(a);
    const bv = accessor(b);
    if (av < bv) return sortConfig.direction === 'asc' ? -1 : 1;
    if (av > bv) return sortConfig.direction === 'asc' ? 1 : -1;
    return 0;
  });

  // ── pagination ──
  const totalPages = Math.max(1, Math.ceil(sortedScans.length / PAGE_SIZE));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedScans = sortedScans.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE);
  const pageStart = sortedScans.length === 0 ? 0 : (activePage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(activePage * PAGE_SIZE, sortedScans.length);

  useEffect(() => { setCurrentPage(1); }, [searchQuery, statusFilter, sortConfig]);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  // Read ?scan=<id> from the URL (e.g. arriving from Activity Center) to target a row.
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('scan');
    setHighlightId(id || null);
  }, [location.search]);

  // Jump to the page containing the targeted scan.
  useEffect(() => {
    if (!highlightId || scans.length === 0) return;
    const index = sortedScans.findIndex((s) => s._id === highlightId);
    if (index !== -1) setCurrentPage(Math.floor(index / PAGE_SIZE) + 1);
  }, [highlightId, scans, sortConfig, statusFilter, searchQuery]);

  // Scroll the targeted row into view once it's rendered, then fade the highlight.
  // Depends on `loading` too: arriving from Activity Center sets highlightId while
  // the table is still loading (ref is null), so we re-run after data paints.
  useEffect(() => {
    if (!highlightId || loading) return;
    const node = highlightRef.current;
    if (node) {
      // Wait a frame so the row is laid out on the resolved page before scrolling.
      requestAnimationFrame(() => node.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }
    const timer = setTimeout(() => setHighlightId(null), 2600);
    return () => clearTimeout(timer);
  }, [highlightId, activePage, loading]);

  if (loading) {
    return <PageSkeleton rows={7} />;
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 rounded-xl">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
            <span className="material-symbols-outlined">error</span>
            <h3 className="font-semibold text-lg">Failed to load scans</h3>
          </div>
          <p className="text-red-600 dark:text-red-400/80 ml-8">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
            Scans History
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm max-w-2xl">
            Review the results and status of all previous vulnerability and discovery scans.
          </p>
        </div>

        {scans.length > 0 && (
          <button
            onClick={handleDeleteAll}
            className="flex items-center justify-center gap-2 px-3.5 py-2 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20 border border-red-200 dark:border-red-500/20 rounded-lg font-semibold transition-colors text-sm"
          >
            <span className="material-symbols-outlined text-lg">delete_sweep</span>
            <span className="hidden sm:inline">Delete All History</span>
          </button>
        )}
      </div>

      <section className="space-y-4">
        <SectionLabel>History</SectionLabel>
        <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between bg-slate-50/60 dark:bg-slate-800/40">
          <div className="relative w-full sm:max-w-sm">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">search</span>
            <input
              type="text"
              placeholder="Search target, type, profile, or user..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-sm transition-shadow"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-primary focus:border-primary"
          >
            <option value="All">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="Running">Running</option>
            <option value="Pending">Pending</option>
            <option value="Failed">Failed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60">
                {[
                  { key: 'type', label: 'Type / Profile', align: 'left' },
                  { key: 'target', label: 'Target', align: 'left' },
                  { key: 'user', label: 'Initiated By', align: 'left' },
                  { key: 'status', label: 'Status', align: 'left' },
                  { key: 'devices', label: 'Data Summary', align: 'left' },
                  { key: 'timing', label: 'Timing', align: 'right' }
                ].map((col) => (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key)}
                    aria-sort={sortConfig.key === col.key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className="py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer select-none group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className={`flex items-center gap-1 ${col.align === 'right' ? 'justify-end' : ''}`}>
                      {col.label}
                      {renderSortIcon(col.key)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
              {sortedScans.length === 0 ? (
                <tr>
                  <td colSpan="6">
                    <EmptyState
                      icon={scans.length === 0 ? 'history' : 'filter_alt_off'}
                      title={scans.length === 0 ? 'No scan history yet' : 'No scans match these filters'}
                      description={scans.length === 0 ? 'Launch a vulnerability scan or discovery scan to build an audit trail.' : 'Try another status or clear the search query.'}
                      actionLabel={scans.length === 0 ? 'Start Vulnerability Scan' : undefined}
                      onAction={scans.length === 0 ? () => navigate('/scans') : undefined}
                      secondaryLabel={scans.length === 0 ? 'Discover Devices' : 'Clear Filters'}
                      onSecondary={scans.length === 0 ? () => navigate('/discovery') : () => {
                        setSearchQuery('');
                        setStatusFilter('All');
                      }}
                    />
                  </td>
                </tr>
              ) : (
                paginatedScans.map((scan) => (
                  <tr
                    key={scan._id}
                    ref={scan._id === highlightId ? highlightRef : null}
                    onClick={() => handleViewDetails(scan._id)}
                    className={`transition-colors cursor-pointer group ${
                      scan._id === highlightId
                        ? 'bg-primary/5 dark:bg-primary/10 ring-2 ring-inset ring-primary/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-4 px-6">
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">{scan.scan_type}</span>
                        <span className="text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-700 w-fit px-1.5 py-0.5 rounded uppercase tracking-wider">
                          {scan.scan_profile}
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-sm text-slate-400">target</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">{scan.target}</span>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      {scan.triggered_by ? (
                        <div className="flex flex-col gap-1">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{scan.triggered_by.name}</span>
                          <span className="text-[10px] font-bold tracking-wider uppercase text-slate-500 bg-slate-100 dark:bg-slate-700 w-fit px-1.5 py-0.5 rounded">
                            {scan.triggered_by.role}
                          </span>
                        </div>
                      ) : (
                        <span className="text-sm text-slate-400 italic">System</span>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(scan.status)}`}>
                        {scan.status === 'Running' && <div className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"></div>}
                        {scan.status}
                      </span>
                      <div className="mt-2 flex items-center gap-1.5" title="Scan lifecycle">
                        {scanLifecycle.map((stage, stageIndex) => {
                          const activeIndex = lifecycleIndex(scan.status);
                          const isProblem = scan.status === 'Failed' || scan.status === 'Cancelled';
                          const isActive = stageIndex <= activeIndex;
                          return (
                            <span
                              key={stage}
                              className={`h-1.5 flex-1 rounded-full ${isActive ? (isProblem && stageIndex === activeIndex ? 'bg-red-500' : 'bg-primary') : 'bg-slate-100 dark:bg-slate-700'}`}
                            />
                          );
                        })}
                      </div>
                      {(scan.status === 'Running' || scan.status === 'Pending') && (
                        <div className="mt-1 w-full max-w-[100px] h-1 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${scan.progress || 0}%` }}></div>
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex flex-col gap-1">
                        <span className="text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[16px]">devices</span>
                          {scan.devices?.length || 0} Devices
                        </span>
                        {scan.devices?.some(d => (d.open_ports || []).length > 0) && (
                          <span className="text-[9px] font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 px-1.5 py-0.5 rounded w-fit uppercase tracking-tighter border border-emerald-200 dark:border-emerald-500/20">
                            Ports Discovered
                          </span>
                        )}
                        {scan.result_summary && scan.result_summary !== "Pending..." && (
                          <span className="text-[10px] text-slate-500 line-clamp-1 max-w-[180px]" title={scan.result_summary}>
                            {scan.result_summary}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400 items-end">
                        <div className="flex items-center gap-1.5 font-medium">
                          <span className="material-symbols-outlined text-xs">calendar_today</span>
                          {formatDate(scan.started_at)}
                        </div>
                        {scan.ended_at && (
                          <div className="flex items-center gap-1.5 opacity-70">
                            <span className="material-symbols-outlined text-xs">timer</span>
                            {Math.round((new Date(scan.ended_at) - new Date(scan.started_at)) / 1000 / 60)}m duration
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        {sortedScans.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{sortedScans.length}</span> scans
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={activePage === 1}
                aria-label="Previous page"
                className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">chevron_left</span>
              </button>
              {buildPageList(activePage, totalPages).map((page, i) =>
                page === '…' ? (
                  <span key={`gap-${i}`} className="w-9 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
                ) : (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-current={activePage === page ? 'page' : undefined}
                    className={`h-9 min-w-9 px-2 rounded-lg text-sm font-semibold tabular-nums transition-colors ${
                      activePage === page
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
                disabled={activePage === totalPages}
                aria-label="Next page"
                className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">chevron_right</span>
              </button>
            </div>
          </div>
        )}
        </div>
      </section>

      {/* Details Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-primary p-6 text-white shrink-0 relative shadow-lg">
              <button 
                onClick={() => {
                  setIsModalOpen(false);
                  setSelectedScanDetails(null);
                }}
                className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-all z-10"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
              
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center border border-white/20 shadow-inner">
                  <span className="material-symbols-outlined text-4xl">analytics</span>
                </div>
                <div className="flex-grow">
                  <h3 className="text-2xl font-bold leading-tight tracking-tight">
                    {detailsLoading ? 'Loading Scan Details...' : selectedScanDetails?.scan?.scan_type}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mt-1.5 text-primary-100/90 text-[13px] font-medium">
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] opacity-70">target</span>
                      Target Area: {selectedScanDetails?.scan?.target || '...'}
                    </span>
                    <span className="flex items-center gap-1.5 border-l border-white/20 pl-5">
                      <span className="material-symbols-outlined text-[16px] opacity-70">history</span>
                      Started: {selectedScanDetails?.scan ? formatDate(selectedScanDetails.scan.started_at) : '...'}
                    </span>
                    {selectedScanDetails?.scan?.scan_profile && (
                      <span className="flex items-center gap-1.5 border-l border-white/20 pl-5">
                        <span className="material-symbols-outlined text-[16px] opacity-70">description</span>
                        Profile: {selectedScanDetails.scan.scan_profile}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Blue Section Stats (Primary Visibility) */}
              {!detailsLoading && selectedScanDetails && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 flex items-center gap-3 backdrop-blur-md">
                    <div className="size-10 rounded-xl bg-emerald-500/20 flex items-center justify-center border border-emerald-500/20">
                      <span className="material-symbols-outlined text-emerald-400">check_circle</span>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase opacity-60 tracking-wider">Status</p>
                      <p className="text-sm font-bold">{selectedScanDetails.scan.status}</p>
                    </div>
                  </div>
                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 flex items-center gap-3 backdrop-blur-md">
                    <div className="size-10 rounded-xl bg-blue-500/20 flex items-center justify-center border border-blue-500/20">
                      <span className="material-symbols-outlined text-blue-400">devices</span>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase opacity-60 tracking-wider">Affected Assets</p>
                      <p className="text-sm font-bold">{selectedScanDetails.scan.devices?.length || 0} Units</p>
                    </div>
                  </div>
                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 flex items-center gap-3 backdrop-blur-md overflow-hidden min-w-0">
                    <div className="size-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-white/70">router</span>
                    </div>
                    <div className="min-w-0 flex-grow">
                      <p className="text-[10px] font-bold uppercase opacity-60 tracking-wider">Key Targets</p>
                      <div className="flex items-center gap-1 mt-0.5 overflow-hidden">
                         {(selectedScanDetails.scan.devices || []).slice(0, 2).map((d, i) => (
                           <span key={i} className="text-[10px] font-bold bg-white/10 px-1.5 py-0.5 rounded whitespace-nowrap">{d.ip_address}</span>
                         ))}
                         {(selectedScanDetails.scan.devices || []).length > 2 && (
                           <span className="text-[10px] font-bold opacity-50">+{selectedScanDetails.scan.devices.length - 2}</span>
                         )}
                      </div>
                    </div>
                  </div>
                  <div className="bg-white/10 p-3.5 rounded-2xl border border-white/10 flex items-center gap-3 backdrop-blur-md">
                    <div className="size-10 rounded-xl bg-rose-500/20 flex items-center justify-center border border-rose-500/20">
                      <span className="material-symbols-outlined text-rose-400">report_problem</span>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase opacity-60 tracking-wider">Total Risks</p>
                      <p className="text-sm font-bold">{(selectedScanDetails.vulnerabilities || []).length}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Tabs Header */}
            {!detailsLoading && selectedScanDetails && (
              <div className="flex px-6 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 shrink-0 sticky top-0 z-10 backdrop-blur-md">
                <button 
                  onClick={() => setActiveTab('vulnerabilities')}
                  className={`px-6 py-4 text-xs font-bold uppercase tracking-[0.1em] border-b-2 transition-all flex items-center gap-2 ${
                    activeTab === 'vulnerabilities' 
                    ? 'border-primary text-primary' 
                    : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">bug_report</span>
                  Vulnerabilities ({(selectedScanDetails.vulnerabilities || []).length})
                </button>
                <button 
                  onClick={() => setActiveTab('ports')}
                  className={`px-6 py-4 text-xs font-bold uppercase tracking-[0.1em] border-b-2 transition-all flex items-center gap-2 ${
                    activeTab === 'ports' 
                    ? 'border-primary text-primary' 
                    : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">hub</span>
                  Service Discovery ({selectedScanDetails.scan.devices?.reduce((acc, d) => acc + (d.open_ports?.length || 0), 0)})
                </button>
              </div>
            )}

            {/* Modal Content */}
            <div className="flex-grow overflow-y-auto p-6 lg:p-8 custom-scrollbar bg-slate-50/30 dark:bg-slate-900/10">
              {detailsLoading ? (
                <div className="flex flex-col items-center justify-center py-32 gap-6 text-slate-400">
                  <div className="w-16 h-16 border-[5px] border-slate-200 border-t-primary rounded-full animate-spin"></div>
                  <div className="text-center">
                    <p className="font-bold text-lg text-slate-600 dark:text-slate-300">Retrieving intelligence data...</p>
                    <p className="text-sm mt-1">Fetching vulnerabilities, service details and asset profiles</p>
                  </div>
                </div>
              ) : selectedScanDetails ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-full">
                  {/* Left Column: Stats & Metadata */}
                  <div className="lg:col-span-3 space-y-6">
                    <div className="bg-white dark:bg-slate-800/80 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                      <h4 className="text-[11px] uppercase font-bold text-slate-400 mb-5 tracking-[0.15em] flex items-center gap-2">
                         <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                         Risk Distribution
                      </h4>
                      <div className="space-y-4">
                        {[
                          { label: 'Critical', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'critical').length, color: 'bg-rose-500' },
                          { label: 'High', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'high').length, color: 'bg-orange-500' },
                          { label: 'Medium', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'medium').length, color: 'bg-amber-500' },
                          { label: 'Low', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'low').length, color: 'bg-blue-500' },
                          { label: 'Info', count: (selectedScanDetails.vulnerabilities || []).filter(v => v.severity_level?.toLowerCase() === 'info').length, color: 'bg-slate-400' },
                        ].map((sev) => (
                          <div key={sev.label} className="group flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className={`w-3 h-3 rounded-full ${sev.color} shadow-sm group-hover:scale-125 transition-transform`}></div>
                              <span className="text-sm font-bold text-slate-600 dark:text-slate-400">{sev.label}</span>
                            </div>
                            <span className="text-base font-bold text-slate-900 dark:text-slate-100">{sev.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Tabbed Content */}
                  <div className="lg:col-span-9 flex flex-col min-h-0">
                    {activeTab === 'vulnerabilities' ? (
                      <div className="flex flex-col h-full">
                        <div className="flex items-center justify-between mb-5">
                          <h4 className="text-xs uppercase font-bold text-slate-400 tracking-[0.2em]">Detailed Vulnerability Findings</h4>
                          <span className="text-[10px] font-bold text-slate-400 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full">SORTED BY SEVERITY</span>
                        </div>

                        <div className="overflow-y-auto pr-3 custom-scrollbar flex-grow pb-4 bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl">
                          <VulnerabilityExplorer
                            vulnerabilities={selectedScanDetails.vulnerabilities || []}
                            onStatusChange={handleVulnerabilityStatusChange}
                          />
                        </div>
                        {false && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto pr-3 custom-scrollbar flex-grow pb-4 items-start">
                          {(selectedScanDetails.vulnerabilities || []).length > 0 ? (
                            selectedScanDetails.vulnerabilities.map((v, i) => (
                              <div key={i} className="group p-4 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-primary/40 transition-all shadow-sm hover:shadow-md flex flex-col h-fit">
                                <div className="flex items-start justify-between gap-4 mb-2">
                                  <h5 className="font-bold text-slate-900 dark:text-slate-100 text-[14px] leading-snug group-hover:text-primary transition-colors">{v.title}</h5>
                                  <span className={`px-2 py-0.5 rounded-lg text-[9px] font-bold uppercase shrink-0 shadow-sm ${getSeverityColor(v.severity_level)}`}>
                                    {v.severity_level || 'Info'}
                                  </span>
                                </div>
                                
                                <div className="flex flex-wrap gap-2 mb-3">
                                  <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 bg-slate-50 dark:bg-slate-900/40 px-2 py-1 rounded-md border border-slate-100 dark:border-slate-800/50">
                                    <span className="material-symbols-outlined text-[13px]">fingerprint</span>
                                    {v.cve_id || 'INTERNAL-REF'}
                                  </div>
                                  {v.device_id && (
                                    <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 bg-slate-50 dark:bg-slate-900/40 px-2 py-1 rounded-md border border-slate-100 dark:border-slate-800/50">
                                      <span className="material-symbols-outlined text-[13px]">router</span>
                                      {v.device_id.ip_address}
                                    </div>
                                  )}
                                  {v.port && (
                                    <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 bg-slate-50 dark:bg-slate-900/40 px-2 py-1 rounded-md border border-slate-100 dark:border-slate-800/50">
                                      <span className="material-symbols-outlined text-[13px]">settings_input_component</span>
                                      {v.service_name || 'SERVICE'}: {v.port}/{v.protocol}
                                    </div>
                                  )}
                                </div>

                                {v.description && (
                                  <p className="text-[12px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-3 mb-4">
                                    {v.description}
                                  </p>
                                )}

                                <div className="pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
                                  <span className="text-[8px] font-bold text-slate-300 uppercase tracking-widest">Awaiting Mitigation</span>
                                  <button 
                                    onClick={() => {
                                        setIsModalOpen(false);
                                        navigate(`/discovery/${v.device_id?._id || v.device_id}#vulnerabilities`);
                                    }}
                                    className="px-3 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-lg text-[9px] font-bold uppercase tracking-widest hover:bg-primary dark:hover:bg-primary dark:hover:text-white transition-all flex items-center gap-1.5 group/btn shadow-md"
                                  >
                                    Remediate
                                    <span className="material-symbols-outlined text-[13px] group-hover/btn:translate-x-1 transition-transform">arrow_forward</span>
                                  </button>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="col-span-full flex flex-col items-center justify-center py-32 bg-white dark:bg-slate-800/40 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800 shadow-inner">
                              <div className="size-20 rounded-full bg-emerald-500/10 flex items-center justify-center mb-6">
                                <span className="material-symbols-outlined text-5xl text-emerald-500">verified_user</span>
                              </div>
                              <p className="text-lg font-bold text-slate-700 dark:text-slate-200">Zero Vulnerabilities Found</p>
                              <p className="text-sm text-slate-500 mt-1 max-w-xs text-center leading-relaxed">The scan pass completed successfully without detecting any known security weaknesses.</p>
                            </div>
                          )}
                        </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col h-full">
                        <div className="flex items-center justify-between mb-5">
                          <h4 className="text-xs uppercase font-bold text-slate-400 tracking-[0.2em]">Discovered Ports & Service Versions</h4>
                          <span className="text-[10px] font-bold text-slate-400 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full uppercase">Real-Time Discovery Data</span>
                        </div>

                        <div className="space-y-8 overflow-y-auto pr-3 custom-scrollbar flex-grow pb-4">
                          {selectedScanDetails.scan.devices?.some(d => (d.open_ports || []).length > 0) ? (
                            selectedScanDetails.scan.devices.map((device) => (
                              (device.open_ports || []).length > 0 && (
                                <div key={device._id} className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                                  <div className="bg-slate-50 dark:bg-slate-900/50 px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                      <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                                        <span className="material-symbols-outlined text-[20px]">router</span>
                                      </div>
                                      <div className="flex flex-col">
                                        <span className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">{device.ip_address}</span>
                                        <div className="flex items-center gap-2">
                                          <span className="text-[11px] font-bold text-slate-500">{device.hostname || 'Unknown Host'}</span>
                                          <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                                          <span className="text-[11px] font-bold text-primary uppercase">{device.operating_system || 'GENERIC OS'}</span>
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex flex-col items-end">
                                       <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Discovery Result</span>
                                       <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{device.open_ports?.length || 0} OPEN SERVICES</span>
                                    </div>
                                  </div>
                                  <div className="p-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                                      {device.open_ports.map((p, idx) => (
                                        <div key={idx} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-100 dark:border-slate-800 group/port hover:border-primary/30 transition-all hover:bg-white dark:hover:bg-slate-800 shadow-sm">
                                          <div className="flex items-center gap-4">
                                            <div className="flex flex-col items-center justify-center bg-white dark:bg-slate-800 border-2 border-slate-100 dark:border-slate-700 w-12 h-12 rounded-xl shadow-sm group-hover/port:border-primary/20 transition-colors">
                                              <span className="text-[9px] font-bold text-slate-400 uppercase leading-none mb-1">{p.protocol}</span>
                                              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-none">{p.port}</span>
                                            </div>
                                            <div className="flex flex-col">
                                              <div className="flex items-center gap-2">
                                                <span className="text-sm font-bold text-slate-800 dark:text-slate-200 capitalize">{p.service || 'Unknown'}</span>
                                                <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-500 text-[8px] font-bold rounded-md uppercase tracking-wider">Open</span>
                                              </div>
                                              <span className="text-[11px] text-slate-500 font-bold mt-0.5 line-clamp-1">{p.version || 'Version hidden or unknown'}</span>
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-2 pr-2">
                                             <div className="size-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              )
                            ))
                          ) : (
                            <div className="flex flex-col items-center justify-center py-32 bg-white dark:bg-slate-800/40 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800 shadow-inner">
                              <div className="size-20 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center mb-6">
                                <span className="material-symbols-outlined text-5xl text-slate-300">sensors_off</span>
                              </div>
                              <p className="text-lg font-bold text-slate-700 dark:text-slate-200">No Services Discovered</p>
                              <p className="text-sm text-slate-500 mt-1 max-w-xs text-center leading-relaxed">The target responded to discovery but no open ports or services were detected in this pass.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="p-5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-800 flex justify-end items-center gap-4 shrink-0">
              <p className="text-[11px] font-bold text-slate-400 mr-auto flex items-center gap-2">
                 <span className="material-symbols-outlined text-[16px]">verified</span>
                 End-to-End Encrypted Intelligence Data
              </p>
              <button 
                onClick={() => {
                  setIsModalOpen(false);
                  setSelectedScanDetails(null);
                }}
                className="px-8 py-3 rounded-xl text-slate-600 dark:text-slate-400 font-bold uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700 transition-all text-[11px]"
              >
                Dismiss Details
              </button>
              {!detailsLoading && (selectedScanDetails?.vulnerabilities || []).length > 0 && (
                <button 
                  onClick={() => {
                      setIsModalOpen(false);
                      navigate('/findings');
                  }}
                  className="px-8 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold uppercase tracking-widest hover:bg-primary dark:hover:bg-primary dark:hover:text-white transition-all shadow-xl text-[11px] flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-lg">security</span>
                  View Global Trends
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScansHistory;
