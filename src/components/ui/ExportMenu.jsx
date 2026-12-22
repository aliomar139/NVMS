import React, { useEffect, useRef, useState } from 'react';
import { SECONDARY } from './controls';

const ExportMenu = ({ items, disabled = false }) => {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button ref={trigger} type="button" disabled={disabled} aria-expanded={open} onClick={() => setOpen(!open)} className={SECONDARY}>
        <span className="material-symbols-outlined text-[18px]">download</span>Export
      </button>
      {open && (
        <ul className="absolute right-0 z-30 mt-2 w-48 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-lg animate-fade-in">
          {items.map(({ label, icon, onClick }) => (
            <li key={label}>
              <button type="button" onClick={() => { setOpen(false); onClick(); }} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                <span className="material-symbols-outlined text-[18px] text-slate-500 dark:text-slate-400">{icon}</span>{label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ExportMenu;
