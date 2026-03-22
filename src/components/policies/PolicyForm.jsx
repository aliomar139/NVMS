import React, { useState, useEffect } from 'react';

const PolicyForm = ({ onAddPolicy, onUpdatePolicy, editingPolicy, onCancelEdit }) => {
  const [formData, setFormData] = useState({
    port: '',
    protocol: 'TCP',
    status: 'Allowed',
    violation_risk_level: 'High',
    enabled: true
  });

  useEffect(() => {
    if (editingPolicy) {
      setFormData({
        port: editingPolicy.port || '',
        protocol: editingPolicy.protocol || 'TCP',
        status: editingPolicy.status || 'Allowed',
        violation_risk_level: editingPolicy.violation_risk_level || 'High',
        enabled: true
      });
    } else {
      setFormData({ port: '', protocol: 'TCP', status: 'Allowed', violation_risk_level: 'High', enabled: true });
    }
  }, [editingPolicy]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const policyPayload = {
      port: formData.port,
      protocol: formData.protocol,
      status: formData.status,
      violation_risk_level: formData.violation_risk_level
    };
    
    let success = false;
    if (editingPolicy) {
      success = await onUpdatePolicy(editingPolicy.id, policyPayload);
    } else {
      success = await onAddPolicy(policyPayload);
    }
    
    if (success) {
      setFormData({ port: '', protocol: 'TCP', status: 'Allowed', enabled: true });
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-all shadow-sm">
      <div className={`p-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center ${editingPolicy ? 'bg-amber-50/50 dark:bg-amber-900/10' : 'bg-slate-50/50 dark:bg-slate-800/50'}`}>
        <h2 className="text-slate-900 dark:text-white text-lg font-bold flex items-center gap-2">
          <span className={`material-symbols-outlined ${editingPolicy ? 'text-amber-500' : 'text-primary'}`}>
            {editingPolicy ? 'edit_note' : 'add_moderator'}
          </span>
          {editingPolicy ? `Edit Policy ${editingPolicy.policyId}` : 'Add New Security Policy'}
        </h2>
        {editingPolicy && (
          <button onClick={onCancelEdit} className="text-sm font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
            Cancel
          </button>
        )}
      </div>
      <div className="p-6">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Port Number</label>
            <input
              type="number"
              value={formData.port}
              onChange={(e) => setFormData({ ...formData, port: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:border-primary focus:ring-2 focus:ring-primary h-11 px-4 transition-all"
              placeholder="e.g. 443"
              required
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Service/Protocol</label>
            <select
              value={formData.protocol}
              onChange={(e) => setFormData({ ...formData, protocol: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:border-primary focus:ring-2 focus:ring-primary h-11 px-4 transition-all"
            >
              <optgroup label="Transport Protocols">
                <option>TCP</option>
                <option>UDP</option>
                <option>ICMP</option>
                <option>SCTP</option>
              </optgroup>
              <optgroup label="Web & App Services">
                <option>HTTP</option>
                <option>HTTPS</option>
                <option>HTTPS / TLS</option>
                <option>WebSocket</option>
              </optgroup>
              <optgroup label="Remote Management">
                <option>SSH</option>
                <option>RDP</option>
                <option>Telnet</option>
                <option>VNC</option>
                <option>WinRM</option>
              </optgroup>
              <optgroup label="File Transfer">
                <option>FTP</option>
                <option>FTPS</option>
                <option>SFTP</option>
                <option>TFTP</option>
                <option>SMB</option>
                <option>NFS</option>
                <option>AFP</option>
              </optgroup>
              <optgroup label="Email Services">
                <option>SMTP</option>
                <option>SMTPS</option>
                <option>IMAP</option>
                <option>IMAPS</option>
                <option>POP3</option>
                <option>POP3S</option>
              </optgroup>
              <optgroup label="Databases">
                <option>MySQL</option>
                <option>PostgreSQL</option>
                <option>MongoDB</option>
                <option>Redis</option>
                <option>Oracle DB</option>
                <option>MS SQL</option>
                <option>Elasticsearch</option>
              </optgroup>
              <optgroup label="Infrastructure Services">
                <option>DNS</option>
                <option>DHCP</option>
                <option>LDAP</option>
                <option>LDAPS</option>
                <option>NTP</option>
                <option>SNMP</option>
                <option>BGP</option>
                <option>Kerberos</option>
              </optgroup>
              <optgroup label="Other / Specialized">
                <option>MQTT</option>
                <option>AMQP</option>
                <option>SIP</option>
                <option>Docker</option>
                <option>Kubernetes API</option>
                <option>Other</option>
              </optgroup>
            </select>
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Port Status</label>
            <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg h-11">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, status: 'Allowed' })}
                className={`flex-1 rounded-md text-sm font-bold transition-all ${
                  formData.status === 'Allowed'
                    ? 'bg-white dark:bg-slate-700 shadow-sm text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                Allowed
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, status: 'Closed' })}
                className={`flex-1 rounded-md text-sm font-bold transition-all ${
                  formData.status === 'Closed'
                    ? 'bg-white dark:bg-slate-700 shadow-sm text-red-600 dark:text-red-400'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                Closed
              </button>
            </div>
          </div>
          <div className="space-y-2 md:col-span-2 lg:col-span-1">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Violation Risk Level</label>
            <div className="flex gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg h-11">
              {[
                { level: 'Critical', active: 'text-red-600 dark:text-red-400 bg-white dark:bg-slate-700 shadow-sm' },
                { level: 'High',     active: 'text-orange-600 dark:text-orange-400 bg-white dark:bg-slate-700 shadow-sm' },
                { level: 'Medium',   active: 'text-yellow-600 dark:text-yellow-400 bg-white dark:bg-slate-700 shadow-sm' },
                { level: 'Low',      active: 'text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-700 shadow-sm' },
              ].map(({ level, active }) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setFormData({ ...formData, violation_risk_level: level })}
                  className={`flex-1 rounded-md text-xs font-bold transition-all ${
                    formData.violation_risk_level === level
                      ? active
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-end h-11">
            <button
              type="submit"
              className={`font-bold px-6 rounded-lg transition-all shadow-md w-full h-full flex items-center justify-center gap-2 whitespace-nowrap ${
                editingPolicy 
                  ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/20' 
                  : 'bg-primary hover:bg-primary/90 text-white shadow-primary/20'
              }`}
            >
              <span className="material-symbols-outlined text-sm">
                {editingPolicy ? 'save' : 'add_circle'}
              </span>
              {editingPolicy ? 'Save Changes' : 'Add Policy'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PolicyForm;
