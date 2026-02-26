import React from 'react';

const PolicyTable = ({ policies, onDeletePolicy }) => {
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

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
        <h2 className="text-slate-900 dark:text-white text-lg font-bold">Existing Policies</h2>
        <button className="text-slate-500 hover:text-primary transition-colors" aria-label="Filter">
          <span className="material-symbols-outlined">filter_list</span>
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/50">
            <tr>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">ID</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Port</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Protocol</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Last Modified</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {policies.map((policy) => (
              <tr key={policy.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                <td className="px-6 py-4 text-sm font-medium text-slate-400">{policy.id}</td>
                <td className="px-6 py-4 text-sm font-bold text-slate-900 dark:text-white">{policy.port}</td>
                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">{policy.protocol}</td>
                <td className="px-6 py-4">{getStatusBadge(policy.status)}</td>
                <td className="px-6 py-4 text-sm text-slate-500">{policy.lastModified}</td>
                <td className="px-6 py-4 text-right">
                  <div className="flex justify-end gap-2">
                    <button className="p-2 text-slate-400 hover:text-primary transition-colors" aria-label="Edit">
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
          </tbody>
        </table>
      </div>
      <div className="p-6 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
        <span className="text-sm text-slate-500">Showing {policies.length} of 24 active policies</span>
        <div className="flex gap-2">
          <button className="px-3 py-1 text-sm font-bold rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600">
            Previous
          </button>
          <button className="px-3 py-1 text-sm font-bold rounded bg-primary text-white">1</button>
          <button className="px-3 py-1 text-sm font-bold rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600">
            2
          </button>
          <button className="px-3 py-1 text-sm font-bold rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600">
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

export default PolicyTable;
