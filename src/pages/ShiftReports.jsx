import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ReportForm from '../components/reports/ReportForm';
import LinkedItems from '../components/reports/LinkedItems';
import { useToast } from '../context/ToastContext';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file (matches backend guard)
const DRAFT_STORAGE_KEY = 'shift_report_draft';

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const ShiftReports = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [formData, setFormData] = useState({
    officerId: '',
    officerName: '',
    shiftDateTime: new Date().toISOString().slice(0, 16),
    activityLog: '',
    review: false
  });

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      const user = JSON.parse(savedUser);
      setFormData(prev => ({
        ...prev,
        officerId: user._id || user.id,
        officerName: user.name || ''
      }));
    }
  }, []);

  // Linked scans (real scan documents) and uploaded attachments.
  const [linkedItems, setLinkedItems] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Restore a previously saved draft (text fields + linked scans; file attachments
  // can't be serialized, so they aren't part of the draft).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) || 'null');
      if (saved) {
        if (saved.formData) {
          setFormData(prev => ({
            ...prev,
            activityLog: saved.formData.activityLog ?? prev.activityLog,
            shiftDateTime: saved.formData.shiftDateTime ?? prev.shiftDateTime,
            review: saved.formData.review ?? prev.review
          }));
        }
        if (Array.isArray(saved.linkedItems)) setLinkedItems(saved.linkedItems);
      }
    } catch (e) {
      /* ignore malformed draft */
    }
  }, []);

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
        formData: {
          activityLog: formData.activityLog,
          shiftDateTime: formData.shiftDateTime,
          review: formData.review
        },
        linkedItems,
        savedAt: new Date().toISOString()
      }));
      showToast({ message: 'Draft saved locally.', type: 'success' });
    } catch (e) {
      showToast({ message: 'Could not save draft.', type: 'error' });
    }
  };

  // Scan picker modal state.
  const [showScanPicker, setShowScanPicker] = useState(false);
  const [scans, setScans] = useState([]);
  const [loadingScans, setLoadingScans] = useState(false);
  const [scanError, setScanError] = useState(null);

  const handleRemoveItem = (id) => {
    setLinkedItems(linkedItems.filter(item => item.id !== id));
  };

  const handleRemoveAttachment = (idx) => {
    setAttachments(attachments.filter((_, i) => i !== idx));
  };

  const getScanTime = (scan) => {
    const timestamp = scan.started_at || scan.scheduled_at || scan.ended_at;
    const parsed = timestamp ? new Date(timestamp).getTime() : 0;
    return Number.isNaN(parsed) ? 0 : parsed;
  };

  // ── Scan picker ───────────────────────────────────────────────
  const openScanPicker = async () => {
    setShowScanPicker(true);
    setLoadingScans(true);
    setScanError(null);
    try {
      const res = await fetch('http://localhost:5000/api/data/scans/linkable');
      if (!res.ok) throw new Error('Failed to load scans');
      const data = await res.json();
      const sortedScans = Array.isArray(data)
        ? [...data].sort((a, b) => getScanTime(b) - getScanTime(a) || String(b._id || '').localeCompare(String(a._id || '')))
        : [];
      setScans(sortedScans);
    } catch (err) {
      setScanError('Could not load scans. Is the server running?');
    } finally {
      setLoadingScans(false);
    }
  };

  const addScan = (scan) => {
    if (linkedItems.some(i => i.id === scan._id)) {
      setShowScanPicker(false);
      return;
    }
    const when = scan.started_at ? new Date(scan.started_at).toLocaleString() : (scan.status || '');
    setLinkedItems([
      ...linkedItems,
      {
        id: scan._id,
        type: 'scan',
        title: `Scan: ${scan.scan_type || 'Scan'}`,
        description: `${scan.target || ''}${when ? ' · ' + when : ''}`,
        icon: 'analytics',
        color: 'text-primary'
      }
    ]);
    setShowScanPicker(false);
  };

  // ── File attachments → base64 ─────────────────────────────────
  const readFileAsBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result || '';
        const base64 = String(result).split(',')[1] || '';
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleFilesSelected = async (fileList) => {
    const files = Array.from(fileList);
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        alert(`"${file.name}" is larger than 5 MB and was skipped.`);
        continue;
      }
      try {
        const dataBase64 = await readFileAsBase64(file);
        setAttachments(prev => [
          ...prev,
          { filename: file.name, mimetype: file.type, size: file.size, dataBase64 }
        ]);
      } catch {
        alert(`Could not read "${file.name}".`);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const response = await fetch('http://localhost:5000/api/data/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          linkedScans: linkedItems.filter(i => i.type === 'scan').map(i => i.id),
          linkedAlerts: [],
          attachments
        }),
      });

      if (response.ok) {
        localStorage.removeItem(DRAFT_STORAGE_KEY); // discard the draft once submitted
        alert('Report submitted successfully!');
        navigate('/reports-history');
      } else {
        const errorData = await response.json().catch(() => ({}));
        alert(`Error: ${errorData.error || 'Failed to submit report'}`);
      }
    } catch (error) {
      console.error('Error submitting report:', error);
      alert('Network error - check if server is running.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in max-w-4xl mx-auto">
      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
        <span>Reports</span>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <span className="text-slate-900 dark:text-slate-100 font-medium">Submit Shift Activity</span>
      </div>

      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
          Shift Activity Report
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-2">
          Log detailed observations, incidents handled, and vulnerability findings for formal documentation.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <section className="space-y-4">
          <SectionLabel>Report Details</SectionLabel>
          <ReportForm formData={formData} setFormData={setFormData} />
        </section>
        <section className="space-y-4">
          <SectionLabel>Linked Evidence</SectionLabel>
          <LinkedItems
            items={linkedItems}
            onRemoveItem={handleRemoveItem}
            attachments={attachments}
            onRemoveAttachment={handleRemoveAttachment}
            onOpenScanPicker={openScanPicker}
            onFilesSelected={handleFilesSelected}
          />
        </section>

        <div className="flex items-center justify-between pt-6 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="review"
              checked={formData.review}
              onChange={(e) => setFormData({ ...formData, review: e.target.checked })}
              className="rounded text-primary focus:ring-primary bg-transparent border-slate-300 dark:border-slate-700"
            />
            <label htmlFor="review" className="text-sm text-slate-500 dark:text-slate-400">
              Mark for supervisor review
            </label>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              onClick={handleSaveDraft}
            >
              Save Draft
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25 disabled:opacity-60"
            >
              {submitting ? 'Submitting…' : 'Submit Final Report'}
            </button>
          </div>
        </div>
      </form>

      {/* Scan picker modal */}
      {showScanPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setShowScanPicker(false)}
        >
          <div
            className="w-full max-w-lg max-h-[70vh] overflow-hidden flex flex-col rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/60 shadow-xl shadow-slate-900/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700/60">
              <h3 className="font-bold text-slate-900 dark:text-white">Link a Scan Result</h3>
              <button
                type="button"
                onClick={() => setShowScanPicker(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2">
              {loadingScans && <p className="p-4 text-sm text-slate-500">Loading scans…</p>}
              {scanError && <p className="p-4 text-sm text-red-500">{scanError}</p>}
              {!loadingScans && !scanError && scans.length === 0 && (
                <p className="p-4 text-sm text-slate-500">No scans found. Run a scan first.</p>
              )}
              {!loadingScans && !scanError && scans.map((scan) => (
                <button
                  key={scan._id}
                  type="button"
                  onClick={() => addScan(scan)}
                  style={{ contentVisibility: 'auto', containIntrinsicSize: '0 60px' }}
                  className="w-full text-left p-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {scan.scan_type || 'Scan'} — {scan.target || 'n/a'}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {scan.status}{scan.started_at ? ' · ' + new Date(scan.started_at).toLocaleString() : ''}
                    </p>
                  </div>
                  <span className="material-symbols-outlined text-primary shrink-0">add</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShiftReports;
