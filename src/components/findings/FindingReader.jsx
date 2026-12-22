import React from 'react';
import { Link } from 'react-router-dom';
import SeverityMark from '../ui/SeverityMark';
import { PRIMARY, SECONDARY } from '../ui/controls';
import { isOpenFinding, levelName, severityOf } from '../../utils/risk';
import { getCategory, getEngine } from '../../utils/findingKind';
import { clock, shortDate } from '../../utils/dates';
import { scoreOf } from './ScoreScale';

const when = (value) => (value ? `${shortDate(value)}, ${clock(value)}` : 'Not recorded');
const LINK = 'font-medium text-primary underline-offset-2 hover:underline';

const FindingReader = ({ finding, busy, onStatus, titleId, heading: Heading = 'h2' }) => {
  const open = isOpenFinding(finding);
  const device = finding.device_id && typeof finding.device_id === 'object' ? finding.device_id : null;
  const scan = finding.scan_id && typeof finding.scan_id === 'object' ? finding.scan_id : null;
  const score = scoreOf(finding);
  const engine = getEngine(finding);
  const cve = /^CVE-\d{4}-\d+$/i.test(finding.cve_id || '') ? finding.cve_id.toUpperCase() : null;
  const facts = [
    ['Device', device ? <Link className={LINK} to={`/discovery/${device._id}`}>{device.hostname && device.hostname !== 'Unknown' ? device.hostname : device.ip_address}</Link> : 'No device linked'],
    ['Address', <span className="font-mono">{device?.ip_address || 'Unknown'}{finding.port ? `:${finding.port}` : ''}</span>],
    ['Service', finding.service_name || 'Unknown'],
    ['Reference', cve ? <a className={LINK} href={`https://nvd.nist.gov/vuln/detail/${cve}`} target="_blank" rel="noopener noreferrer">{cve}<span className="sr-only"> (opens the NVD page in a new tab)</span></a> : finding.cve_id || 'None'],
    ['First seen', when(finding.detected_at)],
    ['Last seen', when(finding.last_seen || finding.detected_at)],
    ['Found by', scan ? <Link className={LINK} to={`/scans-history?scan=${scan._id}`}>{scan.scan_type || 'Open the scan'}</Link> : engine === 'Other' ? 'Unknown' : engine],
  ];

  return (
    <article>
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
            <SeverityMark severity={severityOf(finding)} />
            <span className="font-medium text-slate-900 dark:text-white">{levelName(severityOf(finding))}</span>
            <span>{getCategory(finding)}</span>
            {!open && <span className="font-medium text-emerald-700 dark:text-emerald-400">Solved</span>}
          </p>
          <Heading id={titleId} className="mt-2 break-words text-xl font-semibold leading-snug text-slate-900 dark:text-white">{finding.title || finding.cve_id || 'Untitled finding'}</Heading>
        </div>
        <p className="shrink-0 text-right">
          <span className="block font-mono text-3xl font-medium leading-none tabular-nums text-slate-900 dark:text-white">{score === null ? '–' : score.toFixed(1)}</span>
          <span className="mt-1.5 block text-xs text-slate-600 dark:text-slate-300">{score === null ? 'No CVSS score' : 'CVSS score'}</span>
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => onStatus(finding, open ? 'Solved' : 'Open')} className={open ? PRIMARY : SECONDARY}>{busy ? 'Saving…' : open ? 'Mark as solved' : 'Open again'}</button>
        <Link to="/reports" className={SECONDARY}>Write a report</Link>
      </div>

      <p className="mt-6 max-w-prose whitespace-pre-line break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">{finding.description || 'The scanner gave no description for this one.'}</p>
      <h3 className="mt-6 text-sm font-semibold text-slate-900 dark:text-white">How to fix it</h3>
      <p className="mt-1.5 max-w-prose whitespace-pre-line break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">{finding.remediation || 'The scanner gave no advice. Check the service on the device and confirm the problem is real first.'}</p>
      {finding.evidence && (
        <>
          <h3 className="mt-6 text-sm font-semibold text-slate-900 dark:text-white">What the scanner saw</h3>
          <pre data-lenis-prevent tabIndex={0} className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-100 p-3 font-mono text-xs leading-relaxed text-slate-800 dark:bg-slate-800 dark:text-slate-100">{finding.evidence}</pre>
        </>
      )}
      <dl className="mt-6 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-slate-200 pt-5 text-sm dark:border-slate-800">
        {facts.map(([term, value]) => <React.Fragment key={term}><dt className="text-slate-600 dark:text-slate-300">{term}</dt><dd className="min-w-0 break-words text-slate-900 dark:text-white">{value}</dd></React.Fragment>)}
      </dl>
    </article>
  );
};

export default FindingReader;
