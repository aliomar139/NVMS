import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import PolicyForm from '../components/policies/PolicyForm';
import EmptyState from '../components/ui/EmptyState';
const { canManagePolicies } = require('../shared/rbac');

const PAGE_SIZE = 10;
const POLICY_SEARCH_STORAGE_KEY = 'policy_management_search';

// Render the audit stamp as "Action · Mon D, YYYY, h:mm AM" (e.g. "Modified · Jul 8, 2026, 2:30 PM").
// Falls back to any legacy free-text string for records saved before timestamps were tracked.
const formatLastModified = (policy) => {
  const action = policy.last_action;
  const ts = policy.last_modified_at;
  if (ts) {
    const date = new Date(ts);
    if (!isNaN(date.getTime())) {
      const formatted = new Intl.DateTimeFormat('en-US', {
        month: 'short', day: 'numeric', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }).format(date);
      return `${action || 'Modified'} · ${formatted}`;
    }
  }
  return policy.last_modified || '—';
};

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

const PolicyManagement = () => {
  const [policies, setPolicies] = useState([]);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [policyToDelete, setPolicyToDelete] = useState(null);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState(localStorage.getItem(POLICY_SEARCH_STORAGE_KEY) || '');
  const [currentPage, setCurrentPage] = useState(1);
  const formRef = useRef(null);
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const canEditPolicies = canManagePolicies(user);

  const handleEditClick = (policy) => {
    setEditingPolicy(policy);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const [errorMessage, setErrorMessage] = useState(null);

  const fetchPolicies = () => {
    fetch('http://localhost:5000/api/data/policies')
      .then(res => res.json())
      .then(data => {
        setPolicies(data.map(p => ({
          id: p._id,
          policyId: p.policy_id,
          port: p.port,
          protocol: p.protocol,
          status: p.status,
          violation_risk_level: p.violation_risk_level || 'High',
          lastModified: formatLastModified(p),
          fromDb: true
        })));
      })
      .catch(console.error);
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  const handleAddPolicy = async (newPolicyData) => {
    setErrorMessage(null);

    try {
      // policy_id is assigned by the backend (sequential, collision-free).
      const res = await fetch('http://localhost:5000/api/data/policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          port: newPolicyData.port,
          protocol: newPolicyData.protocol,
          status: newPolicyData.status,
          violation_risk_level: newPolicyData.violation_risk_level || 'High'
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        setErrorMessage(errorData.error || 'Failed to add policy');
        return false;
      }

      fetchPolicies();
      return true;
    } catch (error) {
      console.error(error);
      setErrorMessage('Network error');
      return false;
    }
  };

  const handleUpdatePolicy = async (id, updatedData) => {
    setErrorMessage(null);
    try {
      const res = await fetch(`http://localhost:5000/api/data/policies/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          port: updatedData.port,
          protocol: updatedData.protocol,
          status: updatedData.status,
          violation_risk_level: updatedData.violation_risk_level || 'High'
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        setErrorMessage(errorData.error || 'Failed to update policy');
        return false;
      }

      setEditingPolicy(null);
      fetchPolicies();
      return true;
    } catch (error) {
      console.error(error);
      setErrorMessage('Network error');
      return false;
    }
  };

  const confirmDeletePolicy = () => {
    if(!policyToDelete) return;

    fetch(`http://localhost:5000/api/data/policies/${policyToDelete.id}`, {
      method: 'DELETE'
    })
    .then(res => {
      if(res.ok) {
        setPolicyToDelete(null);
        fetchPolicies();
      }
    })
    .catch(console.error);
  };

  const handleDeleteAllPolicies = async () => {
    setIsDeletingAll(true);
    try {
      const res = await fetch('http://localhost:5000/api/data/policies', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete all policies');
      setPolicies([]);
      setShowDeleteAllModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeletingAll(false);
    }
  };

  // Persist search query
  useEffect(() => {
    localStorage.setItem(POLICY_SEARCH_STORAGE_KEY, searchQuery);
  }, [searchQuery]);

  // Deep-link scroll/highlight to a specific policy row via location hash
  useEffect(() => {
    if (location.hash && policies.length > 0) {
      const targetId = location.hash.replace('#', '');
      const el = document.getElementById(targetId);
      if (el) {
        setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('bg-indigo-50', 'dark:bg-indigo-900/30', 'transition-all', 'duration-500');
          setTimeout(() => {
            if (el) el.classList.remove('bg-indigo-50', 'dark:bg-indigo-900/30', 'transition-all', 'duration-500');
          }, 3000);
        }, 100);
      }
    }
  }, [location.hash, policies]);

  const getStatusBadge = (status) => {
    const statusClasses = {
      'Allowed': 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
      'Closed': 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
      'Allowed (VPN Only)': 'bg-primary/10 text-primary'
    };
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusClasses[status] || statusClasses['Allowed']}`}>
        {status}
      </span>
    );
  };

  const getRiskBadge = (risk) => {
    const classes = {
      'Critical': 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
      'High':     'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400',
      'Medium':   'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-500',
      'Low':      'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
    };
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${classes[risk] || classes['High']}`}>
        {risk || 'High'}
      </span>
    );
  };

  const filteredPolicies = policies.filter(policy =>
    policy.policyId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    policy.port?.toString().includes(searchQuery) ||
    policy.protocol?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalPages = Math.max(1, Math.ceil(filteredPolicies.length / PAGE_SIZE));
  const pageItems = filteredPolicies.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageStart = filteredPolicies.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, filteredPolicies.length);

  useEffect(() => { setCurrentPage(1); }, [searchQuery]);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  return (
    <div className="space-y-8 animate-fade-in relative pb-10">
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 mb-2">
            <span>Settings</span>
            <span>/</span>
            <span className="text-slate-900 dark:text-white font-medium">Policy Management</span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
            Policy Management
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm max-w-2xl leading-relaxed mt-2">
            {canEditPolicies
              ? 'Configure enterprise-grade network access rules and port security protocols.'
              : 'Review the network access rules and port security protocols that apply to your environment.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border ${canEditPolicies ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800/50' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}>
            <span className="material-symbols-outlined text-[18px]">{canEditPolicies ? 'lock_open' : 'visibility'}</span>
            <span className="text-xs font-semibold uppercase tracking-wider">{canEditPolicies ? 'Admin Controls' : 'Read Only'}</span>
          </div>
          {canEditPolicies && (
            <button
              onClick={() => setShowDeleteAllModal(true)}
              disabled={policies.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm shadow-red-500/25"
            >
              <span className="material-symbols-outlined text-[18px]">delete_sweep</span>
              Delete All Policies
            </button>
          )}
        </div>
      </div>

      {canEditPolicies && (
        <section className="space-y-4">
          <SectionLabel>Define Policy</SectionLabel>
          <div ref={formRef}>
            {errorMessage && (
              <div className="mb-4 p-4 rounded-xl bg-red-500/10 border border-red-200 dark:border-red-800/50 text-red-600 dark:text-red-400 flex items-center gap-3 animate-fade-in shadow-sm">
                <span className="material-symbols-outlined shrink-0 text-xl">error</span>
                <p className="text-sm font-semibold">{errorMessage}</p>
              </div>
            )}
            <PolicyForm
              onAddPolicy={handleAddPolicy}
              onUpdatePolicy={handleUpdatePolicy}
              editingPolicy={editingPolicy}
              onCancelEdit={() => {
                setEditingPolicy(null);
                setErrorMessage(null);
              }}
            />
          </div>
        </section>
      )}

      <section className="space-y-4">
        <SectionLabel>Existing Policies</SectionLabel>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <h2 className="text-slate-900 dark:text-white text-lg font-bold">Active Policies</h2>
            <div className="relative w-full sm:w-64">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg pointer-events-none">search</span>
              <input
                type="text"
                placeholder="Search by ID, Port, or Protocol..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm h-10 pl-10 pr-3 focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none transition-shadow"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left whitespace-nowrap">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">ID</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Port</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Protocol</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Violation Risk</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Last Modified</th>
                  {canEditPolicies && <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                {pageItems.map((policy) => (
                  <tr id={`policy-${(policy.policyId || '').replace('#', '')}`} key={policy.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className={`px-4 py-3 text-sm font-medium text-slate-400 ${policy.fromDb ? 'underline decoration-primary' : ''}`}>
                      {policy.policyId}
                    </td>
                    <td className={`px-4 py-3 text-sm font-bold text-slate-900 dark:text-white tabular-nums ${policy.fromDb ? 'underline decoration-primary underline-offset-2' : ''}`}>
                      {policy.port}
                    </td>
                    <td className={`px-4 py-3 text-sm text-slate-600 dark:text-slate-400 ${policy.fromDb ? 'underline decoration-primary' : ''}`}>
                      {policy.protocol}
                    </td>
                    <td className="px-4 py-3">{getStatusBadge(policy.status)}</td>
                    <td className="px-4 py-3">{getRiskBadge(policy.violation_risk_level)}</td>
                    <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400 tabular-nums">{policy.lastModified}</td>
                    {canEditPolicies && (
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => handleEditClick(policy)}
                            className="p-2 text-slate-400 hover:text-amber-500 transition-colors"
                            aria-label="Edit"
                          >
                            <span className="material-symbols-outlined text-lg">edit</span>
                          </button>
                          <button
                            onClick={() => setPolicyToDelete(policy)}
                            className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                            aria-label="Delete"
                          >
                            <span className="material-symbols-outlined text-lg">delete</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {filteredPolicies.length === 0 && (
                  <tr>
                    <td colSpan={canEditPolicies ? 7 : 6}>
                      <EmptyState
                        icon={policies.length === 0 ? 'rule' : 'manage_search'}
                        title={policies.length === 0 ? 'No active policies yet' : 'No policies match this search'}
                        description={policies.length === 0 ? (canEditPolicies ? 'Use the policy form above to define the first network access rule.' : 'No policies have been defined yet.') : 'Try searching by policy ID, port, or protocol.'}
                        secondaryLabel={policies.length > 0 ? 'Clear Search' : undefined}
                        onSecondary={policies.length > 0 ? () => setSearchQuery('') : undefined}
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filteredPolicies.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{filteredPolicies.length}</span> policies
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
        </div>
      </section>

      {policyToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="size-16 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 mb-2">
                <span className="material-symbols-outlined text-3xl">warning</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Confirm Deletion</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Are you sure you want to permanently delete policy <strong className="text-slate-900 dark:text-white">{policyToDelete.policyId}</strong> (Port {policyToDelete.port})? This action cannot be undone.
              </p>

              <div className="flex gap-3 w-full mt-4">
                <button
                  onClick={() => setPolicyToDelete(null)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDeletePolicy}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-red-500 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-red-600 transition-colors shadow-sm shadow-red-500/25"
                >
                  Yes, Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Policies Modal */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="size-16 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 mb-2">
                <span className="material-symbols-outlined text-3xl">delete_forever</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Delete All Policies?</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                This will permanently remove <strong className="text-slate-900 dark:text-white">all {policies.length} policies</strong> and their associated policy-violation alerts from the database. This action <strong className="text-red-500">cannot be undone</strong>.
              </p>

              <div className="flex gap-3 w-full mt-4">
                <button
                  onClick={() => setShowDeleteAllModal(false)}
                  disabled={isDeletingAll}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteAllPolicies}
                  disabled={isDeletingAll}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-red-500 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-red-600 transition-colors shadow-sm shadow-red-500/25 disabled:opacity-50"
                >
                  {isDeletingAll ? (
                    <><span className="material-symbols-outlined text-[16px] animate-spin">autorenew</span> Deleting...</>
                  ) : (
                    'Yes, Delete All'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

export default PolicyManagement;
