import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import EmptyState from '../ui/EmptyState';

const POLICY_SEARCH_STORAGE_KEY = 'policy_management_search';

const PolicyTable = ({ policies, onEditPolicy, onDeletePolicy }) => {
  const [searchQuery, setSearchQuery] = useState(localStorage.getItem(POLICY_SEARCH_STORAGE_KEY) || '');
  const location = useLocation();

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

  useEffect(() => {
    localStorage.setItem(POLICY_SEARCH_STORAGE_KEY, searchQuery);
  }, [searchQuery]);

  const getStatusBadge = (status) => {
    const statusClasses = {
      'Allowed': 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
      'Closed': 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
      'Allowed (VPN Only)': 'bg-primary/10 text-primary'
    };
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${statusClasses[status] || statusClasses['Allowed']}`}>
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
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${classes[risk] || classes['High']}`}>
        {risk || 'High'}
      </span>
    );
  };

  const filteredPolicies = policies.filter(policy => 
    policy.policyId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    policy.port?.toString().includes(searchQuery) ||
    policy.protocol?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <h2 className="text-slate-900 dark:text-white text-lg font-bold">Existing Policies</h2>
        <div className="relative w-full sm:w-64">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">search</span>
          <input 
            type="text" 
            placeholder="Search by ID, Port, or Protocol..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-slate-900 dark:text-white text-sm transition-shadow"
          />
        </div>
      </div>
      <div className="overflow-auto max-h-[400px] 2xl:max-h-[600px] relative">
        <table className="w-full text-left whitespace-nowrap">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50 dark:bg-slate-800/95 backdrop-blur shadow-[0_1px_0_var(--tw-shadow-color)] shadow-slate-200 dark:shadow-slate-700">ID</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50 dark:bg-slate-800/95 backdrop-blur shadow-[0_1px_0_var(--tw-shadow-color)] shadow-slate-200 dark:shadow-slate-700">Port</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50 dark:bg-slate-800/95 backdrop-blur shadow-[0_1px_0_var(--tw-shadow-color)] shadow-slate-200 dark:shadow-slate-700">Protocol</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50 dark:bg-slate-800/95 backdrop-blur shadow-[0_1px_0_var(--tw-shadow-color)] shadow-slate-200 dark:shadow-slate-700">Status</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50 dark:bg-slate-800/95 backdrop-blur shadow-[0_1px_0_var(--tw-shadow-color)] shadow-slate-200 dark:shadow-slate-700">Violation Risk</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50 dark:bg-slate-800/95 backdrop-blur shadow-[0_1px_0_var(--tw-shadow-color)] shadow-slate-200 dark:shadow-slate-700">Last Modified</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right bg-slate-50 dark:bg-slate-800/95 backdrop-blur shadow-[0_1px_0_var(--tw-shadow-color)] shadow-slate-200 dark:shadow-slate-700">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredPolicies.map((policy) => (
              <tr id={`policy-${(policy.policyId || '').replace('#', '')}`} key={policy.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                <td className={`px-6 py-4 text-sm font-medium text-slate-400 ${policy.fromDb ? 'underline decoration-primary' : ''}`}>
                  {policy.policyId}
                </td>
                <td className={`px-6 py-4 text-sm font-bold text-slate-900 dark:text-white ${policy.fromDb ? 'underline decoration-primary underline-offset-2' : ''}`}>
                  {policy.port}
                </td>
                <td className={`px-6 py-4 text-sm text-slate-600 dark:text-slate-400 ${policy.fromDb ? 'underline decoration-primary' : ''}`}>
                  {policy.protocol}
                </td>
                <td className="px-6 py-4">{getStatusBadge(policy.status)}</td>
                <td className="px-6 py-4">{getRiskBadge(policy.violation_risk_level)}</td>
                <td className="px-6 py-4 text-sm text-slate-500">{policy.lastModified}</td>
                <td className="px-6 py-4 text-right">
                  <div className="flex justify-end gap-2">
                    <button 
                      onClick={() => onEditPolicy(policy)}
                      className="p-2 text-slate-400 hover:text-amber-500 transition-colors" 
                      aria-label="Edit"
                    >
                      <span className="material-symbols-outlined text-lg">edit</span>
                    </button>
                    <button
                      onClick={() => onDeletePolicy(policy.id)}
                      className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                      aria-label="Delete"
                    >
                      <span className="material-symbols-outlined text-lg">delete</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filteredPolicies.length === 0 && (
              <tr>
                 <td colSpan="7">
                   <EmptyState
                     icon={policies.length === 0 ? 'rule' : 'manage_search'}
                     title={policies.length === 0 ? 'No active policies yet' : 'No policies match this search'}
                     description={policies.length === 0 ? 'Use the policy form above to define the first network access rule.' : 'Try searching by policy ID, port, or protocol.'}
                     secondaryLabel={policies.length > 0 ? 'Clear Search' : undefined}
                     onSecondary={policies.length > 0 ? () => setSearchQuery('') : undefined}
                   />
                 </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="p-6 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
        <span className="text-sm text-slate-500">Showing {filteredPolicies.length} active policies</span>
      </div>
    </div>
  );
};

export default PolicyTable;
