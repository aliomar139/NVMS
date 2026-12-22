import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { fileSize } from '../components/reports/Evidence';
import Sheet, { RULED } from '../components/reports/Sheet';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { FIELD, ICON_BUTTON, PRIMARY, SEGMENT, SEGMENT_OFF, SEGMENT_ON, SURFACE } from '../components/ui/controls';
import { clock, longDate, monthShort, shortDate } from '../utils/dates';

const BATCH = 30;
const monthTitle = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const firstLine = (report) => (report.activityLog || '').split('\n').map((line) => line.replace(/^[-\s]+/, '').trim()).filter(Boolean).slice(0, 2).join('. ') || 'Empty report';
const slips = (report) => {
  const scans = report.linkedScans?.length || 0;
  const files = report.attachments?.length || 0;
  return [scans && `${scans} ${scans === 1 ? 'scan' : 'scans'}`, files && `${files} ${files === 1 ? 'file' : 'files'}`].filter(Boolean).join(', ');
};
const SLIP = 'flex min-h-12 items-center gap-3 rounded-sm border border-slate-300 px-4 py-2 text-sm transition-colors hover:border-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-slate-500 dark:hover:bg-slate-800';

const Page = ({ report }) => (
  <Sheet
    key={report._id}
    aria-label={`Report by ${report.officerName}`}
    heading={(
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{longDate(report.shiftDateTime)}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Shift at {clock(report.shiftDateTime)}, signed by {report.officerName}</p>
        </div>
        {report.review && <p className="rounded-sm border-2 border-primary px-3 py-1 text-sm font-semibold text-primary">For review</p>}
      </div>
    )}
    footer={(report.linkedScans?.length > 0 || report.attachments?.length > 0 || report.linkedAlerts?.length > 0) && (
      <>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Evidence</h3>
        <ul className="mt-3 grid gap-2">
          {(report.linkedScans || []).map((scan, index) => {
            // Older reports can hold a bare id instead of the scan.
            const full = scan && typeof scan === 'object';
            const id = full ? scan._id : scan;
            return (
              <li key={id || index}>
                <Link to={`/scans-history?scan=${id}`} className={SLIP}>
                  <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-slate-600 dark:text-slate-300">analytics</span>
                  <span className="min-w-0 flex-1"><span className="font-medium text-slate-900 dark:text-white">{full ? scan.scan_type || 'Scan' : 'Linked scan'}</span>{full && <span className="ml-2 break-all font-mono text-slate-600 dark:text-slate-300">{scan.target}</span>}</span>
                  {full && scan.started_at && <span className="text-slate-600 dark:text-slate-300">{shortDate(scan.started_at)}</span>}
                </Link>
              </li>
            );
          })}
          {(report.attachments || []).map((file, index) => (
            <li key={`${file.filename}-${index}`}>
              <a href={`data:${file.mimetype || 'application/octet-stream'};base64,${file.dataBase64}`} download={file.filename} className={SLIP}>
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-slate-600 dark:text-slate-300">attach_file</span>
                <span className="min-w-0 flex-1 break-all font-medium text-slate-900 dark:text-white">{file.filename}<span className="sr-only"> (download)</span></span>
                <span className="text-slate-600 dark:text-slate-300">{fileSize(file.size)}</span>
              </a>
            </li>
          ))}
        </ul>
        {report.linkedAlerts?.length > 0 && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{report.linkedAlerts.length} {report.linkedAlerts.length === 1 ? 'alert' : 'alerts'} mentioned.</p>}
      </>
    )}
  >
    <p className={`${RULED} min-h-[16rem] whitespace-pre-wrap break-words text-slate-900 dark:text-white`}>{report.activityLog || 'Nothing was written.'}</p>
  </Sheet>
);

