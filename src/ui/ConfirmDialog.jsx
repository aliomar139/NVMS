import React from 'react';
import Dialog from './Dialog';
import { SECONDARY } from './controls';

const ConfirmDialog = ({ title, children, confirmLabel, busyLabel, busy = false, disabled = false, onConfirm, onClose }) => (
  <Dialog title={title} onClose={onClose} busy={busy}>
    <div className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{children}</div>
    <div className="mt-6 flex justify-end gap-2">
      <button type="button" data-autofocus onClick={onClose} disabled={busy} className={SECONDARY}>Cancel</button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={busy || disabled}
        className="inline-flex min-h-10 items-center justify-center rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
      >
        {busy ? busyLabel || 'Working…' : confirmLabel}
      </button>
    </div>
  </Dialog>
);

export default ConfirmDialog;
