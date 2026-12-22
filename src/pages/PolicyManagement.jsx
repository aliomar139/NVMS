import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import PolicyForm from '../components/policies/PolicyForm';
import PortGate from '../components/policies/PortGate';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/Skeleton';
import { DANGER, FIELD, SURFACE } from '../components/ui/controls';
import { useToast } from '../context/ToastContext';
import { shortDate } from '../utils/dates';
const { canManagePolicies } = require('../shared/rbac');
const { isBlockingPolicy, policyMatchesPort, breaksPolicy } = require('../shared/policyRules');

const API = 'http://localhost:5000/api/data';
const POLICY_SEARCH_STORAGE_KEY = 'policy_management_search';

const toView = (policy) => ({
  id: policy._id,
  policyId: policy.policy_id,
  port: policy.port,
  protocol: policy.protocol,
  status: policy.status,
  violation_risk_level: policy.violation_risk_level || 'High',
  // Older records only have a free-text stamp.
  changed: policy.last_modified_at ? `${policy.last_action || 'Modified'} ${shortDate(policy.last_modified_at)}` : policy.last_modified || '',
  lastModified: policy.last_modified_at ? `${policy.last_action || 'Modified'} ${new Date(policy.last_modified_at).toLocaleString()}` : policy.last_modified || '',
});

/** Devices this rule is about: the offenders of a closed port, the users of an open one. */
const devicesFor = (policy, devices) => (isBlockingPolicy(policy)
  ? devices.filter((device) => breaksPolicy(device, policy))
  : devices.filter((device) => (device.open_ports || []).some((port) => policyMatchesPort(policy, port))));

