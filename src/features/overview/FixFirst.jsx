import React from 'react';
import Panel from '../../ui/Panel';
import SeverityMark from '../../ui/SeverityMark';
import { RANK } from './networkModel';
import { timeAgo } from '../../lib/timeAgo';

/** The open findings worth handling before the others. */
const FixFirst = ({ issues, loading, onFinding, onAll }) => {
  const ranked = [...issues].sort((a, b) => RANK[b.severity] - RANK[a.severity] || (b.cvss || 0) - (a.cvss || 0) || new Date(b.date || 0) - new Date(a.date || 0));
  return (
    <Panel
      title="Fix first"
      description={loading ? 'Loading' : ranked.length ? 'Ranked by severity, then CVSS score' : 'Nothing is waiting'}
      bodyClassName="px-3 pb-3"
      action={ranked.length > 0 && <button type="button" onClick={onAll} className="text-sm font-medium text-primary hover:underline underline-offset-4" data-html2canvas-ignore="true">All {ranked.length}</button>}
    >
      {!loading && ranked.length === 0 && <p className="px-3 text-sm text-slate-600 dark:text-slate-400">Your scans have no open findings.</p>}
      <ol>
        {ranked.slice(0, 5).map((issue) => (
          <li key={issue.id}>
            <button type="button" onClick={() => onFinding(issue)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
              <SeverityMark severity={issue.severity} className="mt-1.5" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{issue.title}</span>
                <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400"><span className="capitalize">{issue.severity}</span>, {issue.host}{issue.date ? `, ${timeAgo(issue.date)}` : ''}</span>
              </span>
              {issue.cvss > 0 && <span className="font-mono text-sm text-slate-900 dark:text-white" title="CVSS score">{Number(issue.cvss).toFixed(1)}</span>}
            </button>
          </li>
        ))}
      </ol>
    </Panel>
  );
};

export default FixFirst;
