import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { PRIMARY, SECONDARY, SURFACE } from '../components/ui/controls';
import PatchBay, { readyCapabilities } from '../components/toolchain/PatchBay';
const { canAccessFeature } = require('../shared/rbac');

const API_BASE = 'http://localhost:5000/api/data';

// A machine you can switch on: name, address, and one switch.
const Machine = ({ name, meta, on, state, link, children }) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
    <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${on ? 'bg-emerald-600 dark:bg-emerald-500' : 'border-2 border-slate-400 dark:border-slate-500'}`} />
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium text-slate-900 dark:text-white">{name}</p>
      <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400" title={meta}>{meta}</p>
    </div>
    <span className="text-sm text-slate-600 dark:text-slate-300">{state}</span>
    {on && link && <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center text-sm font-medium text-primary hover:underline">Open</a>}
    {children}
  </li>
);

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

  const copy = async (text, message) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast({ type: 'success', message });
    } catch {
      showToast({ type: 'error', message: 'The browser blocked copying. Select the command and copy it by hand.' });
    }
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

  const tools = data?.tools || [];
  const missing = tools.filter((tool) => !tool.installed);
  const [ready, total] = readyCapabilities(tools);
  const needsSetup = user.environment_setup_required === true && user.environment_setup_completed !== true;
  // Tools and labs have their own places below; what is left is the ground everything stands on.
  const base = (data?.health || []).filter((item) => ['backend', 'mongodb', 'wordlist'].includes(item.key));

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Toolchain and labs" description="CyberGuard drives other security tools. Follow a line to see what each one gives you.">
        <button type="button" onClick={() => fetchStatus()} disabled={loading || !!actionLoading} className={SECONDARY}>
          <span className={`material-symbols-outlined text-[18px] ${loading ? 'animate-spin' : ''}`}>refresh</span>
          Check again
        </button>
      </PageHeader>

      {needsSetup && (
        <section className="flex flex-col gap-4 rounded-xl border border-primary/40 bg-primary/5 dark:bg-primary/10 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-medium text-slate-900 dark:text-white">Set up your scanning tools</h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">You can skip this for now. Scans that need a missing tool will not run until it is installed.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" onClick={() => finishSetup({ skip: true })} disabled={!!actionLoading} className={SECONDARY}>{actionLoading === 'skip' ? 'Skipping…' : 'Skip for now'}</button>
            <button type="button" onClick={() => finishSetup()} disabled={!!actionLoading || !data || data.readiness.ready !== data.readiness.total} title={data && data.readiness.ready !== data.readiness.total ? 'Available once every tool and lab is ready' : undefined} className={PRIMARY}>{actionLoading === 'complete' ? 'Saving…' : 'Complete setup'}</button>
          </div>
        </section>
      )}

      {!data && !loading ? (
        <div className={SURFACE}><EmptyState icon="sync_problem" title="Tools could not be checked" description="The server did not answer. Check that the backend is running." secondaryLabel="Try again" onSecondary={() => fetchStatus()} /></div>
      ) : !data ? (
        <div className={`${SURFACE} grid gap-3 p-6 md:grid-cols-2 md:gap-x-[20%]`} aria-label="Checking tools">{Array.from({ length: 12 }, (_, index) => <Skeleton key={index} className="h-14" />)}</div>
      ) : (
        <>
          <section className={`${SURFACE} p-5 sm:p-7`}>
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-medium text-slate-900 dark:text-white">{ready === total ? 'Everything is connected' : `${ready} of ${total} abilities are connected`}</h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{missing.length ? `Missing: ${missing.map((tool) => tool.name).join(', ')}. Open a tool for its install command.` : 'All tools were found on this computer.'}</p>
              </div>
              {missing.length > 0 && <button type="button" className={SECONDARY} onClick={() => copy(missing.map((tool) => tool.installCommand).join('\n'), 'Install commands for the missing tools copied.')}><span className="material-symbols-outlined text-[18px]">content_copy</span>Copy missing installs</button>}
            </div>
            <PatchBay tools={tools} onCopy={copy} />
          </section>

          <section className={`${SURFACE} grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]`}>
            <div className="p-5 sm:p-6">
              <div className="mb-1 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-medium text-slate-900 dark:text-white">Switch on</h2>
                  <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Services that only run when you need them.</p>
                </div>
                {canManageToolchain && (
                  <button type="button" onClick={() => runAction('demo', '/toolchain/demo/start')} disabled={!!actionLoading || demoReady} className={PRIMARY}>
                    {actionLoading === 'demo' ? 'Starting…' : demoReady ? 'Everything is running' : 'Start everything'}
                  </button>
                )}
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                <Machine name="OWASP ZAP" meta={`${data.zap.host}:${data.zap.port}${data.zap.version ? `, version ${data.zap.version}` : ''}, API key ${data.zap.apiKeyConfigured ? 'set' : 'not set'}`} on={zapOnline} state={actionLoading === 'zap-stop' ? 'Stopping…' : zapOnline ? 'Online' : zapStarting ? 'Starting, up to two minutes' : 'Offline'}>
                  {canManageToolchain && (
                    <button type="button" className={SECONDARY} disabled={!!actionLoading || (zapStarting && !zapOnline)} onClick={() => (zapOnline ? runAction('zap-stop', '/toolchain/zap/stop') : runAction('zap', '/toolchain/zap/start'))}>{zapOnline ? 'Stop ZAP' : 'Start ZAP'}</button>
                  )}
                </Machine>
                {data.containers.map((container) => <Machine key={container.key} name={`${container.name} lab`} meta={container.image} on={container.running} state={container.running ? 'Running' : container.status} link={container.url} />)}
              </ul>
              {canManageToolchain && (
                <button type="button" style={{ marginTop: 8 }} onClick={() => runAction('labs', '/toolchain/labs/start')} disabled={!!actionLoading || labsRunning} className={SECONDARY}>{actionLoading === 'labs' ? 'Starting labs…' : labsRunning ? 'Labs are running' : 'Start both labs'}</button>
              )}
            </div>
            <div className="border-t border-slate-200 dark:border-slate-800 p-5 sm:p-6 lg:border-l lg:border-t-0">
              <h2 className="text-base font-medium text-slate-900 dark:text-white">Underneath</h2>
              <dl className="mt-3 space-y-3">
                {base.map((item) => (
                  <div key={item.key} className="flex items-start gap-3">
                    <span className={`material-symbols-outlined text-[20px] ${item.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{item.ok ? 'check' : 'close'}</span>
                    <div className="min-w-0"><dt className="text-sm text-slate-900 dark:text-white">{item.label}</dt><dd className="break-all text-xs text-slate-500 dark:text-slate-400">{item.detail}</dd></div>
                  </div>
                ))}
              </dl>
              <details className="group mt-6 border-t border-slate-200 dark:border-slate-800 pt-4">
                <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between text-sm font-medium text-slate-900 dark:text-white">Start them by hand<span className="material-symbols-outlined text-[18px] text-slate-500 transition-transform group-open:rotate-180">expand_more</span></summary>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-100 dark:bg-slate-800 p-4 font-mono text-xs leading-relaxed text-slate-900 dark:text-slate-100">{`docker start dvwa
docker start juice-shop
"C:\\Tools\\ZAP\\Zed Attack Proxy\\ZAP.exe"`}</pre>
              </details>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default Toolchain;
