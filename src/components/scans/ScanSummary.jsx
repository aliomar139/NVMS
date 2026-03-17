import React, { useState } from 'react';

const ScanSummary = ({ scanType, networkCount, sensitivity, selectedNetwork }) => {
  const [triggering, setTriggering] = useState(false);
  const typeLabel = scanType === 'network' ? 'network' : scanType === 'single' ? 'single device' : 'multiple devices';

  const handleTriggerScan = async () => {
    setTriggering(true);
    try {
      const userStr = localStorage.getItem('user');
      const userObj = userStr ? JSON.parse(userStr) : null;
      const userId = userObj ? (userObj._id || userObj.id) : null;
      
      const target = scanType === 'network' ? '192.168.1.0/24' : '192.168.1.1'; // Placeholder logic

      const res = await fetch('http://localhost:5000/api/data/scans/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          target: target,
          scanType: 'Full Discovery Scan',
          triggeredBy: userId
        })
      });
      
      if (!res.ok) {
        throw new Error('Failed to start scan');
      }
      
      // Could show a toast or alert here
    } catch (err) {
      console.error(err);
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className="bg-primary p-6 rounded-xl text-white shadow-xl shadow-primary/20 flex flex-col gap-6">
      <div>
        <h3 className="text-xl font-bold mb-2">Ready to Scan</h3>
        <p className="text-primary-100 text-sm opacity-90">
          Scanning {typeLabel}. Target networks: {networkCount}. Sensitivity: {sensitivity}. Estimated time: 14 minutes.
        </p>
      </div>
      <button 
        onClick={handleTriggerScan}
        disabled={triggering}
        className="w-full bg-white text-primary hover:bg-slate-100 font-bold py-4 rounded-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-75 disabled:cursor-not-allowed disabled:transform-none"
      >
        <span className={`material-symbols-outlined ${triggering ? 'animate-spin' : ''}`}>
          {triggering ? 'refresh' : 'rocket_launch'}
        </span>
        {triggering ? 'Starting...' : 'Trigger Scan'}
      </button>
    </div>
  );
};

export default ScanSummary;
