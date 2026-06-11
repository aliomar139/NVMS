import React, { useRef } from 'react';

const formatSize = (bytes) => {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const LinkedItems = ({
  items,
  onRemoveItem,
  attachments = [],
  onRemoveAttachment,
  onOpenScanPicker,
  onFilesSelected,
}) => {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const files = e.target.files;
    if (files && files.length && onFilesSelected) onFilesSelected(files);
    e.target.value = ''; // allow re-selecting the same file
  };

  return (
    <div className="space-y-4">
      <span className="text-slate-900 dark:text-slate-100 text-sm font-bold uppercase tracking-wide">
        Linked Scan Results & Attachments
      </span>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className={`material-symbols-outlined ${item.color}`}>{item.icon}</span>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{item.title}</p>
                <p className="text-xs text-slate-500 truncate">{item.description}</p>
              </div>
            </div>
            <button
              onClick={() => onRemoveItem(item.id)}
              className="text-slate-400 hover:text-red-500 transition-colors shrink-0"
              type="button"
              aria-label="Remove linked item"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        ))}

        {attachments.map((att, idx) => (
          <div
            key={`att-${idx}`}
            className="flex items-center justify-between p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="material-symbols-outlined text-amber-500">attachment</span>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{att.filename}</p>
                <p className="text-xs text-slate-500">{formatSize(att.size)}</p>
              </div>
            </div>
            <button
              onClick={() => onRemoveAttachment(idx)}
              className="text-slate-400 hover:text-red-500 transition-colors shrink-0"
              type="button"
              aria-label="Remove attachment"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={onOpenScanPicker}
          className="flex items-center justify-center gap-2 p-4 rounded-lg border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-primary/50 hover:bg-primary/5 transition-all text-slate-500 dark:text-slate-400 hover:text-primary"
        >
          <span className="material-symbols-outlined">add_link</span>
          <span className="text-sm font-medium">Link Scan Result</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current && fileInputRef.current.click()}
          className="flex items-center justify-center gap-2 p-4 rounded-lg border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-primary/50 hover:bg-primary/5 transition-all text-slate-500 dark:text-slate-400 hover:text-primary"
        >
          <span className="material-symbols-outlined">attachment</span>
          <span className="text-sm font-medium">Attach Evidentiary File</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
      </div>
    </div>
  );
};

export default LinkedItems;
