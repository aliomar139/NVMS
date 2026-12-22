import React, { useState } from 'react';
import SeverityMark from '../../ui/SeverityMark';
import { SECONDARY } from '../../ui/controls';
import { isOpenFinding, levelName, severityOf } from '../../lib/risk';
import { timeAgo } from '../../lib/timeAgo';

const BATCH = 12;

const Finding = ({ finding, onStatus, showDevice }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = isOpenFinding(finding);
  const level = severityOf(finding);
  const toggle = async () => {
    setBusy(true);
    try { await onStatus(finding._id, active ? 'Solved' : 'Open'); } finally { setBusy(false); }
  };
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:px-6">
        {active ? <SeverityMark severity={level} className="mt-[5px]" /> : <span className="material-symbols-outlined mt-px text-[18px] text-emerald-700 dark:text-emerald-400">check</span>}
        <span className="min-w-0 flex-1">
          <span className={`block text-sm font-medium ${active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400 line-through'}`}>{finding.title || finding.cve_id || 'Untitled finding'}</span>
          <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
            {active ? levelName(level) : 'Solved'}{showDevice && finding.device_id?.ip_address ? <> on <span className="font-mono">{finding.device_id.ip_address}</span></> : ''}{finding.cvss_score ? `, CVSS ${finding.cvss_score}` : ''}{finding.port ? <>, port <span className="font-mono">{finding.port}</span></> : ''}{finding.cve_id && finding.cve_id !== 'N/A' ? <>, <span className="font-mono">{finding.cve_id}</span></> : ''}
          </span>
        </span>
        <span className="material-symbols-outlined text-[18px] text-slate-500 dark:text-slate-400">{open ? 'expand_less' : 'expand_more'}</span>
      </button>
      {open && (
        <div className="space-y-4 px-5 pb-5 pl-12 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:px-6 sm:pl-[3.4rem]">
          <p className="max-w-prose whitespace-pre-line break-words">{finding.description || 'The scanner gave no description for this one.'}</p>
          {finding.evidence && <pre data-lenis-prevent className="max-h-48 overflow-auto rounded-lg bg-slate-100 dark:bg-slate-800 p-3 font-mono text-xs text-slate-800 dark:text-slate-100">{finding.evidence}</pre>}
          {finding.remediation && <div><h4 className="font-medium text-slate-900 dark:text-white">How to fix it</h4><p className="mt-1 max-w-prose whitespace-pre-line break-words">{finding.remediation}</p></div>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={SECONDARY} disabled={busy} onClick={toggle}>{busy ? 'Saving…' : active ? 'Mark as solved' : 'Open again'}</button>
            {finding.detected_at && <span className="text-xs text-slate-500 dark:text-slate-400">First seen {timeAgo(finding.detected_at).toLowerCase()}</span>}
          </div>
        </div>
      )}
    </li>
  );
};

const DeviceFindings = ({ findings, onStatus, showDevice = false }) => {
  const [limit, setLimit] = useState(BATCH);
  return (
    <>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {findings.slice(0, limit).map((finding) => <Finding key={finding._id} finding={finding} onStatus={onStatus} showDevice={showDevice} />)}
      </ul>
      {findings.length > limit && <div className="border-t border-slate-100 dark:border-slate-800 p-4 text-center"><button type="button" className={SECONDARY} onClick={() => setLimit(limit + BATCH)}>Show {Math.min(BATCH, findings.length - limit)} more</button></div>}
    </>
  );
};

export default DeviceFindings;
