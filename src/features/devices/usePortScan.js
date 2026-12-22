import { useCallback, useEffect, useRef, useState } from 'react';
import { useScan } from '../scans/ScanContext';
import { API_ORIGIN } from '../../lib/api';

const API = `${API_ORIGIN}/api/data/scans`;
const ACTIVE = ['Pending', 'Running'];
const IDLE = { status: 'Idle', error: null, scanId: null, progress: 0 };

/**
 * Runs the full port scan of one device and keeps following it. The scan
 * outlives the page, so it is picked up again on return, on refresh, and when
 * it was started from somewhere else.
 */
const usePortScan = (device, onDone) => {
  const { addScan, fetchActiveScans } = useScan();
  const [state, setState] = useState(IDLE);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;
  const { id, ip } = device || {};
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const key = `device_port_scan_state:${user._id || user.id || 'anonymous'}:${id}`;

  const stop = useCallback(() => { clearInterval(timer.current); timer.current = null; }, []);

  /** One status check. Returns true while the scan still runs. */
  const check = useCallback(async (scanId) => {
    const res = await fetch(`${API}/${scanId}/status`);
    if (res.status === 404) { localStorage.removeItem(key); setState(IDLE); return false; }
    if (!res.ok) return true; // a hiccup, keep following
    const scan = await res.json();
    if (ACTIVE.includes(scan.status)) {
      setState({ status: 'Scanning', error: null, scanId, progress: scan.progress || 0 });
      return true;
    }
    localStorage.removeItem(key);
    if (scan.status === 'Failed') setState({ ...IDLE, status: 'Failed', error: scan.error_message || 'The port scan failed.' });
    else {
      setState({ ...IDLE, status: scan.status === 'Completed' ? 'Done' : 'Idle' });
      if (scan.status === 'Completed') await done.current();
    }
    return false;
  }, [key]);

  const follow = useCallback((scanId) => {
    stop();
    localStorage.setItem(key, JSON.stringify({ scanId, deviceId: id, target: ip, startedAt: Date.now() }));
    const tick = () => check(scanId).then((active) => { if (!active) stop(); }).catch((error) => console.error('Port scan status:', error));
    setState((now) => (now.scanId === scanId ? now : { status: 'Scanning', error: null, scanId, progress: 0 }));
    timer.current = setInterval(tick, 3000);
    tick();
  }, [check, id, ip, key, stop]);

  useEffect(() => {
    if (!id) return undefined;
    let left = false;
    const resume = async () => {
      if (timer.current) return;
      try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        if (saved?.scanId && await check(saved.scanId)) { if (!left) follow(saved.scanId); return; }
        const res = await fetch(API);
        if (!res.ok) return;
        const running = (await res.json()).find((scan) => ACTIVE.includes(scan.status) && scan.scan_type === 'Port Scan'
          && (scan.target === ip || (scan.devices || []).some((item) => String(item?._id || item) === String(id))));
        if (running && !left) follow(running._id);
      } catch (error) {
        console.error('Port scan resume:', error);
      }
    };
    resume();
    window.addEventListener('focus', resume);
    return () => { left = true; window.removeEventListener('focus', resume); stop(); };
  }, [id, ip, key, check, follow, stop]);

  const start = async () => {
    setBusy(true);
    stop();
    setState({ ...IDLE, status: 'Scanning' });
    try {
      const res = await fetch(`${API}/portscan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: ip, deviceId: id }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'The port scan could not be started.');
      follow(body.scanId);
      addScan(body.scanId);
    } catch (error) {
      localStorage.removeItem(key);
      setState({ ...IDLE, status: 'Failed', error: error.message });
    } finally { setBusy(false); }
  };

  const cancel = async () => {
    if (!state.scanId) return;
    setBusy(true);
    try {
      const res = await fetch(`${API}/${state.scanId}/cancel`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'The scan could not be stopped.');
      stop();
      localStorage.removeItem(key);
      setState(IDLE);
      await fetchActiveScans();
    } catch (error) {
      setState((now) => ({ ...now, error: error.message }));
    } finally { setBusy(false); }
  };

  return { ...state, busy, start, cancel };
};

export default usePortScan;
