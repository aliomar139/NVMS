import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';
import { PageSkeleton } from '../components/ui/Skeleton';

const severityOrder = { Critical: 5, High: 4, Medium: 3, Low: 2, Info: 1, Informational: 1 };
const FINDINGS_PAGE_SIZE = 50;

const normalizeSeverity = (severity) => {
  const value = severity || 'Info';
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
};

const normalizeStatus = (status) => status || 'Open';

const severityBadge = (severity) => {
  const sev = (severity || 'Info').toLowerCase();
  if (sev === 'critical') return 'bg-red-500 text-white';
  if (sev === 'high') return 'bg-orange-500 text-white';
  if (sev === 'medium') return 'bg-amber-500 text-white';
  if (sev === 'low') return 'bg-blue-500 text-white';
  return 'bg-slate-400 text-white';
};

const statusBadge = (status) => {
  const normalized = normalizeStatus(status);
  return normalized === 'Solved'
    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20'
    : 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400 border-red-200 dark:border-red-500/20';
};

const getCategory = (finding) => {
  const text = `${finding.title || ''} ${finding.description || ''} ${finding.cve_id || ''}`.toLowerCase();
  if (text.includes('xss') || text.includes('cross site') || text.includes('script')) return 'Cross-Site Scripting';
  if (text.includes('sql') || text.includes('sqli') || text.includes('injection')) return 'Injection';
  if (text.includes('auth') || text.includes('login') || text.includes('session') || text.includes('jwt')) return 'Authentication';
  if (text.includes('csrf')) return 'CSRF';
  if (text.includes('cookie') || text.includes('header') || text.includes('content security') || text.includes('csp')) return 'Headers & Cookies';
  if (text.includes('exposure') || text.includes('directory') || text.includes('disclosure') || text.includes('exposed')) return 'Exposure';
  if (text.includes('policy violation') || text.includes('port ')) return 'Policy Violation';
  if ((finding.title || '').toLowerCase().startsWith('zap:')) return 'ZAP';
  if ((finding.title || '').toLowerCase().startsWith('nuclei:')) return 'Nuclei';
  if ((finding.title || '').toLowerCase().startsWith('ffuf:')) return 'Web Discovery';
  return 'Other';
};

const formatDate = (value) => {
  if (!value) return 'Unknown';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value));
};

