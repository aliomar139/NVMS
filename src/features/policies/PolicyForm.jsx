import React, { useEffect, useState } from 'react';
import SeverityMark from '../../ui/SeverityMark';
import { PRIMARY, SECONDARY } from '../../ui/controls';

const BLANK = { port: '', protocol: 'TCP', status: 'Allowed', violation_risk_level: 'High' };
const PROTOCOLS = [
  ['Transport protocols', ['TCP', 'UDP', 'ICMP', 'SCTP']],
  ['Web & app services', ['HTTP', 'HTTPS', 'HTTPS / TLS', 'WebSocket']],
  ['Remote management', ['SSH', 'RDP', 'Telnet', 'VNC', 'WinRM']],
  ['File transfer', ['FTP', 'FTPS', 'SFTP', 'TFTP', 'SMB', 'NFS', 'AFP']],
  ['Email services', ['SMTP', 'SMTPS', 'IMAP', 'IMAPS', 'POP3', 'POP3S']],
  ['Databases', ['MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Oracle DB', 'MS SQL', 'Elasticsearch']],
  ['Infrastructure services', ['DNS', 'DHCP', 'LDAP', 'LDAPS', 'NTP', 'SNMP', 'BGP', 'Kerberos']],
  ['Other / specialized', ['MQTT', 'AMQP', 'SIP', 'Docker', 'Kubernetes API', 'Other']],
];
const KNOWN = PROTOCOLS.flatMap(([, list]) => list);
const INLINE = 'h-10 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-base font-medium text-slate-900 dark:text-white focus:border-primary focus:ring-2 focus:ring-primary/30';

// The form is one sentence, so the rule reads back exactly as it will work.
const PolicyForm = ({ onAddPolicy, onUpdatePolicy, editingPolicy, draft, onCancelEdit, countAffected }) => {
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);
  const source = editingPolicy || draft;

  useEffect(() => {
    setForm(source
      ? { port: source.port ?? '', protocol: source.protocol || 'TCP', status: source.status || 'Allowed', violation_risk_level: source.violation_risk_level || 'High' }
      : BLANK);
  }, [source]);

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  const closing = form.status === 'Closed';
  const affected = form.port ? countAffected(form) : null;

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const saved = editingPolicy ? await onUpdatePolicy(editingPolicy.id, form) : await onAddPolicy(form);
    setSaving(false);
    if (saved) setForm(BLANK);
  };

  return (
    <form onSubmit={submit}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 text-base text-slate-600 dark:text-slate-300">
        <span>Port</span>
        <input type="number" min="1" max="65535" required aria-label="Port number" placeholder="443" value={form.port} onChange={set('port')} className={`${INLINE} w-24 px-3 font-mono`} />
        <span>for</span>
        <select aria-label="Service or protocol" value={form.protocol} onChange={set('protocol')} className={`${INLINE} max-w-[11rem] pl-3 pr-9`}>
          {!KNOWN.includes(form.protocol) && <option>{form.protocol}</option>}
          {PROTOCOLS.map(([group, list]) => <optgroup key={group} label={group}>{list.map((name) => <option key={name}>{name}</option>)}</optgroup>)}
        </select>
        <span>is</span>
        <select aria-label="Port status" value={form.status} onChange={set('status')} className={`${INLINE} pl-3 pr-9`}>
          <option value="Allowed">allowed</option>
          <option value="Closed">closed</option>
          {!['Allowed', 'Closed'].includes(form.status) && <option value={form.status}>{form.status.toLowerCase()}</option>}
        </select>
        <span className="flex items-center gap-2.5">
          {closing ? 'and an open one counts as' : 'and its risk level is'}
          <SeverityMark severity={form.violation_risk_level} />
        </span>
        <select aria-label="Violation risk level" value={form.violation_risk_level} onChange={set('violation_risk_level')} className={`${INLINE} pl-3 pr-9`}>
          {['Critical', 'High', 'Medium', 'Low'].map((level) => <option key={level} value={level}>{level.toLowerCase()}</option>)}
        </select>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
          {affected === null ? 'Enter a port to see which devices it touches.'
            : affected === 0 ? `No known device has port ${form.port} open for ${form.protocol}.`
              : closing ? `${affected} ${affected === 1 ? 'device' : 'devices'} would break this rule right now.`
                : `${affected} ${affected === 1 ? 'device uses' : 'devices use'} this port right now.`}
        </p>
        <div className="flex gap-2">
          {source && <button type="button" className={SECONDARY} onClick={onCancelEdit}>Cancel</button>}
          <button type="submit" disabled={saving} className={PRIMARY}>{saving ? 'Saving…' : editingPolicy ? 'Save changes' : 'Add policy'}</button>
        </div>
      </div>
    </form>
  );
};

export default PolicyForm;