const ShiftReportsHistory = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const openId = params.get('report');
  const [reports, setReports] = useState([]);
  const [state, setState] = useState('loading');
  const [query, setQuery] = useState('');
  const [onlyReview, setOnlyReview] = useState(false);
  const [limit, setLimit] = useState(BATCH);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const response = await fetch('http://localhost:5000/api/data/reports');
      if (!response.ok) throw new Error('reports');
      setReports((await response.json()).sort((a, b) => new Date(b.shiftDateTime) - new Date(a.shiftDateTime)));
      setState('ready');
    } catch {
      setState('failed');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const waiting = reports.filter(({ review }) => review).length;
  const needle = query.trim().toLowerCase();
  const listed = useMemo(() => reports.filter((report) => (!onlyReview || report.review)
    && (!needle || `${report.officerName} ${report.activityLog} ${longDate(report.shiftDateTime)}`.toLowerCase().includes(needle))), [reports, onlyReview, needle]);
  const found = listed.findIndex(({ _id }) => _id === openId);
  const index = Math.max(0, found);
  const current = listed[index];
  const shown = listed.slice(0, Math.max(limit, index + 1));
  const turn = (to) => setParams({ report: listed[to]._id }, { replace: true });

  let month = '';
  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Reports history" description={state === 'ready' && reports.length ? `${reports.length} ${reports.length === 1 ? 'report' : 'reports'} on file. ${waiting ? `${waiting} marked for review.` : 'None marked for review.'}` : 'Every shift report that was submitted.'}>
        <Link to="/reports" className={PRIMARY}>Write a report</Link>
      </PageHeader>

      {state === 'loading' && <div role="status" aria-label="Loading reports" className="grid gap-8 lg:grid-cols-[20rem_minmax(0,1fr)]"><div className="h-80 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/70" /><div className="hidden h-[32rem] animate-pulse rounded-sm bg-slate-200/70 dark:bg-slate-800/70 lg:block" /></div>}
      {state === 'failed' && <div role="alert" className={SURFACE}><EmptyState icon="sync_problem" title="Reports could not be loaded" description="Check that the server is running, then try again." actionLabel="Try again" onAction={load} /></div>}
      {state === 'ready' && !reports.length && <div className={SURFACE}><EmptyState icon="description" title="No reports yet" description="Submitted shift reports are kept here, one page per shift." actionLabel="Write the first one" onAction={() => navigate('/reports')} /></div>}

      {state === 'ready' && reports.length > 0 && (
        <div className="grid items-start gap-8 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <nav aria-label="Reports" className={`min-w-0 lg:sticky lg:top-6 ${openId ? 'hidden lg:block' : ''}`}>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search reports" placeholder="Name, date or words" className={FIELD} />
            <div role="group" aria-label="Which reports" className="mt-2 flex rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
              {[[false, 'All', reports.length], [true, 'For review', waiting]].map(([value, label, count]) => <button key={label} type="button" aria-pressed={onlyReview === value} onClick={() => setOnlyReview(value)} className={`${SEGMENT} flex-1 ${onlyReview === value ? SEGMENT_ON : SEGMENT_OFF}`}>{label} <span className="tabular-nums">{count}</span></button>)}
            </div>
            <div data-lenis-prevent className="mt-3 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
              {shown.map((report) => {
                const title = monthTitle.format(new Date(report.shiftDateTime));
                const newMonth = title !== month;
                month = title;
                const on = report === current;
                return (
                  <React.Fragment key={report._id}>
                    {newMonth && <h2 className="px-3 pb-1.5 pt-4 text-sm font-medium text-slate-600 dark:text-slate-300">{title}</h2>}
                    <Link to={`?report=${report._id}`} aria-current={on ? 'page' : undefined} className={`flex gap-4 rounded-lg px-3 py-3 transition-colors ${on ? 'lg:bg-white lg:shadow-sm lg:dark:bg-slate-800' : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/60'}`}>
                      <span className="w-9 shrink-0 text-center"><span className="block text-xl font-semibold leading-6 tabular-nums text-slate-900 dark:text-white">{new Date(report.shiftDateTime).getDate()}</span><span className="block text-xs text-slate-600 dark:text-slate-300">{monthShort(report.shiftDateTime)}</span></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{report.officerName}</span>
                        <span className="block truncate text-sm text-slate-600 dark:text-slate-300">{firstLine(report)}</span>
                        {(report.review || slips(report)) && <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-300">{report.review && <span className="font-medium text-primary">For review</span>}{report.review && slips(report) ? ', ' : ''}{slips(report)}</span>}
                      </span>
                    </Link>
                  </React.Fragment>
                );
              })}
              {!listed.length && <p className="px-3 py-8 text-center text-sm text-slate-600 dark:text-slate-300">No report matches.</p>}
              {listed.length > shown.length && <button type="button" onClick={() => setLimit(limit + BATCH)} className="mt-2 min-h-11 w-full rounded-lg text-sm font-medium text-primary hover:bg-primary/10">Show older reports</button>}
            </div>
          </nav>

          {current && (
            <div className={`min-w-0 ${openId ? '' : 'hidden lg:block'}`}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <button type="button" onClick={() => setParams({})} className="min-h-10 text-sm font-medium text-primary lg:hidden">All reports</button>
                <p className="hidden text-sm tabular-nums text-slate-600 dark:text-slate-300 sm:block">{openId && found === -1 ? 'That report is not in this list. Showing the latest instead.' : `Page ${listed.length - index} of ${listed.length}`}</p>
                <div className="flex">
                  <button type="button" aria-label="Older report" title="Older report" disabled={index >= listed.length - 1} onClick={() => turn(index + 1)} className={ICON_BUTTON}><span className="material-symbols-outlined">chevron_left</span></button>
                  <button type="button" aria-label="Newer report" title="Newer report" disabled={index === 0} onClick={() => turn(index - 1)} className={ICON_BUTTON}><span className="material-symbols-outlined">chevron_right</span></button>
                </div>
              </div>
              {/* the rest of the pile shows under the current page */}
              <div className="relative">
                {index < listed.length - 1 && <span aria-hidden="true" className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-sm border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900" />}
                <Page report={current} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ShiftReportsHistory;
