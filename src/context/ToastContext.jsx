import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);

const toneClasses = {
  success: 'bg-emerald-500 border-emerald-400 text-white',
  error: 'bg-red-500 border-red-400 text-white',
  warning: 'bg-amber-500 border-amber-400 text-white',
  info: 'bg-slate-900 border-slate-700 text-white dark:bg-slate-100 dark:border-slate-300 dark:text-slate-900'
};

const iconMap = {
  success: 'check_circle',
  error: 'error',
  warning: 'warning',
  info: 'info'
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return context;
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(({ message, type = 'success', title, duration = 3500 }) => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const toast = { id, message, type, title };

    setToasts((current) => [toast, ...current].slice(0, 4));
    window.setTimeout(() => dismissToast(id), duration);
    return id;
  }, [dismissToast]);

  const value = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-8 right-8 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`rounded-xl border px-4 py-3 shadow-2xl backdrop-blur-md animate-in slide-in-from-bottom-4 fade-in duration-200 ${toneClasses[toast.type] || toneClasses.info}`}
            role="status"
          >
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined mt-0.5 text-[22px]">{iconMap[toast.type] || iconMap.info}</span>
              <div className="min-w-0 flex-1">
                {toast.title && <p className="text-sm font-semibold">{toast.title}</p>}
                <p className="text-sm font-medium leading-snug">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-md p-1 opacity-80 transition-opacity hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
