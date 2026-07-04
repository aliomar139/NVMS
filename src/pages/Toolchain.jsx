import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useScan } from '../context/ScanContext';
import { useToast } from '../context/ToastContext';
import { PageSkeleton } from '../components/ui/Skeleton';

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
  const actionLoadingRef = useRef(null);
  const scanRunningRef = useRef(false);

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

  const completeSetup = async () => {
    setActionLoading('complete');
    try {
      const res = await fetch(`${API_BASE}/toolchain/setup-complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id || user._id })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Could not complete setup');
      const updatedUser = {
        ...user,
        ...payload.user,
        id: payload.user._id || payload.user.id || user.id
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      window.dispatchEvent(new Event('userUpdated'));
      showToast({ type: 'success', message: 'Environment setup completed. Features are now unlocked.' });
    } catch (error) {
      showToast({ type: 'error', message: error.message });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-slate-900 dark:text-slate-100 text-3xl font-black tracking-tight">
            Toolchain & Lab Environment
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-base mt-1">
            Verify scanner dependencies, lab containers, and demo readiness from one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={fetchStatus}
            disabled={loading || actionLoading}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            <span className={`material-symbols-outlined text-[18px] ${loading ? 'animate-spin' : ''}`}>refresh</span>
            Refresh
          </button>
          <button
            onClick={() => runAction('demo', '/toolchain/demo/start')}
            disabled={!!actionLoading || demoReady}
            className="px-4 py-2 rounded-lg bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2"
            title={demoReady ? 'Demo environment is already running' : 'Start labs and ZAP if needed'}
          >
            <span className={`material-symbols-outlined text-[18px] ${actionLoading === 'demo' ? 'animate-spin' : ''}`}>play_circle</span>
            {demoReady ? 'Demo Environment Running' : 'Run Demo Environment'}
          </button>
        </div>
      </div>

      {user.environment_setup_required === true && user.environment_setup_completed !== true && (
        <div className="p-5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-300 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined mt-0.5">lock</span>
            <div>
              <p className="font-black">First-use setup is required</p>
              <p className="text-sm opacity-80">All other features are locked until the local lab and scanner environment is ready.</p>
            </div>
          </div>
          <button
            onClick={completeSetup}
            disabled={!!actionLoading || !data || data.readiness.ready !== data.readiness.total}
            className="px-4 py-2 rounded-lg bg-amber-600 text-white font-bold text-sm hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 justify-center"
          >
            <span className={`material-symbols-outlined text-[18px] ${actionLoading === 'complete' ? 'animate-spin' : ''}`}>verified</span>
            Complete Setup
          </button>
        </div>
      )}

      {loading && !data ? (
        <PageSkeleton rows={4} />
      ) : data && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-slate-400">Readiness</p>
                  <h2 className="text-3xl font-black text-slate-900 dark:text-white mt-1">{readinessPercent}%</h2>
                </div>
                <div className="size-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-3xl">fact_check</span>
                </div>
              </div>
              <div className="h-2 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden">
                <div className="h-full bg-primary transition-all" style={{ width: `${readinessPercent}%` }} />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
                {data.readiness.ready} of {data.readiness.total} checks are ready.
              </p>
            </div>

            <div className="lg:col-span-2 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-black text-slate-900 dark:text-white">Health Checks</h2>
                <span className="text-xs font-bold text-slate-400 uppercase">Live Status</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.health.map(item => (
                  <div key={item.key} className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                    <span className={`material-symbols-outlined text-[20px] ${item.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {item.ok ? 'check_circle' : 'error'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{item.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={item.detail}>{item.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">construction</span>
                Installed Tools
              </h2>
              <button onClick={copyCommands} className="text-xs font-bold px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                Copy Install Commands
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/40">
                  <tr>
                    <th className="px-6 py-3 text-xs font-black uppercase text-slate-400">Tool</th>
                    <th className="px-6 py-3 text-xs font-black uppercase text-slate-400">Status</th>
                    <th className="px-6 py-3 text-xs font-black uppercase text-slate-400">Version</th>
                    <th className="px-6 py-3 text-xs font-black uppercase text-slate-400">Purpose</th>
                    <th className="px-6 py-3 text-xs font-black uppercase text-slate-400 text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.tools.map(tool => (
                    <tr key={tool.key}>
                      <td className="px-6 py-4 font-bold text-slate-900 dark:text-slate-100">{tool.name}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded-md border text-[10px] font-black uppercase ${statusTone(tool.installed)}`}>
                          {tool.installed ? 'Installed' : 'Missing'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs font-mono text-slate-500 dark:text-slate-400 max-w-xs truncate" title={tool.version || tool.error || ''}>
                        {tool.version || 'Not detected'}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{tool.purpose}</td>
                      <td className="px-6 py-4 text-right">
                        <a href={tool.downloadUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary font-bold text-sm hover:underline">
                          Link
                          <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between gap-4 mb-5">
                <h2 className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary">deployed_code</span>
                  Lab Containers
                </h2>
                <button
                  onClick={() => runAction('labs', '/toolchain/labs/start')}
                  disabled={!!actionLoading || labsRunning}
                  className="px-3 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2"
                  title={labsRunning ? 'Lab containers are already running' : 'Start lab containers'}
                >
                  <span className={`material-symbols-outlined text-[16px] ${actionLoading === 'labs' ? 'animate-spin' : ''}`}>play_arrow</span>
                  {labsRunning ? 'Labs Running' : 'Start Labs'}
                </button>
              </div>
              <div className="space-y-3">
                {data.containers.map(container => (
                  <div key={container.key} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-black text-slate-900 dark:text-slate-100">{container.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{container.image}</p>
                      </div>
                      <span className={`px-2 py-1 rounded-md border text-[10px] font-black uppercase ${statusTone(container.running)}`}>
                        {container.running ? 'Running' : 'Stopped'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-3 gap-3">
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{container.status}</span>
                      <a href={container.url} target="_blank" rel="noreferrer" className="text-xs font-bold text-primary hover:underline">Open</a>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm">
              <div className="flex items-center justify-between gap-4 mb-5">
                <h2 className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary">policy</span>
                  Scanner Services
                </h2>
                <button
                  onClick={() => zapOnline
                    ? runAction('zap-stop', '/toolchain/zap/stop')
                    : runAction('zap', '/toolchain/zap/start')}
                  disabled={!!actionLoading || (zapStarting && !zapOnline)}
                  className={`px-3 py-2 rounded-lg text-white text-xs font-bold disabled:opacity-50 flex items-center gap-2 ${zapOnline ? 'bg-rose-600 hover:bg-rose-700' : 'bg-primary hover:bg-primary/90'}`}
                  title={zapOnline ? 'Stop the ZAP scanner engine' : zapStarting ? 'ZAP is starting — usually online within 10-20 seconds' : 'Start the ZAP scanner engine (headless daemon)'}
                >
                  <span className={`material-symbols-outlined text-[16px] ${(actionLoading === 'zap' || actionLoading === 'zap-stop' || (zapStarting && !zapOnline)) ? 'animate-spin' : ''}`}>
                    {actionLoading === 'zap-stop' ? 'progress_activity' : zapOnline ? 'stop' : zapStarting ? 'progress_activity' : 'play_arrow'}
                  </span>
                  {actionLoading === 'zap-stop' ? 'Stopping…' : zapOnline ? 'Stop ZAP' : zapStarting ? 'Starting…' : 'Start ZAP'}
                </button>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-black text-slate-900 dark:text-slate-100">OWASP ZAP API</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{data.zap.host}:{data.zap.port}</p>
                  </div>
                  <span className={`px-2 py-1 rounded-md border text-[10px] font-black uppercase ${statusTone(data.zap.online)}`}>
                    {data.zap.online ? 'Online' : 'Offline'}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                    <p className="font-bold text-slate-400 uppercase">Version</p>
                    <p className="font-mono text-slate-700 dark:text-slate-200 mt-1">{data.zap.version || 'Not detected'}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                    <p className="font-bold text-slate-400 uppercase">API Key</p>
                    <p className="font-mono text-slate-700 dark:text-slate-200 mt-1">{data.zap.apiKeyConfigured ? 'Configured' : 'Not set'}</p>
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Manual Fallback</h3>
                <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-xs overflow-x-auto">{`docker start dvwa
docker start juice-shop
"C:\\Tools\\ZAP\\Zed Attack Proxy\\ZAP.exe"`}</pre>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default Toolchain;
