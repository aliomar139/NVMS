import React, { useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Evidence from '../components/reports/Evidence';
import ScanPicker, { scanWhen } from '../components/reports/ScanPicker';
import Sheet, { RULED } from '../components/reports/Sheet';
import { TEMPLATES } from '../components/reports/templates';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import PageHeader from '../components/ui/PageHeader';
import { PRIMARY, SECONDARY } from '../components/ui/controls';
import { useToast } from '../context/ToastContext';
import { clock, shortDate } from '../utils/dates';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // same limit as the server
const DRAFT = 'shift_report_draft';

/** Local time in the form a datetime-local field expects. */
const localNow = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const readDraft = () => {
  try { return JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch { return null; }
};
const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve({ filename: file.name, mimetype: file.type, size: file.size, dataBase64: String(reader.result).split(',')[1] || '' });
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

const ShiftReports = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const [draft, setDraft] = useState(readDraft);
  const [when, setWhen] = useState(() => draft?.formData?.shiftDateTime || localNow());
  const [text, setText] = useState(() => draft?.formData?.activityLog || '');
  const [review, setReview] = useState(() => Boolean(draft?.formData?.review));
  const [scans, setScans] = useState(() => (Array.isArray(draft?.linkedItems) ? draft.linkedItems : []));
  const [files, setFiles] = useState([]);
  const [picking, setPicking] = useState(false);
  const [template, setTemplate] = useState(null);
  const [problem, setProblem] = useState('');
  const [fileProblem, setFileProblem] = useState('');
  const [sending, setSending] = useState(false);
  const field = useRef(null);

  // The page grows with the writing, in whole lines.
  useLayoutEffect(() => {
    const node = field.current;
    const scroller = node.closest('main');
    const top = scroller?.scrollTop;
    node.style.height = 'auto';
    node.style.height = `${Math.max(14, Math.ceil(node.scrollHeight / 32)) * 32}px`;
    if (scroller) scroller.scrollTop = top;
  }, [text]);

  const useTemplate = (item) => { setText(item.body); setTemplate(null); setProblem(''); requestAnimationFrame(() => field.current?.focus({ preventScroll: true })); };

  const addFiles = async (list) => {
    const big = list.filter((file) => file.size > MAX_FILE_BYTES);
    const results = await Promise.allSettled(list.filter((file) => file.size <= MAX_FILE_BYTES).map(readFile));
    setFiles((now) => [...now, ...results.filter(({ status }) => status === 'fulfilled').map(({ value }) => value)]);
    const unread = results.filter(({ status }) => status === 'rejected').length;
    setFileProblem([big.length ? `Larger than 5 MB, not attached: ${big.map(({ name }) => name).join(', ')}.` : '', unread ? `${unread} could not be read.` : ''].filter(Boolean).join(' '));
  };

  const saveDraft = () => {
    const next = { formData: { activityLog: text, shiftDateTime: when, review }, linkedItems: scans, savedAt: new Date().toISOString() };
    try {
      localStorage.setItem(DRAFT, JSON.stringify(next));
      setDraft(next);
      showToast({ message: files.length ? 'Draft saved on this computer, without the attached files.' : 'Draft saved on this computer.', type: 'success' });
    } catch {
      showToast({ message: 'The draft could not be saved.', type: 'error' });
    }
  };
  const discardDraft = () => { localStorage.removeItem(DRAFT); setDraft(null); setText(''); setScans([]); setReview(false); setWhen(localNow()); };

  const submit = async (event) => {
    event.preventDefault();
    if (sending) return;
    if (!text.trim()) { setProblem('Write what happened before you submit.'); field.current.focus(); return; }
    if (Number.isNaN(new Date(when).getTime())) { setProblem('Choose when the shift was.'); return; }
    setSending(true);
    setProblem('');
    try {
      const response = await fetch('http://localhost:5000/api/data/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shiftDateTime: new Date(when).toISOString(), activityLog: text, review, linkedScans: scans.map(({ id }) => id), linkedAlerts: [], attachments: files }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'The report was not saved. Try again.');
      localStorage.removeItem(DRAFT);
      showToast({ message: 'Report submitted.', type: 'success' });
      navigate(data._id ? `/reports-history?report=${data._id}` : '/reports-history');
    } catch (failure) {
      setProblem(failure.message === 'Failed to fetch' ? 'The server did not answer. Your text is still here, so try again in a moment.' : failure.message);
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Shift report" description="Write down what happened, what you did, and what the next shift should know.">
        <Link to="/reports-history" className={SECONDARY}>Past reports</Link>
      </PageHeader>

      <form onSubmit={submit} noValidate className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-x-1 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
            <span className="mr-2">Start from</span>
            {TEMPLATES.map((item) => <button key={item.name} type="button" onClick={() => (text.trim() ? setTemplate(item) : useTemplate(item))} className="min-h-10 rounded-lg px-3 font-medium text-primary transition-colors hover:bg-primary/10">{item.name}</button>)}
            {draft && <span className="ml-auto">Draft from {shortDate(draft.savedAt)}, {clock(draft.savedAt)} <button type="button" onClick={discardDraft} className="min-h-10 rounded-lg px-2 font-medium text-primary hover:underline">Discard</button></span>}
          </div>
          <Sheet
            as="div"
            heading={(
              <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
                <div>
                  <p className="text-xl font-semibold text-slate-900 dark:text-white">Shift report</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Signed by {user.name || 'you'}</p>
                </div>
                <label className="block text-sm text-slate-600 dark:text-slate-300">Date and time of the shift
                  <input type="datetime-local" required value={when} onChange={(event) => setWhen(event.target.value)} className="mt-1 block h-10 rounded-none border-0 border-b border-slate-400 bg-transparent px-0 text-sm font-medium text-slate-900 focus:border-primary focus:ring-0 dark:border-slate-500 dark:text-white dark:[color-scheme:dark]" />
                </label>
              </div>
            )}
            footer={(
              <div className="space-y-4">
                <label className="flex min-h-10 w-fit cursor-pointer items-center gap-3 text-sm text-slate-900 dark:text-white">
                  <input type="checkbox" checked={review} onChange={(event) => setReview(event.target.checked)} className="h-5 w-5 rounded-sm border-slate-500 text-primary dark:border-slate-400 dark:bg-slate-900" />
                  Ask a supervisor to review this
                </label>
                {problem && <p id="report-problem" role="alert" className="text-sm text-red-700 dark:text-red-400">{problem}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={sending} className={PRIMARY}>{sending ? 'Submitting…' : 'Submit report'}</button>
                  <button type="button" onClick={saveDraft} className={SECONDARY}>Save draft</button>
                </div>
              </div>
            )}
          >
            <textarea ref={field} value={text} onChange={(event) => { setText(event.target.value); if (problem) setProblem(''); }} aria-label="What happened" aria-invalid={Boolean(problem) || undefined} aria-describedby={problem ? 'report-problem' : undefined} placeholder="What happened on this shift?" className={`${RULED} block w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-slate-900 placeholder:text-slate-500 focus:ring-0 dark:text-white dark:placeholder:text-slate-400`} />
          </Sheet>
        </div>
        <Evidence scans={scans} files={files} problem={fileProblem} onPickScan={() => setPicking(true)} onFiles={addFiles} onRemoveScan={(id) => setScans((now) => now.filter((item) => item.id !== id))} onRemoveFile={(index) => setFiles((now) => now.filter((_, at) => at !== index))} />
      </form>

      {picking && <ScanPicker linked={scans.map(({ id }) => id)} onClose={() => setPicking(false)} onPick={(scan) => { setScans((now) => [...now, { id: scan._id, type: 'scan', title: scan.scan_type || 'Scan', description: `${scan.target || ''}, ${scanWhen(scan)}` }]); setPicking(false); }} />}
      {template && <ConfirmDialog title="Replace what you wrote?" confirmLabel="Replace" onConfirm={() => useTemplate(template)} onClose={() => setTemplate(null)}>The {template.name.toLowerCase()} outline takes the place of the text on the page.</ConfirmDialog>}
    </div>
  );
};

export default ShiftReports;
