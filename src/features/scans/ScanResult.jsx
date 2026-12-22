import React from 'react';
import { Link } from 'react-router-dom';
import Dialog from '../../ui/Dialog';
import SeverityMark from '../../ui/SeverityMark';
import { PRIMARY, SECONDARY } from '../../ui/controls';
import { levelName, severityOf, severityRank } from '../../lib/risk';

const ScanResult = ({ findings, deviceIds, onClose }) => {
  const sorted = [...findings].sort((a, b) => severityRank(severityOf(b)) - severityRank(severityOf(a)));
  const count = sorted.length;
  const target = deviceIds.length === 1 ? `/discovery/${deviceIds[0]}#vulnerabilities` : '/findings';
  return (
    <Dialog title={count ? `The scan found ${count} new ${count === 1 ? 'problem' : 'problems'}` : 'The scan found nothing new'} onClose={onClose} width="max-w-lg">
      {count ? (
        <ul data-lenis-prevent className="mt-4 max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          {sorted.map((item) => (
            <li key={item._id} className="flex items-start gap-3 py-3">
              <SeverityMark severity={severityOf(item)} className="mt-[5px]" />
              <span className="min-w-0 flex-1 break-words text-sm text-slate-900 dark:text-white">{item.title || item.cve_id || 'Untitled finding'}</span>
              <span className="text-sm text-slate-600 dark:text-slate-300">{levelName(severityOf(item))}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">Problems that were already on record are not repeated here.</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className={SECONDARY}>Stay here</button>
        <Link to={target} className={PRIMARY}>{deviceIds.length === 1 ? 'Open the device' : 'Open findings'}</Link>
      </div>
    </Dialog>
  );
};

export default ScanResult;