const FindingDetailPanel = ({ finding, onClose, onStatusChange }) => {
  const navigate = useNavigate();
  if (!finding) return null;

  const device = finding.device_id || {};
  const scan = finding.scan_id || {};
  const status = normalizeStatus(finding.status);
  const nextStatus = status === 'Solved' ? 'Open' : 'Solved';

  return (
    <aside className="fixed inset-y-0 right-0 z-[100] w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col">
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase ${severityBadge(finding.severity_level)}`}>
              {finding.severity_level || 'Info'}
            </span>
            <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase border ${statusBadge(status)}`}>
              {status}
            </span>
            <span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-slate-100 dark:bg-slate-800 text-slate-500">
              {getCategory(finding)}
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white leading-tight">
            {finding.title || finding.cve_id || 'Untitled finding'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
            {device.hostname || device.ip_address || 'Unassigned asset'} {finding.port ? `| ${finding.port}/${finding.protocol || 'tcp'}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="size-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
        >
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        <section className="grid grid-cols-2 gap-3">
          {[
            { label: 'CVSS', value: finding.cvss_score ?? 'N/A' },
            { label: 'CVE', value: finding.cve_id || 'Internal' },
            { label: 'First Seen', value: formatDate(finding.detected_at) },
            { label: 'Last Seen', value: formatDate(finding.last_seen) }
          ].map(item => (
            <div key={item.label} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{item.label}</p>
              <p className="text-sm font-black text-slate-900 dark:text-white mt-1 break-words">{item.value}</p>
            </div>
          ))}
        </section>

        <section>
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">Description</h3>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
            {finding.description || 'No description was captured for this finding.'}
          </p>
        </section>

        <section>
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">Evidence</h3>
          <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 max-h-48 overflow-auto">
            {finding.evidence || 'No evidence payload was recorded.'}
          </pre>
        </section>

        <section>
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">Remediation</h3>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
            {finding.remediation || 'No remediation guidance was recorded. Review the affected service and validate the scanner evidence.'}
          </p>
        </section>

        <section>
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2">Linked Context</h3>
          <div className="space-y-2">
            <button
              type="button"
              disabled={!device._id}
              onClick={() => device._id && navigate(`/discovery/${device._id}`)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <p className="text-xs font-black uppercase tracking-wider text-slate-400">Affected Asset</p>
              <p className="font-black text-sm text-slate-900 dark:text-white">{device.hostname || device.ip_address || 'No linked asset'}</p>
            </button>
            <button
              type="button"
              onClick={() => navigate('/scans-history')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <p className="text-xs font-black uppercase tracking-wider text-slate-400">Source Scan</p>
              <p className="font-black text-sm text-slate-900 dark:text-white">{scan.scan_type || 'Open scan history'}</p>
            </button>
          </div>
        </section>
      </div>

      <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex gap-3">
        <button
          type="button"
          onClick={() => onStatusChange(finding._id, nextStatus)}
          className={`flex-1 rounded-lg px-4 py-3 text-sm font-black text-white ${nextStatus === 'Solved' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}
        >
          Mark {nextStatus}
        </button>
        <button
          type="button"
          onClick={() => navigate('/reports')}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-black text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          Create Report
        </button>
      </div>
    </aside>
  );
};

const FindingsCenter = () => {
  const navigate = useNavigate();
  const [findings, setFindings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [updating, setUpdating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('Open');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState('severity');
  const [currentPage, setCurrentPage] = useState(1);

  const fetchFindings = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('http://localhost:5000/api/data/vulnerabilities');
      if (!response.ok) throw new Error('Failed to load findings');
      const payload = await response.json();
      setFindings(payload);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFindings();
  }, []);

  const categories = useMemo(() => (
    Array.from(new Set(findings.map(getCategory))).sort()
  ), [findings]);

  const filteredFindings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return findings
      .filter(finding => {
        const severity = normalizeSeverity(finding.severity_level);
        const status = normalizeStatus(finding.status);
        const category = getCategory(finding);
        const text = [
          finding.title,
          finding.description,
          finding.evidence,
          finding.remediation,
          finding.cve_id,
          finding.service_name,
          finding.port,
          finding.device_id?.hostname,
          finding.device_id?.ip_address,
          finding.scan_id?.scan_type,
          finding.scan_id?.target
        ].filter(Boolean).join(' ').toLowerCase();

        return (severityFilter === 'All' || severity === severityFilter)
          && (statusFilter === 'All' || status === statusFilter)
          && (categoryFilter === 'All' || category === categoryFilter)
          && (!query || text.includes(query));
      })
      .sort((a, b) => {
        if (sortBy === 'newest') return new Date(b.last_seen || b.detected_at || 0) - new Date(a.last_seen || a.detected_at || 0);
        if (sortBy === 'asset') return (a.device_id?.hostname || a.device_id?.ip_address || '').localeCompare(b.device_id?.hostname || b.device_id?.ip_address || '');
        return (severityOrder[normalizeSeverity(b.severity_level)] || 0) - (severityOrder[normalizeSeverity(a.severity_level)] || 0);
      });
  }, [findings, searchQuery, severityFilter, statusFilter, categoryFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, severityFilter, statusFilter, categoryFilter, sortBy]);

  const pageCount = Math.max(1, Math.ceil(filteredFindings.length / FINDINGS_PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(page => Math.min(page, pageCount));
  }, [pageCount]);

  const activePage = Math.min(currentPage, pageCount);
  const pageFindings = useMemo(
    () => filteredFindings.slice((activePage - 1) * FINDINGS_PAGE_SIZE, activePage * FINDINGS_PAGE_SIZE),
    [filteredFindings, activePage]
  );
  const firstFindingIndex = filteredFindings.length === 0 ? 0 : (activePage - 1) * FINDINGS_PAGE_SIZE + 1;
  const lastFindingIndex = Math.min(activePage * FINDINGS_PAGE_SIZE, filteredFindings.length);
  const paginationPages = useMemo(() => {
    if (pageCount <= 7) {
      return Array.from({ length: pageCount }, (_, index) => index + 1);
    }

    const pages = new Set([1, pageCount, activePage - 1, activePage, activePage + 1]);
    return Array.from(pages)
      .filter(page => page >= 1 && page <= pageCount)
      .sort((a, b) => a - b)
      .reduce((items, page, index, pagesList) => {
        if (index > 0 && page - pagesList[index - 1] > 1) {
          items.push(`gap-${pagesList[index - 1]}-${page}`);
        }
        items.push(page);
        return items;
      }, []);
  }, [activePage, pageCount]);

  const summary = useMemo(() => {
    const openFindings = findings.filter(f => normalizeStatus(f.status) === 'Open');
    return {
      total: findings.length,
      open: openFindings.length,
      critical: openFindings.filter(f => normalizeSeverity(f.severity_level) === 'Critical').length,
      solved: findings.filter(f => normalizeStatus(f.status) === 'Solved').length
    };
  }, [findings]);

  const updateFindingStatus = async (id, status) => {
    setUpdating(true);
    setError(null);
    try {
      const response = await fetch(`http://localhost:5000/api/data/vulnerabilities/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (!response.ok) throw new Error('Failed to update finding');
      const updated = await response.json();
      setFindings(current => current.map(finding => finding._id === id ? updated : finding));
      setSelectedFinding(current => current?._id === id ? updated : current);
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdating(false);
    }
  };

  const bulkUpdateStatus = async (status) => {
    if (selectedIds.length === 0) return;
    setUpdating(true);
    setError(null);
    try {
      const updatedFindings = await Promise.all(selectedIds.map(async id => {
        const response = await fetch(`http://localhost:5000/api/data/vulnerabilities/${id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status })
        });
        if (!response.ok) throw new Error('Failed to update finding');
        return response.json();
      }));
      const updatedMap = new Map(updatedFindings.map(finding => [finding._id, finding]));
      setFindings(current => current.map(finding => updatedMap.get(finding._id) || finding));
      setSelectedIds([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdating(false);
    }
  };

  const toggleSelection = (id) => {
    setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSeverityFilter('All');
    setStatusFilter('Open');
    setCategoryFilter('All');
    setSortBy('severity');
  };

  if (loading) return <PageSkeleton rows={7} />;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-slate-900 dark:text-white text-3xl font-black tracking-tight">Findings Center</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-2 max-w-2xl">
            Triage vulnerabilities, policy violations, affected assets, evidence, and remediation status from one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={fetchFindings}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            Refresh
          </button>
          <button
            type="button"
            onClick={() => navigate('/scans')}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary/90"
          >
            <span className="material-symbols-outlined text-[18px]">security</span>
            Run Scan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Open Findings', value: summary.open, icon: 'bug_report', color: 'text-red-500' },
          { label: 'Critical Open', value: summary.critical, icon: 'priority_high', color: 'text-red-600' },
          { label: 'Solved', value: summary.solved, icon: 'task_alt', color: 'text-emerald-500' },
          { label: 'Total Recorded', value: summary.total, icon: 'inventory_2', color: 'text-primary' }
        ].map(item => (
          <div key={item.label} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-slate-400">{item.label}</p>
              <p className={`text-2xl font-black ${item.color}`}>{item.value}</p>
            </div>
            <span className={`material-symbols-outlined ${item.color}`}>{item.icon}</span>
          </div>
        ))}
      </div>

      {error ? (
        <EmptyState
          icon="sync_problem"
          title="Findings unavailable"
          description={error}
          actionLabel="Retry"
          onAction={fetchFindings}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col gap-3">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_150px_150px_170px_150px] gap-3">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">search</span>
                <input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search CVE, title, asset, evidence, service..."
                  className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary"
                />
              </div>
              <select value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold">
                <option>All</option>
                <option>Critical</option>
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
                <option>Info</option>
              </select>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold">
                <option>All</option>
                <option>Open</option>
                <option>Solved</option>
              </select>
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold">
                <option>All</option>
                {categories.map(category => <option key={category}>{category}</option>)}
              </select>
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold">
                <option value="severity">Severity</option>
                <option value="newest">Newest</option>
                <option value="asset">Asset</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Showing {firstFindingIndex}-{lastFindingIndex} of {filteredFindings.length} matching findings
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {selectedIds.length > 0 && (
                  <>
                    <span className="text-xs font-black text-slate-500">{selectedIds.length} selected</span>
                    <button disabled={updating} onClick={() => bulkUpdateStatus('Solved')} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-black text-white disabled:opacity-60">
                      Mark Solved
                    </button>
                    <button disabled={updating} onClick={() => bulkUpdateStatus('Open')} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-black text-white disabled:opacity-60">
                      Reopen
                    </button>
                  </>
                )}
                <button type="button" onClick={clearFilters} className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-black text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700">
                  Clear Filters
                </button>
              </div>
            </div>
          </div>

          {findings.length === 0 ? (
            <EmptyState
              icon="verified_user"
              title="No findings recorded yet"
              description="Run a vulnerability scan or policy validation to populate the Findings Center."
              actionLabel="Run Scan"
              onAction={() => navigate('/scans')}
            />
          ) : filteredFindings.length === 0 ? (
            <EmptyState
              icon="filter_alt_off"
              title="No findings match these filters"
              description="Clear filters or try a broader search term."
              secondaryLabel="Clear Filters"
              onSecondary={clearFilters}
            />
          ) : (
            <>
              <div className="overflow-auto max-h-[720px]">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 w-10">
                        <input
                          type="checkbox"
                          checked={pageFindings.length > 0 && pageFindings.every(finding => selectedIds.includes(finding._id))}
                          onChange={(event) => {
                            const pageIds = pageFindings.map(finding => finding._id);
                            setSelectedIds(current => event.target.checked
                              ? Array.from(new Set([...current, ...pageIds]))
                              : current.filter(id => !pageIds.includes(id))
                            );
                          }}
                          className="rounded border-slate-300 text-primary focus:ring-primary"
                        />
                      </th>
                      <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-wider text-slate-400">Finding</th>
                      <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-wider text-slate-400">Asset</th>
                      <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-wider text-slate-400">Service</th>
                      <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-wider text-slate-400">Status</th>
                      <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-wider text-slate-400 text-right">Last Seen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pageFindings.map(finding => {
                      const device = finding.device_id || {};
                      return (
                        <tr key={finding._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-4 align-top">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(finding._id)}
                              onChange={() => toggleSelection(finding._id)}
                              className="rounded border-slate-300 text-primary focus:ring-primary"
                            />
                          </td>
                          <td className="px-4 py-4 align-top">
                            <button type="button" onClick={() => setSelectedFinding(finding)} className="text-left group">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${severityBadge(finding.severity_level)}`}>
                                  {finding.severity_level || 'Info'}
                                </span>
                                <span className="text-[10px] font-black text-slate-400 uppercase">{getCategory(finding)}</span>
                              </div>
                              <p className="font-black text-sm text-slate-900 dark:text-white group-hover:text-primary">
                                {finding.title || finding.cve_id || 'Untitled finding'}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 max-w-xl">
                                {finding.description || finding.evidence || 'No description recorded.'}
                              </p>
                            </button>
                          </td>
                          <td className="px-4 py-4 align-top">
                            <button type="button" disabled={!device._id} onClick={() => device._id && navigate(`/discovery/${device._id}`)} className="text-left disabled:cursor-default">
                              <p className="font-mono text-sm font-bold text-slate-700 dark:text-slate-300">{device.ip_address || 'Unassigned'}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{device.hostname || device.operating_system || 'No asset metadata'}</p>
                            </button>
                          </td>
                          <td className="px-4 py-4 align-top">
                            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{finding.service_name || 'Unknown'}</p>
                            <p className="text-xs text-slate-500">{finding.port ? `${finding.port}/${finding.protocol || 'tcp'}` : 'No port'}</p>
                          </td>
                          <td className="px-4 py-4 align-top">
                            <button
                              type="button"
                              disabled={updating}
                              onClick={() => updateFindingStatus(finding._id, normalizeStatus(finding.status) === 'Solved' ? 'Open' : 'Solved')}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-black ${statusBadge(finding.status)} disabled:opacity-60`}
                            >
                              <span className="material-symbols-outlined text-[14px]">{normalizeStatus(finding.status) === 'Solved' ? 'task_alt' : 'radio_button_unchecked'}</span>
                              {normalizeStatus(finding.status)}
                            </button>
                          </td>
                          <td className="px-4 py-4 align-top text-right">
                            <p className="text-xs font-bold text-slate-500">{formatDate(finding.last_seen || finding.detected_at)}</p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {pageCount > 1 && (
                <div className="border-t border-slate-200 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    Page {activePage} of {pageCount}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      disabled={activePage === 1}
                      onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
                      className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label="Previous findings page"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                    </button>
                    {paginationPages.map(page => (
                      typeof page === 'number' ? (
                        <button
                          key={page}
                          type="button"
                          onClick={() => setCurrentPage(page)}
                          className={`size-9 rounded-lg text-xs font-black ${
                            page === activePage
                              ? 'bg-primary text-white'
                              : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                          aria-current={page === activePage ? 'page' : undefined}
                        >
                          {page}
                        </button>
                      ) : (
                        <span key={page} className="px-2 text-xs font-black text-slate-400">...</span>
                      )
                    ))}
                    <button
                      type="button"
                      disabled={activePage === pageCount}
                      onClick={() => setCurrentPage(page => Math.min(pageCount, page + 1))}
                      className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
                      aria-label="Next findings page"
                    >
                      <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {selectedFinding && (
        <FindingDetailPanel
          finding={selectedFinding}
          onClose={() => setSelectedFinding(null)}
          onStatusChange={updateFindingStatus}
        />
      )}
    </div>
  );
};

export default FindingsCenter;
