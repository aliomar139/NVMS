import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
import { useToast } from '../context/ToastContext';
import { PageSkeleton } from '../components/ui/Skeleton';
const { canAccessFeature } = require('../shared/rbac');

const API_BASE = 'http://localhost:5000/api/data';

const statusTone = (ok) => ok
  ? 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
  : 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20';

const Toolchain = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [zapStarting, setZapStarting] = useState(false);
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || '{}'));
  const { activeScans } = useScan();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const actionLoadingRef = useRef(null);
  const scanRunningRef = useRef(false);
  const canManageToolchain = canAccessFeature(user, 'toolchain');

  useEffect(() => {
    actionLoadingRef.current = actionLoading;
  }, [actionLoading]);

  useEffect(() => {
    scanRunningRef.current = (activeScans || []).length > 0;
  }, [activeScans]);

  const zapOnline = data?.zap?.online === true;

  // Once ZAP reports online, clear the transient "starting" indicator.
  useEffect(() => {
    if (zapOnline) setZapStarting(false);
  }, [zapOnline]);

  const fetchStatus = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/toolchain/status`);
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Failed to load toolchain status');
      setData(payload);
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (actionLoadingRef.current || scanRunningRef.current) return;
      fetchStatus({ silent: true });
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  const scheduleStartupChecks = useCallback(() => {
    // ZAP desktop can take 60-90s+ to bind its API, so keep re-checking well
    // past the first minute — otherwise a slow-but-successful launch shows as
    // "Offline" and looks like it never opened.
    const delays = [3000, 8000, 15000, 30000, 45000, 60000, 75000, 90000, 110000, 130000];
    const timers = delays.map(delay => setTimeout(() => {
      if (actionLoadingRef.current || scanRunningRef.current) return;
      fetchStatus({ silent: true });
    }, delay));
    return () => timers.forEach(clearTimeout);
  }, [fetchStatus]);

  const readinessPercent = useMemo(() => {
    if (!data?.readiness?.total) return 0;
    return Math.round((data.readiness.ready / data.readiness.total) * 100);
  }, [data]);

  const labsRunning = data?.containers?.length > 0 && data.containers.every(container => container.running);
  const demoReady = data?.health?.length > 0 && data.health.every(item => item.ok);

  const runAction = async (key, endpoint) => {
    setActionLoading(key);
    try {
      const res = await fetch(`${API_BASE}${endpoint}`, { method: 'POST' });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Action failed');
      showToast({ type: 'success', message: payload.message || 'Action requested.' });
      if (key === 'zap' || key === 'demo') setZapStarting(true);
      await fetchStatus();
      scheduleStartupChecks();
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    } finally {
      setActionLoading(null);
    }
  };

  const copyCommands = async () => {
    const commands = (data?.installCommands || []).map(item => item.command).join('\n');
    await navigator.clipboard.writeText(commands);
    showToast({ type: 'success', message: 'Install commands copied to clipboard.' });
  };

  const finishSetup = async ({ skip = false } = {}) => {
    setActionLoading(skip ? 'skip' : 'complete');
    try {
      const res = await fetch(`${API_BASE}/toolchain/${skip ? 'setup-skip' : 'setup-complete'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id || user._id })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || (skip ? 'Could not skip setup' : 'Could not complete setup'));
      const updatedUser = {
        ...user,
        ...payload.user,
        id: payload.user._id || payload.user.id || user.id
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      window.dispatchEvent(new Event('userUpdated'));
      showToast({ type: 'success', message: skip ? 'Setup skipped. Some scans need tools that are not installed yet.' : 'Environment setup completed.' });
      if (skip) navigate('/dashboard');
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
            Toolchain & Lab Environment
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Verify scanner dependencies, lab containers, and demo readiness from one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={fetchStatus}
            disabled={loading || actionLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
          >
            <span className={`material-symbols-outlined text-[18px] ${loading ? 'animate-spin' : ''}`}>refresh</span>
            Refresh
          </button>
          {canManageToolchain && (
            <button
              onClick={() => runAction('demo', '/toolchain/demo/start')}
              disabled={!!actionLoading || demoReady}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25 disabled:opacity-50"
              title={demoReady ? 'Demo environment is already running' : 'Start labs and ZAP if needed'}
            >
              <span className={`material-symbols-outlined text-[18px] ${actionLoading === 'demo' ? 'animate-spin' : ''}`}>play_circle</span>
              {demoReady ? 'Demo Environment Running' : 'Run Demo Environment'}
            </button>
          )}
        </div>
      </div>

      {user.environment_setup_required === true && user.environment_setup_completed !== true && (
        <div className="p-5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-300 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined mt-0.5">construction</span>
            <div>
              <p className="font-bold">Set up your scanning tools</p>
              <p className="text-sm opacity-80">You can skip this for now. Scans that need a missing tool will not run until it is installed.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            onClick={() => finishSetup({ skip: true })}
            disabled={!!actionLoading}
            className="inline-flex items-center justify-center rounded-lg border border-amber-300 dark:border-amber-500/40 px-4 py-2 text-sm font-semibold hover:bg-amber-100 dark:hover:bg-amber-500/10 transition-colors disabled:opacity-50"
          >
            {actionLoading === 'skip' ? 'Skipping…' : 'Skip for now'}
          </button>
          <button
            onClick={() => finishSetup()}
            disabled={!!actionLoading || !data || data.readiness.ready !== data.readiness.total}
            className="inline-flex items-center gap-2 justify-center rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className={`material-symbols-outlined text-[18px] ${actionLoading === 'complete' ? 'animate-spin' : ''}`}>verified</span>
            Complete Setup
          </button>
          </div>
        </div>
      )}

      {loading && !data ? (
        <PageSkeleton rows={4} />
      ) : data && (
        <>
          <section className="space-y-4">
            <SectionLabel>Overview</SectionLabel>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Readiness</p>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">{readinessPercent}%</h2>
                  </div>
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
                    <span className="material-symbols-outlined text-[22px]">fact_check</span>
                  </div>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden">
                  <div className="h-full bg-primary transition-all" style={{ width: `${readinessPercent}%` }} />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
                  {data.readiness.ready} of {data.readiness.total} checks are ready.
                </p>
              </div>

              <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bold text-slate-900 dark:text-white">Health Checks</h2>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Live Status</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data.health.map(item => (
                    <div key={item.key} className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                      <span className={`material-symbols-outlined text-[20px] ${item.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {item.ok ? 'check_circle' : 'error'}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{item.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={item.detail}>{item.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <SectionLabel>Scanner Tools</SectionLabel>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary">construction</span>
                  Installed Tools
                </h2>
                <button onClick={copyCommands} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                  Copy Install Commands
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60">
                    <tr>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Tool</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Status</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Version</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Purpose</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400 text-right">Download</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                    {data.tools.map(tool => (
                      <tr key={tool.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-4 font-semibold text-slate-900 dark:text-slate-100">{tool.name}</td>
                        <td className="px-4 py-4">
                          <span className={`px-2 py-1 rounded-md border text-[10px] font-bold uppercase ${statusTone(tool.installed)}`}>
                            {tool.installed ? 'Installed' : 'Missing'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-xs font-mono text-slate-500 dark:text-slate-400 max-w-xs truncate tabular-nums" title={tool.version || tool.error || ''}>
                          {tool.version || 'Not detected'}
                        </td>
                        <td className="px-4 py-4 text-sm text-slate-500 dark:text-slate-400">{tool.purpose}</td>
                        <td className="px-4 py-4 text-right">
                          <a href={tool.downloadUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary font-semibold text-sm hover:underline">
                            Link
                            <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <SectionLabel>Lab Readiness</SectionLabel>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 p-6 shadow-sm">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary">deployed_code</span>
                    Lab Containers
                  </h2>
                  {canManageToolchain && (
                    <button
                      onClick={() => runAction('labs', '/toolchain/labs/start')}
                      disabled={!!actionLoading || labsRunning}
                      className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25 disabled:opacity-50"
                      title={labsRunning ? 'Lab containers are already running' : 'Start lab containers'}
                    >
                      <span className={`material-symbols-outlined text-[16px] ${actionLoading === 'labs' ? 'animate-spin' : ''}`}>play_arrow</span>
                      {labsRunning ? 'Labs Running' : 'Start Labs'}
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {data.containers.map(container => (
                    <div key={container.key} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">{container.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{container.image}</p>
                        </div>
                        <span className={`px-2 py-1 rounded-md border text-[10px] font-bold uppercase ${statusTone(container.running)}`}>
                          {container.running ? 'Running' : 'Stopped'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-3 gap-3">
                        <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{container.status}</span>
                        <a href={container.url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary hover:underline">Open</a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 p-6 shadow-sm">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary">policy</span>
                    Scanner Services
                  </h2>
                  {canManageToolchain && (
                  <button
                    onClick={() => zapOnline
                      ? runAction('zap-stop', '/toolchain/zap/stop')
                      : runAction('zap', '/toolchain/zap/start')}
                    disabled={!!actionLoading || (zapStarting && !zapOnline)}
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold text-white transition-colors shadow-sm disabled:opacity-50 ${zapOnline ? 'bg-red-500 hover:bg-red-600 shadow-red-500/25' : 'bg-primary hover:bg-primary/90 shadow-primary/25'}`}
                    title={zapOnline ? 'Stop the ZAP scanner engine' : zapStarting ? 'ZAP is starting — usually online within 10-20 seconds' : 'Start the ZAP scanner engine (headless daemon)'}
                  >
                    <span className={`material-symbols-outlined text-[16px] ${(actionLoading === 'zap' || actionLoading === 'zap-stop' || (zapStarting && !zapOnline)) ? 'animate-spin' : ''}`}>
                      {actionLoading === 'zap-stop' ? 'progress_activity' : zapOnline ? 'stop' : zapStarting ? 'progress_activity' : 'play_arrow'}
                    </span>
                    {actionLoading === 'zap-stop' ? 'Stopping…' : zapOnline ? 'Stop ZAP' : zapStarting ? 'Starting…' : 'Start ZAP'}
                  </button>
                  )}
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">OWASP ZAP API</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{data.zap.host}:{data.zap.port}</p>
                    </div>
                    <span className={`px-2 py-1 rounded-md border text-[10px] font-bold uppercase ${statusTone(data.zap.online)}`}>
                      {data.zap.online ? 'Online' : 'Offline'}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                      <p className="font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Version</p>
                      <p className="font-mono text-slate-700 dark:text-slate-200 mt-1">{data.zap.version || 'Not detected'}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                      <p className="font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">API Key</p>
                      <p className="font-mono text-slate-700 dark:text-slate-200 mt-1">{data.zap.apiKeyConfigured ? 'Configured' : 'Not set'}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3">Manual Fallback</h3>
                  <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-xs overflow-x-auto">{`docker start dvwa
docker start juice-shop
"C:\\Tools\\ZAP\\Zed Attack Proxy\\ZAP.exe"`}</pre>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

export default Toolchain;
