import React, { useEffect, useState } from 'react';
import { useScan } from '../context/ScanContext';

const Footer = () => {
  const { activeScans } = useScan();
  const [apiOnline, setApiOnline] = useState(null);
  const [labReady, setLabReady] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchStatus = async () => {
      try {
        const res = await fetch('http://localhost:5000/api/data/toolchain/status');
        if (!res.ok) throw new Error('Status check failed');
        const data = await res.json();
        if (cancelled) return;

        setApiOnline(true);
        setLabReady(data?.health?.length ? data.health.every((item) => item.ok) : false);
      } catch (error) {
        if (cancelled) return;
        setApiOnline(false);
        setLabReady(false);
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const activeScanCount = (activeScans || []).length;
  const statusItems = [
    {
      label: apiOnline === null ? 'API checking' : apiOnline ? 'API online' : 'API offline',
      ok: apiOnline === true,
      pending: apiOnline === null
    },
    {
      label: `${activeScanCount} active scan${activeScanCount === 1 ? '' : 's'}`,
      ok: activeScanCount === 0,
      pending: false
    },
    {
      label: labReady === null ? 'Labs checking' : labReady ? 'Labs ready' : 'Labs need attention',
      ok: labReady === true,
      pending: labReady === null
    }
  ];

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 px-6 lg:px-10 py-3">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p className="text-xs text-slate-500 dark:text-slate-500">
          © {new Date().getFullYear()} CyberGuard Infrastructure Inc. Network Vulnerability Monitoring System.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {statusItems.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
              <span className={`h-2 w-2 rounded-full ${item.pending ? 'bg-amber-400 animate-pulse' : item.ok ? 'bg-emerald-500' : 'bg-red-500'}`} />
              {item.label}
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
};

export default Footer;
