import React, { useEffect, useState } from 'react';
import { API_ORIGIN } from '../lib/api';

// Quiet API / lab status at the foot of the sidebar.
const SystemStatus = () => {
  const [apiOnline, setApiOnline] = useState(null);
  const [labReady, setLabReady] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const fetchStatus = async () => {
      try {
        const res = await fetch(`${API_ORIGIN}/api/data/toolchain/status`);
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

  const items = [
    { label: apiOnline === null ? 'Checking API' : apiOnline ? 'API online' : 'API offline', dot: apiOnline === null ? 'bg-slate-400' : apiOnline ? 'bg-emerald-500' : 'bg-red-500' },
    { label: labReady === null ? 'Checking tools' : labReady ? 'All tools ready' : 'Some tools missing', dot: labReady === null ? 'bg-slate-400' : labReady ? 'bg-emerald-500' : 'bg-amber-500' }
  ];

  return (
    <ul className="space-y-1.5 px-5 pt-4 text-xs text-slate-500 dark:text-slate-400" aria-label="System status">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2.5">
          <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
          {item.label}
        </li>
      ))}
    </ul>
  );
};

export default SystemStatus;
