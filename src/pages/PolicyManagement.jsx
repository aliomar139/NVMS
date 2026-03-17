import React, { useState, useEffect, useRef } from 'react';
import PolicyForm from '../components/policies/PolicyForm';
import PolicyTable from '../components/policies/PolicyTable';

const PolicyManagement = () => {
  const [policies, setPolicies] = useState([]);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [policyToDelete, setPolicyToDelete] = useState(null);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const formRef = useRef(null);

  const handleEditClick = (policy) => {
    setEditingPolicy(policy);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const [errorMessage, setErrorMessage] = useState(null);

  const fetchPolicies = () => {
    fetch('http://localhost:5000/api/data/policies')
      .then(res => res.json())
      .then(data => {
        setPolicies(data.map(p => ({
          id: p._id,
          policyId: p.policy_id,
          port: p.port,
          protocol: p.protocol,
          status: p.status,
          violation_risk_level: p.violation_risk_level || 'High',
          lastModified: p.last_modified,
          fromDb: true
        })));
      })
      .catch(console.error);
  };

  useEffect(() => {
    fetchPolicies();
  }, []);

  const handleAddPolicy = async (newPolicyData) => {
    setErrorMessage(null);
    const generatedId = `#POL-${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;
    
    try {
      const res = await fetch('http://localhost:5000/api/data/policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policy_id: generatedId,
          port: newPolicyData.port,
          protocol: newPolicyData.protocol,
          status: newPolicyData.status,
          violation_risk_level: newPolicyData.violation_risk_level || 'High',
          last_modified: 'Just now by Admin'
        })
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        setErrorMessage(errorData.error || 'Failed to add policy');
        return false;
      }
      
      fetchPolicies();
      return true;
    } catch (error) {
      console.error(error);
      setErrorMessage('Network error');
      return false;
    }
  };

  const handleUpdatePolicy = async (id, updatedData) => {
    setErrorMessage(null);
    try {
      const res = await fetch(`http://localhost:5000/api/data/policies/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          port: updatedData.port,
          protocol: updatedData.protocol,
          status: updatedData.status,
          violation_risk_level: updatedData.violation_risk_level || 'High',
          last_modified: 'Updated just now by Admin'
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        setErrorMessage(errorData.error || 'Failed to update policy');
        return false;
      }

      setEditingPolicy(null);
      fetchPolicies();
      return true;
    } catch (error) {
      console.error(error);
      setErrorMessage('Network error');
      return false;
    }
  };

  const confirmDeletePolicy = () => {
    if(!policyToDelete) return;
    
    fetch(`http://localhost:5000/api/data/policies/${policyToDelete.id}`, {
      method: 'DELETE'
    })
    .then(res => {
      if(res.ok) {
        setPolicyToDelete(null);
        fetchPolicies();
      }
    })
    .catch(console.error);
  };

  const handleDeleteAllPolicies = async () => {
    setIsDeletingAll(true);
    try {
      const res = await fetch('http://localhost:5000/api/data/policies', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete all policies');
      setPolicies([]);
      setShowDeleteAllModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeletingAll(false);
    }
  };

  return (
    <div className="flex flex-col gap-8 animate-fade-in relative pb-10">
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
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/50">
            <span className="material-symbols-outlined text-sm">lock</span>
            <span className="text-xs font-bold uppercase tracking-wider">Admin Only</span>
          </div>
          <button
            onClick={() => setShowDeleteAllModal(true)}
            disabled={policies.length === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-red-500 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-all shadow-sm hover:shadow-md focus:ring-4 focus:ring-red-500/20"
          >
            <span className="material-symbols-outlined text-[18px]">delete_sweep</span>
            Delete All Policies
          </button>
        </div>
      </div>

      <div ref={formRef}>
        {errorMessage && (
          <div className="mb-4 p-4 rounded-lg bg-red-100 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 flex items-center gap-3 animate-fade-in shadow-sm">
            <span className="material-symbols-outlined shrink-0 text-xl font-medium">error</span>
            <p className="text-sm font-semibold">{errorMessage}</p>
          </div>
        )}
        <PolicyForm 
          onAddPolicy={handleAddPolicy} 
          onUpdatePolicy={handleUpdatePolicy}
          editingPolicy={editingPolicy}
          onCancelEdit={() => {
            setEditingPolicy(null);
            setErrorMessage(null);
          }}
        />
      </div>
      
      <PolicyTable 
        policies={policies} 
        onEditPolicy={handleEditClick} 
        onDeletePolicy={(id) => {
          const policy = policies.find(p => p.id === id);
          if (policy) setPolicyToDelete(policy);
        }} 
      />

      {policyToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="size-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-500 mb-2">
                <span className="material-symbols-outlined text-3xl">warning</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Confirm Deletion</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Are you sure you want to permanently delete policy <strong className="text-slate-900 dark:text-white">{policyToDelete.policyId}</strong> (Port {policyToDelete.port})? This action cannot be undone.
              </p>
              
              <div className="flex gap-3 w-full mt-4">
                <button 
                  onClick={() => setPolicyToDelete(null)}
                  className="flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={confirmDeletePolicy}
                  className="flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-500 hover:bg-red-600 text-white transition-colors focus:ring-4 focus:ring-red-500/20"
                >
                  Yes, Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete All Policies Modal */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="size-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-500 mb-2">
                <span className="material-symbols-outlined text-3xl">delete_forever</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Delete All Policies?</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                This will permanently remove <strong className="text-slate-900 dark:text-white">all {policies.length} policies</strong> and their associated policy-violation alerts from the database. This action <strong className="text-red-500">cannot be undone</strong>.
              </p>

              <div className="flex gap-3 w-full mt-4">
                <button
                  onClick={() => setShowDeleteAllModal(false)}
                  disabled={isDeletingAll}
                  className="flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteAllPolicies}
                  disabled={isDeletingAll}
                  className="flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-500 hover:bg-red-600 text-white transition-colors focus:ring-4 focus:ring-red-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isDeletingAll ? (
                    <><span className="material-symbols-outlined text-[16px] animate-spin">autorenew</span> Deleting...</>
                  ) : (
                    'Yes, Delete All'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PolicyManagement;
