import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';
import { PageSkeleton } from '../components/ui/Skeleton';
import BackLink from '../components/ui/BackLink';

const severityOrder = { Critical: 5, High: 4, Medium: 3, Low: 2, Info: 1, Informational: 1 };
const FINDINGS_PAGE_SIZE = 15;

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

// Which scanner produced the finding — inferred from the title prefix the
// backend writes (ZAP:, Nuclei:, ffuf:) or the policy-violation shape.
const getEngine = (finding) => {
  const title = (finding.title || '').toLowerCase();
  if (title.startsWith('zap:')) return 'ZAP';
  if (title.startsWith('ffuf:')) return 'ffuf';
  if (title.startsWith('nuclei:')) return 'Nuclei';
  if (title.includes('policy violation') || (finding.cve_id || '').toUpperCase().includes('POLICY')) return 'Policy';
  return 'Other';
};

// Classify a finding by vulnerability TYPE (independent of which engine found
// it), so nuclei / ZAP / ffuf / policy findings all map to meaningful,
// comparable categories rather than the tool's own name.
const getCategory = (finding) => {
  const text = `${finding.title || ''} ${finding.description || ''} ${finding.cve_id || ''} ${finding.evidence || ''}`.toLowerCase();
  const cve = (finding.cve_id || '').toUpperCase();

  if (finding.policy_id || text.includes('policy violation')) return 'Policy Violation';
  if (text.includes('xss') || text.includes('cross site') || text.includes('cross-site scripting')) return 'Cross-Site Scripting';
  if (text.includes('sqli') || text.includes('sql injection') || text.includes('injection') || text.includes('command exec') || text.includes(' rce') || text.includes('remote code')) return 'Injection';
  if (text.includes('csrf')) return 'CSRF';
  if ((text.includes('default') && (text.includes('login') || text.includes('cred') || text.includes('password'))) || text.includes('weak password') || text.includes('default-login')) return 'Default Credentials';
  if (text.includes('auth') || text.includes('login') || text.includes('session') || text.includes('jwt') || text.includes('unauthorized')) return 'Authentication';
  if (text.includes('csp') || text.includes('content security') || text.includes('header') || text.includes('cookie') || text.includes('hsts') || text.includes('clickjack')) return 'Headers & Cookies';
  if (text.includes('cors') || text.includes('misconfig') || text.includes('takeover') || text.includes('open redirect') || text.includes('ssrf')) return 'Misconfiguration';
  if (text.includes('exposure') || text.includes('exposed') || text.includes('disclosure') || text.includes('directory listing') || text.includes('.git') || text.includes('.env') || text.includes('backup') || text.includes('config file')) return 'Exposure';
  if (/CVE-\d{4}-\d+/.test(cve)) return 'CVE';
  if (text.includes('tech') || text.includes('detect') || text.includes('version') || text.includes('fingerprint') || text.includes('panel') || text.includes('login page')) return 'Technology';
  if (text.includes('content discovery') || (finding.title || '').toLowerCase().startsWith('ffuf:')) return 'Web Discovery';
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

// Lightweight section divider, matching the dashboard scannable-zone pattern.
const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const selectClass = 'rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 h-10 px-3 focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none cursor-pointer';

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
            <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase ${severityBadge(finding.severity_level)}`}>
              {finding.severity_level || 'Info'}
            </span>
            <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase border ${statusBadge(status)}`}>
              {status}
            </span>
            <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase bg-primary/10 text-primary">
              {getEngine(finding)}
            </span>
            <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-500">
              {getCategory(finding)}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white leading-tight">
            {finding.title || finding.cve_id || 'Untitled finding'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
            {device.hostname || device.ip_address || 'Unassigned asset'} {finding.port ? `· ${finding.port}/${finding.protocol || 'tcp'}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="size-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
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
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{item.label}</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 break-words">{item.value}</p>
            </div>
          ))}
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">Description</h3>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
            {finding.description || 'No description was captured for this finding.'}
          </p>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">Evidence</h3>
          <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 max-h-48 overflow-auto">
            {finding.evidence || 'No evidence payload was recorded.'}
          </pre>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">Remediation</h3>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
            {finding.remediation || 'No remediation guidance was recorded. Review the affected service and validate the scanner evidence.'}
          </p>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">Linked Context</h3>
          <div className="space-y-2">
            <button
              type="button"
              disabled={!device._id}
              onClick={() => device._id && navigate(`/discovery/${device._id}`)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Affected Asset</p>
              <p className="font-bold text-sm text-slate-900 dark:text-white">{device.hostname || device.ip_address || 'No linked asset'}</p>
            </button>
            <button
              type="button"
              onClick={() => navigate('/scans-history')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Source Scan</p>
              <p className="font-bold text-sm text-slate-900 dark:text-white">{scan.scan_type || 'Open scan history'}</p>
            </button>
          </div>
        </section>
      </div>

      <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex gap-3">
        <button
          type="button"
          onClick={() => onStatusChange(finding._id, nextStatus)}
          className={`flex-1 rounded-lg px-4 py-3 text-sm font-bold text-white transition-colors ${nextStatus === 'Solved' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`}
        >
          Mark {nextStatus}
        </button>
        <button
          type="button"
          onClick={() => navigate('/reports')}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
        >
          Create Report
        </button>
      </div>
    </aside>
  );
};

const FindingsCenter = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const listRef = useRef(null);
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const [findings, setFindings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [updating, setUpdating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('Open');
  const [engineFilter, setEngineFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  // Arriving from a dashboard posture tile: preset the matching filter and
  // scroll straight to the reported items.
  useEffect(() => {
    const { focusSeverity, focusCategory } = location.state || {};
    if (!focusSeverity && !focusCategory) return;
    if (focusSeverity) setSeverityFilter(focusSeverity);
    if (focusCategory) setCategoryFilter(focusCategory);
    setStatusFilter('Open');
    // Wait for the list to render, then bring it into view.
    const t = setTimeout(() => {
      listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 250);
    return () => clearTimeout(t);
  }, [location.state]);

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

  // Engines present in the data — drives the Engine filter options.
  const engines = useMemo(() => (
    Array.from(new Set(findings.map(getEngine))).sort()
  ), [findings]);

  // Categories are scoped to the currently-selected engine.
  const categories = useMemo(() => {
    const scoped = engineFilter === 'All' ? findings : findings.filter(f => getEngine(f) === engineFilter);
    return Array.from(new Set(scoped.map(getCategory))).sort();
  }, [findings, engineFilter]);

  // Changing engine resets the category, since its option set changes.
  useEffect(() => { setCategoryFilter('All'); }, [engineFilter]);

  const filteredFindings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return findings
      .filter(finding => {
        const severity = normalizeSeverity(finding.severity_level);
        const status = normalizeStatus(finding.status);
        const engine = getEngine(finding);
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
          && (engineFilter === 'All' || engine === engineFilter)
          && (categoryFilter === 'All' || category === categoryFilter)
          && (!query || text.includes(query));
      })
      // Always ordered by severity, most severe first.
      .sort((a, b) => (severityOrder[normalizeSeverity(b.severity_level)] || 0) - (severityOrder[normalizeSeverity(a.severity_level)] || 0));
  }, [findings, searchQuery, severityFilter, statusFilter, engineFilter, categoryFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, severityFilter, statusFilter, engineFilter, categoryFilter]);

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

  const deleteAllFindings = async () => {
    setIsDeletingAll(true);
    setError(null);
    try {
      const response = await fetch('http://localhost:5000/api/data/vulnerabilities', {
        method: 'DELETE'
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Failed to delete all findings');

      setFindings([]);
      setSelectedIds([]);
      setSelectedFinding(null);
      setCurrentPage(1);
      setShowDeleteAllModal(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsDeletingAll(false);
    }
  };

  const toggleSelection = (id) => {
    setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSeverityFilter('All');
    setStatusFilter('Open');
    setEngineFilter('All');
    setCategoryFilter('All');
  };

  if (loading) return <PageSkeleton rows={7} />;

  return (
    <div className="space-y-8 animate-fade-in">
      <BackLink />
      {/* ── page header ── */}
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
            Findings Center
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm max-w-2xl">
            Triage vulnerabilities, policy violations, affected assets, evidence, and remediation status from one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => setShowDeleteAllModal(true)}
              disabled={findings.length === 0}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">delete_sweep</span>
              <span className="hidden sm:inline">Delete All</span>
            </button>
          )}
          <button
            type="button"
            onClick={fetchFindings}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/scans')}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25"
          >
            <span className="material-symbols-outlined text-[18px]">security</span>
            Run Scan
          </button>
        </div>
      </div>

      {/* ── overview KPIs ── */}
      <section className="space-y-4">
        <SectionLabel>Overview</SectionLabel>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { label: 'Open Findings', value: summary.open, icon: 'bug_report', color: 'text-red-500', bg: 'bg-red-500/10' },
            { label: 'Critical Open', value: summary.critical, icon: 'priority_high', color: 'text-red-600', bg: 'bg-red-500/10' },
            { label: 'Solved', value: summary.solved, icon: 'task_alt', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
            { label: 'Total Recorded', value: summary.total, icon: 'inventory_2', color: 'text-primary', bg: 'bg-primary/10' }
          ].map(item => (
            <div key={item.label} className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 p-5 flex items-center gap-4 shadow-sm hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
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

      {/* ── findings table ── */}
      <section className="space-y-4">
        <SectionLabel>Findings</SectionLabel>

        {error ? (
          <EmptyState
            icon="sync_problem"
            title="Findings unavailable"
            description={error}
            actionLabel="Retry"
            onAction={fetchFindings}
          />
        ) : (
          <div ref={listRef} className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden scroll-mt-6">
            {/* Toolbar */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-700/60 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col gap-3">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_140px_140px_150px_150px] gap-3">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">search</span>
                  <input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search CVE, title, asset, evidence, service..."
                    className="w-full pl-10 pr-4 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                  />
                </div>
                <select value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)} className={selectClass} aria-label="Filter by severity">
                  <option value="All">Severity</option>
                  <option>Critical</option>
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                  <option>Info</option>
                </select>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={selectClass} aria-label="Filter by status">
                  <option value="All">Status</option>
                  <option>Open</option>
                  <option>Solved</option>
                </select>
                <select value={engineFilter} onChange={(event) => setEngineFilter(event.target.value)} className={selectClass} aria-label="Filter by scan engine">
                  <option value="All">Engine</option>
                  {engines.map(engine => <option key={engine}>{engine}</option>)}
                </select>
                <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className={selectClass} aria-label="Filter by category">
                  <option value="All">Category</option>
                  {categories.map(category => <option key={category}>{category}</option>)}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{firstFindingIndex}-{lastFindingIndex}</span> of{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{filteredFindings.length}</span> findings
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedIds.length > 0 && (
                    <>
                      <span className="text-xs font-semibold text-slate-500">{selectedIds.length} selected</span>
                      <button disabled={updating} onClick={() => bulkUpdateStatus('Solved')} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors">
                        Mark Solved
                      </button>
                      <button disabled={updating} onClick={() => bulkUpdateStatus('Open')} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors">
                        Reopen
                      </button>
                    </>
                  )}
                  <button type="button" onClick={clearFilters} className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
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
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr>
                        <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60 w-10">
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
                        <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60 text-xs font-semibold uppercase tracking-wider text-slate-400">Finding</th>
                        <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60 text-xs font-semibold uppercase tracking-wider text-slate-400">Asset</th>
                        <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60 text-xs font-semibold uppercase tracking-wider text-slate-400">Service</th>
                        <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60 text-xs font-semibold uppercase tracking-wider text-slate-400">Status</th>
                        <th className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60 text-xs font-semibold uppercase tracking-wider text-slate-400 text-right">Last Seen</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                      {pageFindings.map(finding => {
                        const device = finding.device_id || {};
                        return (
                          <tr key={finding._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="px-4 py-4 align-top">
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(finding._id)}
                                onChange={() => toggleSelection(finding._id)}
                                className="rounded border-slate-300 text-primary focus:ring-primary"
                              />
                            </td>
                            <td className="px-4 py-4 align-top">
                              <button type="button" onClick={() => setSelectedFinding(finding)} className="text-left group cursor-pointer">
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                  <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase ${severityBadge(finding.severity_level)}`}>
                                    {finding.severity_level || 'Info'}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-primary/10 text-primary">{getEngine(finding)}</span>
                                  <span className="text-[10px] font-semibold text-slate-400 uppercase">{getCategory(finding)}</span>
                                </div>
                                <p className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-primary transition-colors">
                                  {finding.title || finding.cve_id || 'Untitled finding'}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 max-w-xl">
                                  {finding.description || finding.evidence || 'No description recorded.'}
                                </p>
                              </button>
                            </td>
                            <td className="px-4 py-4 align-top">
                              <button type="button" disabled={!device._id} onClick={() => device._id && navigate(`/discovery/${device._id}`)} className="text-left disabled:cursor-default">
                                <p className="font-mono text-sm font-semibold text-slate-700 dark:text-slate-300">{device.ip_address || 'Unassigned'}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{device.hostname || device.operating_system || 'No asset metadata'}</p>
                              </button>
                            </td>
                            <td className="px-4 py-4 align-top">
                              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{finding.service_name || 'Unknown'}</p>
                              <p className="text-xs text-slate-500 tabular-nums">{finding.port ? `${finding.port}/${finding.protocol || 'tcp'}` : 'No port'}</p>
                            </td>
                            <td className="px-4 py-4 align-top">
                              <button
                                type="button"
                                disabled={updating}
                                onClick={() => updateFindingStatus(finding._id, normalizeStatus(finding.status) === 'Solved' ? 'Open' : 'Solved')}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusBadge(finding.status)} disabled:opacity-60 transition-opacity`}
                              >
                                <span className="material-symbols-outlined text-[14px]">{normalizeStatus(finding.status) === 'Solved' ? 'task_alt' : 'radio_button_unchecked'}</span>
                                {normalizeStatus(finding.status)}
                              </button>
                            </td>
                            <td className="px-4 py-4 align-top text-right">
                              <p className="text-xs font-medium text-slate-500 tabular-nums">{formatDate(finding.last_seen || finding.detected_at)}</p>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination footer */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Page <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{activePage}</span> of{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageCount}</span>
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={activePage === 1}
                      onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
                      className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      aria-label="Previous findings page"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                    </button>
                    {buildPageList(activePage, pageCount).map((page, i) =>
                      page === '…' ? (
                        <span key={`gap-${i}`} className="w-9 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
                      ) : (
                        <button
                          key={page}
                          type="button"
                          onClick={() => setCurrentPage(page)}
                          aria-current={page === activePage ? 'page' : undefined}
                          className={`h-9 min-w-9 px-2 rounded-lg text-sm font-semibold tabular-nums transition-colors ${
                            page === activePage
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
                      disabled={activePage === pageCount}
                      onClick={() => setCurrentPage(page => Math.min(pageCount, page + 1))}
                      className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      aria-label="Next findings page"
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {selectedFinding && (
        <FindingDetailPanel
          finding={selectedFinding}
          onClose={() => setSelectedFinding(null)}
          onStatusChange={updateFindingStatus}
        />
      )}

      {showDeleteAllModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-all-findings-title"
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 dark:border-slate-700"
          >
            <div className="flex flex-col items-center text-center gap-4">
              <div className="size-16 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 mb-2">
                <span className="material-symbols-outlined text-3xl">delete_forever</span>
              </div>
              <h2 id="delete-all-findings-title" className="text-xl font-bold text-slate-900 dark:text-white">
                Delete All Findings?
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                This will permanently remove <strong className="text-slate-900 dark:text-white">all {findings.length} findings</strong> from the database. Existing scans and devices will remain. This action <strong className="text-red-500">cannot be undone</strong>.
              </p>
              <div className="flex gap-3 w-full mt-4">
                <button
                  type="button"
                  onClick={() => setShowDeleteAllModal(false)}
                  disabled={isDeletingAll}
                  className="flex-1 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={deleteAllFindings}
                  disabled={isDeletingAll}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-red-500 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-red-600 shadow-sm shadow-red-500/25 disabled:opacity-50 transition-colors"
                >
                  {isDeletingAll && <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>}
                  {isDeletingAll ? 'Deleting...' : 'Delete All'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FindingsCenter;
