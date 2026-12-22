import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Panel from '../../ui/Panel';
import { API_ORIGIN } from '../../lib/api';

const ComplianceWidget = ({ refreshKey = 0 }) => {
  const navigate = useNavigate();
  const [data, setData] = useState({ score: 100, compliantDevices: 0, nonCompliantDevices: 0, totalDevices: 0, activePolicies: 0, violations: [] });
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!hasLoaded) setLoading(true);
    fetch(`${API_ORIGIN}/api/data/dashboard/compliance`)
      .then(res => {
        if (!res.ok) throw new Error('Failed to load compliance score');
        return res.json();
      })
      .then(result => {
        setData({ activePolicies: 0, violations: [], ...result });
        setError(false);
        setHasLoaded(true);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to fetch compliance score', err);
        setError(true);
        setHasLoaded(true);
        setLoading(false);
      });
  }, [refreshKey]);

  const noPolicies = !loading && (data.activePolicies || 0) === 0;

  const share = (count) => `${(count / Math.max(1, data.totalDevices)) * 100}%`;
  const rule = 'A device complies when no port is open that a "Closed" policy forbids, and no required "Open" port is missing.';

  return (
    <Panel
      className="h-full"
      title="Policy compliance"
      action={<button type="button" onClick={() => navigate('/policies')} className="text-sm font-medium text-primary hover:underline underline-offset-4">Policies</button>}
    >
      {loading ? (
        <div className="h-32 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      ) : error ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">Compliance could not be loaded. Refresh to try again.</p>
      ) : noPolicies || data.totalDevices === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {noPolicies ? 'Add a port policy to start checking devices against it.' : 'Compliance is measured once devices have been discovered.'}
        </p>
      ) : (
        <>
          <p className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">{data.score}%</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400" title={rule}>
            {data.compliantDevices} of {data.totalDevices} devices meet {data.activePolicies === 1 ? 'the policy' : `all ${data.activePolicies} policies`}
          </p>
          {data.totalDevices <= 80 ? (
            <div className="mt-4 flex flex-wrap gap-1.5" aria-hidden="true">
              {Array.from({ length: data.totalDevices }, (_, i) => (
                <span key={i} className={`h-4 w-4 rounded-sm ${i < data.nonCompliantDevices ? 'bg-severity-critical' : 'bg-slate-300 dark:bg-slate-600'}`} />
              ))}
            </div>
          ) : (
            <div className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded" aria-hidden="true">
              {data.nonCompliantDevices > 0 && <div className="bg-severity-critical" style={{ width: share(data.nonCompliantDevices) }} />}
              <div className="flex-1 bg-slate-300 dark:bg-slate-600" />
            </div>
          )}
          {(data.violations || []).length > 0 && (
            <ul className="-mx-3 mt-4 max-h-44 overflow-y-auto">
              {data.violations.map((v) => (
                <li key={v.deviceId}>
                  <button
                    type="button"
                    onClick={() => navigate(`/discovery/${v.deviceId}`, { state: { from: '/dashboard', fromLabel: 'Overview' } })}
                    className="w-full rounded-lg px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{v.hostname || v.ip} <span className="font-mono text-xs font-normal text-slate-500 dark:text-slate-400">{v.hostname ? v.ip : ''}</span></span>
                    <span className="block truncate text-sm text-slate-500 dark:text-slate-400">{v.reasons[0]?.detail}{v.reasons.length > 1 ? ` and ${v.reasons.length - 1} more` : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
};

export default ComplianceWidget;
