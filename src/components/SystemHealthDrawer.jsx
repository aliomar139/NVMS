import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import EmptyState from './ui/EmptyState';

const API_CHECKS = [
  { key: 'devices', label: 'Devices API', path: '/api/data/devices' },
  { key: 'scans', label: 'Scans API', path: '/api/data/scans' },
  { key: 'vulnerabilities', label: 'Findings API', path: '/api/data/vulnerabilities' },
  { key: 'policies', label: 'Policies API', path: '/api/data/policies' }
];

const fetchWithTimeout = async (url, timeoutMs = 3500) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

const SystemHealthDrawer = ({ open, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [apiChecks, setApiChecks] = useState([]);
  const [toolchain, setToolchain] = useState(null);

  useEffect(() => {
    if (!open) return;

    setLoading(true);
    Promise.all([
      Promise.all(API_CHECKS.map(async check => {
        try {
          const started = performance.now();
          const response = await fetchWithTimeout(`http://localhost:5000${check.path}`);
          return {
            ...check,
            ok: response.ok,
            latency: Math.round(performance.now() - started)
          };
        } catch (error) {
          return { ...check, ok: false, latency: null };
        }
      })),
      fetchWithTimeout('http://localhost:5000/api/data/toolchain/status')
        .then(res => res.ok ? res.json() : null)
        .catch(() => null)
    ]).then(([checks, toolchainStatus]) => {
      setApiChecks(checks);
      setToolchain(toolchainStatus);
    }).finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const labItems = [
    {
      label: 'DVWA',
      ok: toolchain?.containers?.find(c => c.key === 'dvwa')?.running,
      detail: toolchain?.containers?.find(c => c.key === 'dvwa')?.status || 'Unavailable'
    },
    {
      label: 'Juice Shop',
      ok: toolchain?.containers?.find(c => c.key === 'juice-shop')?.running,
      detail: toolchain?.containers?.find(c => c.key === 'juice-shop')?.status || 'Unavailable'
    },
    {
      label: 'ZAP API',
      ok: toolchain?.zap?.online,
      detail: toolchain?.zap?.online ? `${toolchain.zap.host}:${toolchain.zap.port}` : 'Unavailable'
    },
    {
      label: 'Scanner Tools',
      ok: toolchain?.tools?.filter(t => ['ffuf', 'nuclei', 'nmap'].includes(t.key)).every(t => t.installed),
      detail: toolchain ? 'ffuf, nuclei, nmap' : 'Unavailable'
    }
  ];

  return createPortal(
    <div className="fixed inset-0 z-[110] flex justify-end bg-slate-950/40 backdrop-blur-sm">
      <button type="button" aria-label="Close health drawer" className="absolute inset-0 cursor-default" onClick={onClose} />
      <aside className="relative h-full w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">System Health</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">API, scanner, and lab readiness</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading ? (
            <div className="py-20 flex items-center justify-center gap-2 text-sm font-bold text-slate-400">
              <span className="material-symbols-outlined animate-spin text-[20px]">autorenew</span>
              Checking system health
            </div>
          ) : (
            <>
              <section>
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Core APIs</h3>
                <div className="space-y-2">
                  {apiChecks.map(check => (
                    <div key={check.key} className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                      <div className="flex items-center gap-3">
                        <span className={`size-2 rounded-full ${check.ok ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        <span className="font-bold text-sm text-slate-800 dark:text-slate-100">{check.label}</span>
                      </div>
                      <span className="text-xs font-bold text-slate-400">{check.ok ? `${check.latency}ms` : 'Offline'}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Lab & Toolchain</h3>
                {!toolchain ? (
                  <EmptyState
                    icon="construction"
                    title="Toolchain status unavailable"
                    description="Open Toolchain & Labs for setup details."
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-2">
                    {labItems.map(item => (
                      <div key={item.label} className="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3">
                        <span className={`material-symbols-outlined text-[20px] ${item.ok ? 'text-emerald-500' : 'text-amber-500'}`}>
                          {item.ok ? 'check_circle' : 'error'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-black text-slate-900 dark:text-white">{item.label}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
};

export default SystemHealthDrawer;
