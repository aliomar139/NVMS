import React, { useState, useRef, useEffect } from 'react';

// Predefined activity-log templates the officer can drop into the textarea.
const TEMPLATES = [
  {
    name: 'Routine Shift Summary',
    body:
`Shift Summary
- Monitored network traffic and active alerts throughout the shift.
- No critical incidents observed.

Actions Taken:
- Reviewed open vulnerabilities and confirmed remediation progress.
- Verified scheduled scans completed successfully.

Handover Notes:
- `,
  },
  {
    name: 'Incident Response',
    body:
`Incident Report
- Detected: <time>
- Severity: <Low / Medium / High / Critical>
- Affected host(s): <ip / hostname>

Description:
- <what happened>

Response Actions:
- <containment / mitigation steps taken>

Follow-up Required:
- `,
  },
  {
    name: 'Vulnerability Finding',
    body:
`Vulnerability Finding
- Asset: <ip / hostname>
- Finding: <title>
- CVE / Severity: <id> / <severity>

Evidence:
- <scan reference, port, service>

Recommended Remediation:
- `,
  },
];

const ReportForm = ({ formData, setFormData }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Close the template menu when clicking outside it.
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const applyTemplate = (template) => {
    const hasText = formData.activityLog && formData.activityLog.trim().length > 0;
    if (hasText && !window.confirm('Replace the current activity log with this template?')) {
      setMenuOpen(false);
      return;
    }
    setFormData({ ...formData, activityLog: template.body });
    setMenuOpen(false);
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/20">
        <label className="flex flex-col gap-2">
          <span className="text-slate-900 dark:text-slate-100 text-sm font-bold">Officer Name</span>
          <input
            type="text"
            value={formData.officerName}
            onChange={(e) => setFormData({ ...formData, officerName: e.target.value })}
            className="form-input rounded-lg border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 focus:border-primary focus:ring-1 focus:ring-primary text-sm p-3"
            placeholder="Jane Doe"
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-slate-900 dark:text-slate-100 text-sm font-bold">Shift Date & Time</span>
          <input
            type="datetime-local"
            value={formData.shiftDateTime}
            onChange={(e) => setFormData({ ...formData, shiftDateTime: e.target.value })}
            className="form-input w-full rounded-lg border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 focus:border-primary focus:ring-1 focus:ring-primary text-sm p-3"
          />
        </label>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-slate-900 dark:text-slate-100 text-sm font-bold uppercase tracking-wide">
            Detailed Activity Log
          </span>
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="text-xs text-primary font-medium hover:underline flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-sm">history</span>
              Load Template
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-60 z-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => applyTemplate(t)}
                    className="w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <textarea
          value={formData.activityLog}
          onChange={(e) => setFormData({ ...formData, activityLog: e.target.value })}
          className="form-textarea w-full rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:border-primary focus:ring-1 focus:ring-primary text-sm p-4 leading-relaxed"
          placeholder="Describe network activity, unusual patterns, and response actions taken..."
          rows="12"
        ></textarea>
      </div>
    </>
  );
};

export default ReportForm;
