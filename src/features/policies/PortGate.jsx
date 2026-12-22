import React from 'react';
import { useNavigate } from 'react-router-dom';
import SeverityMark from '../../ui/SeverityMark';
import { ICON_BUTTON } from '../../ui/controls';

const MAX_DOTS = 12;
const FILL = { critical: 'bg-severity-critical', high: 'bg-severity-high', medium: 'bg-severity-medium', low: 'bg-severity-low' };

/**
 * One port drawn as a gate in a wall. Devices with the port open queue on the
 * left. An allowed port has an opening and the line runs through; a closed one
 * has a shut bar and the devices pile up against it.
 */
const PortGate = ({ policy, devices, closed, canEdit, onEdit, onDelete }) => {
  const navigate = useNavigate();
  const restricted = !closed && /vpn/i.test(policy.status);
  const risk = (policy.violation_risk_level || 'High').toLowerCase();
  const count = devices.length;
  const verdict = closed
    ? count ? `${count} ${count === 1 ? 'device breaks' : 'devices break'} this` : 'Nothing is trying to use it'
    : count ? `${count} ${count === 1 ? 'device passes' : 'devices pass'} through` : 'Open, but nothing uses it';

  return (
    <li
      id={`policy-${(policy.policyId || '').replace('#', '')}`}
      className="grid scroll-mt-24 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 transition-colors duration-500 hover:bg-slate-50 dark:hover:bg-slate-800/30 sm:px-6 lg:grid-cols-[8.5rem_minmax(0,1fr)_minmax(0,15rem)_auto]"
    >
      <div className="py-4 lg:py-0">
        <p className="font-mono text-xl font-medium leading-6 text-slate-900 dark:text-white">{policy.port}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400" title={policy.protocol}>{policy.protocol}</p>
      </div>

      <div className="relative order-3 col-span-2 h-14 lg:order-none lg:col-span-1 lg:h-[76px]">
        {/* the wall, continuous from row to row */}
        <span className="absolute inset-y-0 left-1/2 w-3 -translate-x-1/2 bg-slate-200 dark:bg-slate-700" />
        {/* the traffic line */}
        <span className={`absolute left-0 top-1/2 h-0.5 -translate-y-1/2 ${closed ? `right-1/2 mr-1.5 ${count ? FILL[risk] : 'bg-slate-300 dark:bg-slate-600'}` : `right-0 ${count ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}`} />
        {/* the gate */}
        {closed ? (
          <span className="absolute left-1/2 top-1/2 h-10 w-3 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-slate-800 dark:bg-slate-200" />
        ) : (
          <>
            <span className="absolute left-1/2 top-1/2 h-9 w-3 -translate-x-1/2 -translate-y-1/2 border-y-2 border-slate-800 dark:border-slate-200 bg-white dark:bg-slate-900" />
            <span className={`absolute left-1/2 right-0 top-1/2 h-0.5 -translate-y-1/2 ${count ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`} style={{ marginLeft: -6 }} />
            <span className={`material-symbols-outlined absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/3 text-[20px] ${count ? 'text-emerald-700 dark:text-emerald-500' : 'text-slate-400'}`}>chevron_right</span>
          </>
        )}
        <div className="absolute inset-y-0 left-0 right-1/2 mr-4 flex items-center justify-end gap-0.5">
          {count > MAX_DOTS && <span className="mr-1 bg-white dark:bg-slate-900 px-1 font-mono text-xs text-slate-600 dark:text-slate-300">+{count - MAX_DOTS}</span>}
          {devices.slice(0, MAX_DOTS).map((device) => (
            <button
              key={device._id}
              type="button"
              onClick={() => navigate(`/discovery/${device._id}`, { state: { from: '/policies', fromLabel: 'Policies' } })}
              title={`${device.hostname || 'Unknown host'}, ${device.ip_address}`}
              aria-label={`Open ${device.hostname || 'device'}, ${device.ip_address}`}
              className="group -my-2 flex h-9 w-4 shrink-0 items-center justify-center"
            >
              <span className={`h-3.5 w-3.5 rounded-[3px] border-2 border-white dark:border-slate-900 transition-transform group-hover:-translate-y-0.5 ${closed ? FILL[risk] : 'bg-emerald-600 dark:bg-emerald-500'}`} />
            </button>
          ))}
        </div>
      </div>

      <div className="order-4 col-span-2 min-w-0 pb-4 lg:order-none lg:col-span-1 lg:pb-0">
        <p className={`text-sm font-medium ${count || !closed ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
          {closed ? 'Closed' : restricted ? policy.status : 'Allowed'}
          <span className="font-normal text-slate-600 dark:text-slate-300">. {verdict}</span>
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400" title={policy.lastModified}>
          <span className="flex items-center gap-1.5">{closed && <SeverityMark severity={risk} className="!h-2 !w-2" />}{policy.violation_risk_level} risk</span>
          <span className="font-mono">{policy.policyId}</span>
          <span>{policy.changed}</span>
        </p>
      </div>

      <div className="flex w-10 justify-end lg:w-20">
        {canEdit && (
          <>
            <button type="button" className={ICON_BUTTON} onClick={() => onEdit(policy)} aria-label={`Edit policy for port ${policy.port}`} title="Edit"><span className="material-symbols-outlined text-[18px]">edit</span></button>
            <button type="button" className={`${ICON_BUTTON} hover:text-red-600 dark:hover:text-red-400`} onClick={() => onDelete(policy)} aria-label={`Delete policy for port ${policy.port}`} title="Delete"><span className="material-symbols-outlined text-[18px]">delete</span></button>
          </>
        )}
      </div>
    </li>
  );
};

export default PortGate;
