import React, { useState } from 'react';
import PolicyForm from '../components/policies/PolicyForm';
import PolicyTable from '../components/policies/PolicyTable';

const PolicyManagement = () => {
  const [policies, setPolicies] = useState([
    { id: '#POL-001', port: 443, protocol: 'HTTPS / TLS', status: 'Allowed', lastModified: '2h ago by Admin' },
    { id: '#POL-002', port: 80, protocol: 'HTTP', status: 'Closed', lastModified: '5h ago by System' },
    { id: '#POL-003', port: 22, protocol: 'SSH', status: 'Allowed (VPN Only)', lastModified: '1d ago by Admin' },
    { id: '#POL-004', port: 3389, protocol: 'RDP', status: 'Closed', lastModified: '3d ago by SecurityBot' }
  ]);

  const handleAddPolicy = (newPolicy) => {
    setPolicies([...policies, newPolicy]);
  };

  const handleDeletePolicy = (id) => {
    setPolicies(policies.filter(policy => policy.id !== id));
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-500 mb-2">
            <span>Settings</span>
            <span>/</span>
            <span className="text-slate-900 dark:text-white font-medium">Policy Management</span>
          </div>
          <h1 className="text-slate-900 dark:text-white text-3xl font-black tracking-tight mb-2">
            Policy Management
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-base max-w-2xl leading-relaxed">
            Configure enterprise-grade network access rules and port security protocols.
            Ensure all traffic aligns with security standards.
          </p>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/50">
          <span className="material-symbols-outlined text-sm">lock</span>
          <span className="text-xs font-bold uppercase tracking-wider">Admin Only</span>
        </div>
      </div>

      <PolicyForm onAddPolicy={handleAddPolicy} />
      <PolicyTable policies={policies} onDeletePolicy={handleDeletePolicy} />
    </div>
  );
};

export default PolicyManagement;
