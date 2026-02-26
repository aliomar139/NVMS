import React from 'react';

const ReportForm = ({ formData, setFormData }) => {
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
          <button
            type="button"
            className="text-xs text-primary font-medium hover:underline flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-sm">history</span>
            Load Template
          </button>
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
