import React, { useRef } from 'react';
import { ICON_BUTTON, SECONDARY } from '../../ui/controls';

export const fileSize = (bytes) => {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
};

const Slip = ({ icon, title, detail, onRemove }) => (
  <li className="relative flex items-start gap-3 rounded-sm border border-slate-300 bg-white py-3 pl-4 pr-1 shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <span aria-hidden="true" className="absolute -top-2 left-5 h-5 w-2.5 rounded-full border-2 border-slate-400 dark:border-slate-500" />
    <span aria-hidden="true" className="material-symbols-outlined mt-1 text-[18px] text-slate-600 dark:text-slate-300">{icon}</span>
    <span className="min-w-0 flex-1 pt-1">
      <span className="block break-words text-sm font-medium text-slate-900 dark:text-white">{title}</span>
      {detail && <span className="block break-words text-xs text-slate-600 dark:text-slate-300">{detail}</span>}
    </span>
    <button type="button" onClick={onRemove} aria-label={`Remove ${title}`} className={ICON_BUTTON}><span className="material-symbols-outlined text-[18px]">close</span></button>
  </li>
);

/** Scans and files clipped to the page. */
const Evidence = ({ scans, files, problem, onRemoveScan, onRemoveFile, onPickScan, onFiles }) => {
  const input = useRef(null);
  return (
    <section aria-label="Evidence">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">Evidence</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Clip scans or files to this report. Files can be up to 5 MB each.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onPickScan} className={SECONDARY}>Link a scan</button>
        <button type="button" onClick={() => input.current.click()} className={SECONDARY}>Attach files</button>
        <input ref={input} type="file" multiple aria-label="Files to attach" className="hidden" onChange={(event) => { onFiles([...event.target.files]); event.target.value = ''; }} />
      </div>
      {problem && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">{problem}</p>}
      {(scans.length > 0 || files.length > 0) && (
        <ul className="mt-6 space-y-4">
          {scans.map((scan) => <Slip key={scan.id} icon="analytics" title={scan.title} detail={scan.description} onRemove={() => onRemoveScan(scan.id)} />)}
          {files.map((file, index) => <Slip key={`${file.filename}-${index}`} icon="attach_file" title={file.filename} detail={fileSize(file.size)} onRemove={() => onRemoveFile(index)} />)}
        </ul>
      )}
    </section>
  );
};

export default Evidence;
