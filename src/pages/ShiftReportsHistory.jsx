import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';

const PAGE_SIZE = 10;

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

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

const ShiftReportsHistory = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedReport, setSelectedReport] = useState(null);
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

  const totalPages = Math.max(1, Math.ceil(reports.length / PAGE_SIZE));
  const pageItems = reports.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageStart = reports.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, reports.length);

  useEffect(() => { setCurrentPage(1); }, [reports]);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
            Shift Report History
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-2">
            View all past shift logs and supervisor review statuses.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => navigate('/shift-reports')}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25"
          >
            <span className="material-symbols-outlined text-[20px]">add</span>
            New Report
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-20">
          <span className="material-symbols-outlined animate-spin text-4xl text-primary">autorenew</span>
        </div>
      ) : reports.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-20 rounded-xl border border-dashed border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm">
          <EmptyState
            icon="description"
            title="No shift reports yet"
            description="Submit the first report to start building the operations history."
            actionLabel="Submit Report"
            onAction={() => navigate('/reports')}
          />
        </div>
      ) : (
        <section className="space-y-4">
          <SectionLabel>Submitted Reports</SectionLabel>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
            <div className="grid grid-cols-1 gap-4 p-5">
              {pageItems.map((report) => (
                <div
                  key={report._id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 p-6 hover:border-slate-300 dark:hover:border-slate-600 transition-colors group"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-4">
                      <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
                        <span className="material-symbols-outlined text-[22px]">person</span>
                      </div>
                      <div>
                        <h3 className="text-slate-900 dark:text-white font-bold group-hover:text-primary transition-colors">
                          {report.officerName}
                        </h3>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 tabular-nums">
                          {formatDate(report.shiftDateTime)}
                        </p>
                      </div>
                    </div>
                    {report.review && (
                      <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold uppercase tracking-tight border border-amber-200 dark:border-amber-800">
                        <span className="material-symbols-outlined text-[14px]">visibility</span>
                        Needs Review
                      </span>
                    )}
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl text-sm text-slate-700 dark:text-slate-300 leading-relaxed mb-4 whitespace-pre-wrap line-clamp-3">
                    {report.activityLog}
                  </div>

                  <div className="flex items-center gap-6 text-xs font-medium text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-800/50 pt-4">
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">analytics</span>
                      {report.linkedScans?.length || 0} Scans Linked
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined text-[16px]">priority_high</span>
                      {report.linkedAlerts?.length || 0} Alerts Mentioned
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedReport(report)}
                      className="ml-auto text-primary hover:underline font-semibold"
                    >
                      View Full Report
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {reports.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{reports.length}</span> reports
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
      )}

      {/* Full report modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedReport(null); }}
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700">
            <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
                  <span className="material-symbols-outlined text-[22px]">person</span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">{selectedReport.officerName}</h3>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 tabular-nums">
                    {formatDate(selectedReport.shiftDateTime)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="size-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {selectedReport.review && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold uppercase tracking-tight border border-amber-200 dark:border-amber-800">
                  <span className="material-symbols-outlined text-[14px]">visibility</span>
                  Needs Review
                </span>
              )}

              <section>
                <h4 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">Activity Log</h4>
                <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap border border-slate-200 dark:border-slate-800">
                  {selectedReport.activityLog || 'No activity log recorded.'}
                </div>
              </section>

              <section>
                <h4 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">
                  Linked Scans ({selectedReport.linkedScans?.length || 0})
                </h4>
                {selectedReport.linkedScans?.length > 0 ? (
                  <div className="space-y-2">
                    {selectedReport.linkedScans.map((scan, i) => {
                      // Populated scans arrive as objects; legacy reports may hold raw id strings.
                      const isObj = scan && typeof scan === 'object';
                      const scanId = isObj ? scan._id : scan;
                      return (
                        <button
                          key={scanId || i}
                          type="button"
                          onClick={() => navigate(`/scans-history?scan=${scanId}`)}
                          className="w-full text-left flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/50 p-3 hover:border-primary/40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors group"
                        >
                          <span className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-primary/10 text-primary">
                            <span className="material-symbols-outlined text-[20px]">analytics</span>
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-primary transition-colors">
                              {isObj ? (scan.scan_type || 'Scan') : 'Linked scan'}
                              {isObj && scan.target ? <span className="font-normal text-slate-500"> — {scan.target}</span> : null}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {isObj
                                ? `${scan.status || 'Unknown'}${scan.started_at ? ' · ' + formatDate(scan.started_at) : ''}`
                                : String(scanId)}
                            </p>
                          </div>
                          <span className="material-symbols-outlined text-[18px] text-slate-400 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0">arrow_forward</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400 italic">No scans linked to this report.</p>
                )}
              </section>

              {selectedReport.attachments?.length > 0 && (
                <section>
                  <h4 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">Attachments</h4>
                  <div className="space-y-2">
                    {selectedReport.attachments.map((file, i) => (
                      <a
                        key={i}
                        href={`data:${file.mimetype || 'application/octet-stream'};base64,${file.dataBase64}`}
                        download={file.filename}
                        className="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/50 p-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[20px] text-primary">attach_file</span>
                        <span className="flex-1 min-w-0 text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{file.filename}</span>
                        <span className="material-symbols-outlined text-[18px] text-slate-400">download</span>
                      </a>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShiftReportsHistory;
