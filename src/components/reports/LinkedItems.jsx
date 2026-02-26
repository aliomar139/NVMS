import React from 'react';

const LinkedItems = ({ items, onRemoveItem }) => {
  return (
    <div className="space-y-4">
      <span className="text-slate-900 dark:text-slate-100 text-sm font-bold uppercase tracking-wide">
        Linked Scan Results & Alerts
      </span>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40"
          >
            <div className="flex items-center gap-3">
              <span className={`material-symbols-outlined ${item.color}`}>{item.icon}</span>
              <div>
                <p className="text-sm font-bold">{item.title}</p>
                <p className="text-xs text-slate-500">{item.description}</p>
              </div>
            </div>
            <button
              onClick={() => onRemoveItem(item.id)}
              className="text-slate-400 hover:text-red-500 transition-colors"
              type="button"
              aria-label="Remove linked item"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        ))}

        <button
          type="button"
          className="flex items-center justify-center gap-2 p-4 rounded-lg border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-primary/50 hover:bg-primary/5 transition-all text-slate-500 dark:text-slate-400 hover:text-primary"
        >
          <span className="material-symbols-outlined">add_link</span>
          <span className="text-sm font-medium">Link Scan Result</span>
        </button>

        <button
          type="button"
          className="flex items-center justify-center gap-2 p-4 rounded-lg border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-primary/50 hover:bg-primary/5 transition-all text-slate-500 dark:text-slate-400 hover:text-primary"
        >
          <span className="material-symbols-outlined">attachment</span>
          <span className="text-sm font-medium">Attach Evidentiary File</span>
        </button>
      </div>
    </div>
  );
};

export default LinkedItems;
