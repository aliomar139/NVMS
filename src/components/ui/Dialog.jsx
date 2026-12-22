import React, { useEffect, useId, useRef } from 'react';

// Modal with Escape to close, focus kept inside, and focus returned on close.
const Dialog = ({ title, onClose, busy = false, width = 'max-w-md', children }) => {
  const box = useRef(null);
  const titleId = useId();
  const close = useRef(onClose);
  close.current = busy ? () => {} : onClose;

  useEffect(() => {
    const opener = document.activeElement;
    const items = () => [...box.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select, textarea, a[href]')];
    (box.current.querySelector('[data-autofocus]') || items()[0] || box.current).focus();
    const onKey = (event) => {
      if (event.key === 'Escape') { event.stopPropagation(); close.current(); return; }
      if (event.key !== 'Tab') return;
      const list = items();
      if (!list.length) return;
      const edge = event.shiftKey ? list[0] : list[list.length - 1];
      if (document.activeElement === edge || !box.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? list[list.length - 1] : list[0]).focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      opener?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 animate-fade-in"
      onMouseDown={(event) => event.target === event.currentTarget && close.current()}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-lenis-prevent
        className={`max-h-full w-full overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl ${width}`}
      >
        <h2 id={titleId} className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
        {children}
      </div>
    </div>
  );
};

export default Dialog;
