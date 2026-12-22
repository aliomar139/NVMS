import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { canAccessFeature } from '../../../shared/rbac.js';
import { API_ORIGIN } from '../../lib/api';

// Tells the user up front when the scanners behind a page are not ready.
// `requires` lists toolchain keys: a tool key, or "zap-online" for the ZAP API.
const MissingToolsNotice = ({ requires }) => {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_ORIGIN}/api/data/toolchain/status`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (!cancelled) setStatus(data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!status) return null;

  const missing = requires.flatMap(key => {
    if (key === 'zap-online') return status.zap?.online ? [] : ['OWASP ZAP is not running'];
    const tool = (status.tools || []).find(item => item.key === key);
    return !tool || tool.installed ? [] : [`${tool.name} is not installed`];
  });
  if (missing.length === 0) return null;

  const user = JSON.parse(localStorage.getItem('user') || '{}');

  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
      <p>{missing.join(', ')}. Scans that need it will fail.</p>
      {canAccessFeature(user, 'toolchain')
        ? <Link to="/toolchain" className="font-medium underline underline-offset-2">Open tools</Link>
        : <span>Ask an administrator to set it up.</span>}
    </div>
  );
};

export default MissingToolsNotice;
