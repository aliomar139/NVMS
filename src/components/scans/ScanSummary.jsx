import React, { useState } from 'react';

const ScanSummary = ({ scanType, intensity, selectedNetwork, selectedDevicesCount, totalDevicesCount }) => {
  const [triggering, setTriggering] = useState(false);
  
  const typeMap = {
    'quick': 'Quick Nuclei Scan',
    'cve': 'CVE Specific Scan',
    'exposures': 'Exposures Assessment',
    'misconfig': 'Misconfiguration Audit',
    'fingerprint': 'Technology Fingerprinting',
    'full': 'Full Comprehensive Scan'
  };

  const typeDisplay = typeMap[scanType] || 'Custom Scan';

  // Determine current targeting label
  const targetLabel = selectedDevicesCount > 0 
    ? `${selectedDevicesCount} ${selectedDevicesCount === 1 ? 'device' : 'devices'} selected`
    : 'Whole network selected';

  const handleTriggerScan = async () => {
    setTriggering(true);
    try {
      const userStr = localStorage.getItem('user');
      const userObj = userStr ? JSON.parse(userStr) : null;
      const userId = userObj ? (userObj._id || userObj.id) : null;
      
      const res = await fetch('http://localhost:5000/api/data/scans/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          target: selectedNetwork,
          scanType: typeDisplay,
          intensity: intensity,
          deviceCount: selectedDevicesCount,
          triggeredBy: userId
        })
      });
      
      if (!res.ok) {
        throw new Error('Failed to start scan');
      }
      
    } catch (err) {
      console.error(err);
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className="bg-primary p-6 rounded-xl text-white shadow-xl shadow-primary/20 flex flex-col gap-6">
      <div>
        <h3 className="text-xl font-bold mb-2">Ready to Launch</h3>
        <p className="text-primary-100 text-sm opacity-90 leading-relaxed">
          Executing <span className="font-bold border-b border-white/30">{typeDisplay}</span> on <span className="font-bold underlineDecoration-white">{targetLabel}</span>.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold opacity-60">Intensity</span>
            <span className="text-sm font-bold capitalize">{intensity}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold opacity-60">Base Subnet</span>
            <span className="text-sm font-bold">{selectedNetwork}</span>
          </div>
        </div>
      </div>
      <button 
        onClick={handleTriggerScan}
        disabled={triggering}
        className="w-full bg-white text-primary hover:bg-slate-100 font-bold py-4 rounded-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-75 disabled:cursor-not-allowed disabled:transform-none"
      >
        <span className={`material-symbols-outlined ${triggering ? 'animate-spin' : ''}`}>
          {triggering ? 'refresh' : 'rocket_launch'}
        </span>
        {triggering ? 'Initializing...' : 'Launch Assessment'}
      </button>
    </div>
  );
};

export default ScanSummary;
