import React, { useState } from 'react';

const PolicyForm = ({ onAddPolicy }) => {
  const [formData, setFormData] = useState({
    port: '',
    protocol: 'TCP',
    status: 'Allowed',
    enabled: true
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const newPolicy = {
      id: `#POL-${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`,
      port: formData.port,
      protocol: formData.protocol,
      status: formData.status,
      lastModified: 'Just now by Admin'
    };
    onAddPolicy(newPolicy);
    setFormData({ port: '', protocol: 'TCP', status: 'Allowed', enabled: true });
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
        <h2 className="text-slate-900 dark:text-white text-lg font-bold flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">add_moderator</span>
          Add New Security Policy
        </h2>
      </div>
      <div className="p-6">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-end">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Port Number</label>
            <input
              type="number"
              value={formData.port}
              onChange={(e) => setFormData({ ...formData, port: e.target.value })}
              className="w-full rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-primary focus:ring-1 focus:ring-primary h-11 px-4"
              placeholder="e.g. 443"
              required
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Service/Protocol</label>
            <select
              value={formData.protocol}
              onChange={(e) => setFormData({ ...formData, protocol: e.target.value })}
              className="w-full rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-primary focus:ring-1 focus:ring-primary h-11 px-4"
            >
              <option>TCP</option>
              <option>UDP</option>
              <option>HTTP</option>
              <option>HTTPS</option>
              <option>SSH</option>
              <option>FTP</option>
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
                    ? 'bg-white dark:bg-slate-700 shadow-sm text-primary'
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
                    ? 'bg-white dark:bg-slate-700 shadow-sm text-primary'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                Closed
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 h-11">
            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.enabled}
                  onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary"></div>
              </label>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                Protocol Enabled
              </span>
            </div>
            <button
              type="submit"
              className="bg-primary hover:bg-primary/90 text-white font-bold py-2.5 px-6 rounded-lg transition-all shadow-md shadow-primary/20"
            >
              Add Policy
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PolicyForm;
