import React, { useState, useEffect } from 'react';

const ScansHistory = () => {
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
        console.log('[DEBUG] Scans raw data:', data);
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

      // Clear the local state
      setScans([]);
    } catch (err) {
      alert(`Error deleting scans: ${err.message}`);
    }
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-slate-200 dark:border-slate-700 border-t-primary rounded-full animate-spin"></div>
          <span className="text-slate-500 font-medium">Loading scans history...</span>
        </div>
      </div>
    );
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
    <div className="flex flex-col gap-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-slate-900 dark:text-slate-100 text-3xl font-black tracking-tight">
            Scans History
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-base">
            Review the results and status of all previous vulnerability and discovery scans.
          </p>
        </div>

        {scans.length > 0 && (
          <button
            onClick={handleDeleteAll}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20 border border-red-200 dark:border-red-500/20 rounded-lg font-semibold transition-all duration-200 ease-in-out text-sm"
          >
            <span className="material-symbols-outlined text-lg">delete_sweep</span>
            Delete All History
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                <th className="py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Type / Profile</th>
                <th className="py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Target</th>
                <th className="py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Initiated By</th>
                <th className="py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                <th className="py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Data</th>
                <th className="py-4 px-6 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Timing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
              {scans.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <div className="flex flex-col items-center gap-3">
                      <span className="material-symbols-outlined text-4xl text-slate-300 dark:text-slate-600">history</span>
                      <p>No scans found in the history.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                scans.map((scan) => (
                  <tr key={scan._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                    <td className="py-4 px-6">
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{scan.scan_type}</span>
                        <span className="text-xs text-slate-500 bg-slate-100 dark:bg-slate-700 w-fit px-2 py-0.5 rounded-md">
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
                        <span className="text-sm text-slate-400 italic">Unknown User</span>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(scan.status)}`}>
                        {scan.status === 'Running' && <div className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"></div>}
                        {scan.status}
                      </span>
                      {scan.status === 'Running' && (
                        <div className="mt-2 text-xs text-slate-500 font-medium">
                          Progress: {scan.progress}%
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex flex-col gap-1">
                        <span className="text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1">
                          <span className="material-symbols-outlined text-sm">devices</span>
                          {scan.devices?.length || 0} Devices Found
                        </span>
                        {scan.result_summary && scan.result_summary !== "Pending..." && (
                          <span className="text-xs text-slate-500 line-clamp-2 max-w-xs" title={scan.result_summary}>
                            {scan.result_summary}
                          </span>
                        )}
                        {scan.error_message && (
                          <span className="text-xs text-red-500 line-clamp-2 max-w-xs" title={scan.error_message}>
                            Error: {scan.error_message}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex flex-col gap-1 text-xs text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-xs">play_circle</span>
                          {formatDate(scan.started_at)}
                        </div>
                        {scan.ended_at && (
                          <div className="flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-xs">stop_circle</span>
                            {formatDate(scan.ended_at)}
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
      </div>
    </div>
  );
};

export default ScansHistory;
