import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';

const ShiftReportsHistory = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchReports = async () => {
      try {
        const response = await fetch('http://localhost:5000/api/data/reports');
        if (response.ok) {
          const data = await response.json();
          setReports(data);
        } else {
          console.error('Failed to fetch reports');
        }
      } catch (error) {
        console.error('Error fetching reports:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchReports();
  }, []);

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-slate-900 dark:text-slate-100 text-3xl font-black leading-tight tracking-tight">
            Shift Report History
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-2">
            View all past shift logs and supervisor review statuses.
          </p>
        </div>
        <button
          onClick={() => navigate('/shift-reports')}
          className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-all shadow-lg shadow-primary/20"
        >
          <span className="material-symbols-outlined">add</span>
          New Report
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-20">
          <span className="material-symbols-outlined animate-spin text-4xl text-primary">autorenew</span>
        </div>
      ) : reports.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-20 bg-white dark:bg-slate-900/20 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
          <EmptyState
            icon="description"
            title="No shift reports yet"
            description="Submit the first report to start building the operations history."
            actionLabel="Submit Report"
            onAction={() => navigate('/reports')}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {reports.map((report) => (
            <div
              key={report._id}
              className="bg-white dark:bg-slate-900/20 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-primary/30 transition-all group"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-primary">
                    <span className="material-symbols-outlined">person</span>
                  </div>
                  <div>
                    <h3 className="text-slate-900 dark:text-slate-100 font-bold group-hover:text-primary transition-colors">
                      {report.officerName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-500 font-medium uppercase tracking-wider">
                      {formatDate(report.shiftDateTime)}
                    </p>
                  </div>
                </div>
                {report.review && (
                  <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-tight border border-amber-200 dark:border-amber-800">
                    <span className="material-symbols-outlined text-[14px]">visibility</span>
                    Needs Review
                  </span>
                )}
              </div>
              
              <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl text-sm text-slate-700 dark:text-slate-300 leading-relaxed mb-4 whitespace-pre-wrap line-clamp-3">
                {report.activityLog}
              </div>

              <div className="flex items-center gap-6 text-xs text-slate-400 font-medium border-t border-slate-100 dark:border-slate-800/50 pt-4">
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px]">analytics</span>
                  {report.linkedScans?.length || 0} Scans Linked
                </span>
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px]">priority_high</span>
                  {report.linkedAlerts?.length || 0} Alerts Mentioned
                </span>
                <button className="ml-auto text-primary hover:underline font-bold">
                  View Full Report
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ShiftReportsHistory;