const PolicyManagement = () => {
  const { showToast } = useToast();
  const location = useLocation();
  const [policies, setPolicies] = useState([]);
  const [devices, setDevices] = useState([]);
  const [state, setState] = useState('loading');
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [draft, setDraft] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [searchQuery, setSearchQuery] = useState(localStorage.getItem(POLICY_SEARCH_STORAGE_KEY) || '');
  const formRef = useRef(null);
  const canEdit = canManagePolicies(JSON.parse(localStorage.getItem('user') || '{}'));

  const fetchPolicies = useCallback(() => fetch(`${API}/policies`)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Policies failed'))))
    .then((list) => { setPolicies(list.map(toView)); setState('ready'); })
    .catch((error) => { console.error(error); setState((now) => (now === 'ready' ? now : 'error')); }), []);

  useEffect(() => {
    fetchPolicies();
    fetch(`${API}/devices`).then((res) => (res.ok ? res.json() : [])).then((list) => setDevices(Array.isArray(list) ? list : [])).catch(console.error);
  }, [fetchPolicies]);
  useEffect(() => { localStorage.setItem(POLICY_SEARCH_STORAGE_KEY, searchQuery); }, [searchQuery]);

  // Other pages link to one rule with #policy-<id>.
  useEffect(() => {
    if (!location.hash || !policies.length) return undefined;
    const row = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!row) return undefined;
    const marks = ['bg-primary/10'];
    const start = setTimeout(() => { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); row.classList.add(...marks); }, 100);
    const stop = setTimeout(() => row.classList.remove(...marks), 3000);
    return () => { clearTimeout(start); clearTimeout(stop); row.classList.remove(...marks); };
  }, [location.hash, policies]);

  const save = async (url, method, data, fallback) => {
    setErrorMessage(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ port: data.port, protocol: data.protocol, status: data.status, violation_risk_level: data.violation_risk_level || 'High' }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMessage(body.error || fallback);
        return false;
      }
      setEditingPolicy(null);
      setDraft(null);
      fetchPolicies(); // not awaited: the form is cleared on return, before someone can open another policy in it
      showToast({ type: 'success', message: `Port ${data.port} is now ${data.status === 'Closed' ? 'closed' : 'allowed'}.` });
      return true;
    } catch (error) {
      console.error(error);
      setErrorMessage('The server could not be reached. The policy was not saved.');
      return false;
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await fetch(`${API}/policies${deleting === 'all' ? '' : `/${deleting.id}`}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      if (deleting === 'all' || editingPolicy?.id === deleting.id) setEditingPolicy(null);
      setDeleting(null);
      await fetchPolicies();
    } catch (error) {
      console.error(error);
      showToast({ type: 'error', message: 'Nothing was deleted. The server refused or did not answer.' });
    } finally { setBusy(false); }
  };

  const openForm = (setter) => (value) => {
    setErrorMessage(null);
    setEditingPolicy(null);
    setDraft(null);
    setter(value);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      formRef.current?.querySelector('input')?.focus({ preventScroll: true });
    }, 50);
  };

  const gates = useMemo(() => policies
    .map((policy) => ({ policy, closed: isBlockingPolicy(policy), devices: devicesFor(policy, devices) }))
    .sort((a, b) => (b.closed && b.devices.length > 0) - (a.closed && a.devices.length > 0) || a.policy.port - b.policy.port), [policies, devices]);

  const text = searchQuery.trim().toLowerCase();
  const shown = gates.filter(({ policy }) => !text || `${policy.policyId} ${policy.port} ${policy.protocol}`.toLowerCase().includes(text));

  // Ports that are open on the network and that no rule mentions.
  const unruled = useMemo(() => {
    const found = new Map();
    devices.forEach((device) => (device.open_ports || []).forEach((port) => {
      if (policies.some((policy) => policyMatchesPort(policy, port))) return;
      const number = parseInt(port.port, 10);
      if (!found.has(number)) found.set(number, { port: number, service: port.service, protocol: (port.protocol || 'tcp').toUpperCase(), devices: new Set() });
      found.get(number).devices.add(device._id);
    }));
    return [...found.values()].sort((a, b) => b.devices.size - a.devices.size || a.port - b.port);
  }, [devices, policies]);

  const broken = gates.filter((gate) => gate.closed && gate.devices.length);
  const offenders = new Set(broken.flatMap((gate) => gate.devices.map((device) => device._id))).size;

  return (
    <div className="space-y-6 animate-fade-in pb-6">
      <PageHeader
        title="Policies"
        description={canEdit ? 'Each port is a gate in the wall. Allowed ones let traffic through, closed ones stop it.' : 'The port rules that apply to your devices. Only an administrator can change them.'}
      >
        {canEdit
          ? <button type="button" className={DANGER} disabled={!policies.length} onClick={() => setDeleting('all')}>Delete all policies</button>
          : <span className="inline-flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400"><span className="material-symbols-outlined text-[18px]">visibility</span>Read only</span>}
      </PageHeader>

      {canEdit && (
        <section ref={formRef} className={`${SURFACE} p-5 sm:p-6 ${editingPolicy ? '!border-primary' : ''}`}>
          <h2 className="mb-4 text-base font-medium text-slate-900 dark:text-white">{editingPolicy ? `Change policy ${editingPolicy.policyId}` : 'Write a rule'}</h2>
          <PolicyForm
            onAddPolicy={(data) => save(`${API}/policies`, 'POST', data, 'The policy could not be added.')}
            onUpdatePolicy={(id, data) => save(`${API}/policies/${id}`, 'PUT', data, 'The policy could not be updated.')}
            editingPolicy={editingPolicy}
            draft={draft}
            onCancelEdit={() => { setEditingPolicy(null); setDraft(null); setErrorMessage(null); }}
            countAffected={(form) => devicesFor(form, devices).length}
          />
          {errorMessage && <p role="alert" className="mt-4 flex items-center gap-2 text-sm text-red-700 dark:text-red-400"><span className="material-symbols-outlined text-[18px]">error</span>{errorMessage}</p>}
        </section>
      )}

      <section className={`${SURFACE} overflow-hidden`}>
        <header className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="text-base font-medium text-slate-900 dark:text-white">
              {state !== 'ready' || !policies.length ? 'The wall' : offenders ? `${offenders} ${offenders === 1 ? 'device is' : 'devices are'} pushing against closed ports` : 'Nothing is breaking a rule'}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Each square is a device with that port open. Based on the latest port scan of each device.</p>
          </div>
          <input type="search" aria-label="Search policies" placeholder="Search ID, port or protocol" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} className={`${FIELD} sm:w-60`} />
        </header>
        {state === 'loading' ? (
          <div className="space-y-4 p-6">{[1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-14" />)}</div>
        ) : state === 'error' ? (
          <EmptyState icon="sync_problem" title="Policies could not be loaded" description="The server did not answer. Check that the backend is running." secondaryLabel="Try again" onSecondary={() => { setState('loading'); fetchPolicies(); }} />
        ) : !shown.length ? (
          <EmptyState
            icon={policies.length ? 'search_off' : 'door_open'}
            title={policies.length ? 'No policies match this search' : 'There is no wall yet'}
            description={policies.length ? 'Try another ID, port or protocol.' : canEdit ? 'Every port is open to everyone until you write the first rule above.' : 'No policies have been defined yet.'}
            secondaryLabel={policies.length ? 'Clear search' : undefined}
            onSecondary={() => setSearchQuery('')}
          />
        ) : (
          <>
            <div aria-hidden="true" className="hidden grid-cols-[8.5rem_minmax(0,1fr)_minmax(0,15rem)_auto] gap-x-4 px-6 text-xs text-slate-500 dark:text-slate-400 lg:grid">
              <span />
              <span className="relative flex h-9 items-center justify-between"><span>Devices with the port open</span><span className="absolute bottom-0 left-1/2 top-0 w-3 -translate-x-1/2 bg-slate-200 dark:bg-slate-700" /><span>Gets through</span></span>
              <span /><span className="w-20" />
            </div>
            <ul>{shown.map((gate) => <PortGate key={gate.policy.id} {...gate} canEdit={canEdit} onEdit={openForm(setEditingPolicy)} onDelete={setDeleting} />)}</ul>
          </>
        )}
      </section>

      {state === 'ready' && unruled.length > 0 && (
        <section className={`${SURFACE} p-5 sm:p-6`}>
          <h2 className="text-base font-medium text-slate-900 dark:text-white">Open ports with no rule</h2>
          <p className="mb-4 mt-0.5 text-sm text-slate-500 dark:text-slate-400">These are open somewhere on your network and nothing says whether they should be.</p>
          <ul className="flex flex-wrap gap-2">
            {unruled.map((item) => {
              const body = <><span className="font-mono text-base font-medium text-slate-900 dark:text-white">{item.port}</span><span className="text-xs text-slate-500 dark:text-slate-400">{item.service && item.service !== 'unknown' ? item.service : item.protocol}, {item.devices.size} {item.devices.size === 1 ? 'device' : 'devices'}</span></>;
              const style = 'flex min-h-11 items-center gap-2.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 px-3.5';
              return (
                <li key={item.port}>
                  {canEdit
                    ? <button type="button" onClick={() => openForm(setDraft)({ port: item.port, protocol: item.protocol, status: 'Closed', violation_risk_level: 'High' })} title={`Write a rule for port ${item.port}`} className={`${style} transition-colors hover:border-solid hover:border-primary hover:bg-primary/5`}>{body}</button>
                    : <span className={style}>{body}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {deleting && (
        <ConfirmDialog
          title={deleting === 'all' ? 'Delete all policies?' : `Delete the rule for port ${deleting.port}?`}
          confirmLabel={deleting === 'all' ? 'Delete all' : 'Delete policy'}
          busyLabel="Deleting…"
          busy={busy}
          onConfirm={remove}
          onClose={() => setDeleting(null)}
        >
          {deleting === 'all'
            ? `All ${policies.length} policies and the alerts they raised will be removed. This cannot be undone.`
            : `Policy ${deleting.policyId} will be removed and port ${deleting.port} will no longer be checked. This cannot be undone.`}
        </ConfirmDialog>
      )}
    </div>
  );
};

export default PolicyManagement;
