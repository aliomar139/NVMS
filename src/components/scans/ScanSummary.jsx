import React, { useState } from 'react';
import { useScan } from '../../context/ScanContext';

const ScanSummary = ({ scanType, intensity, selectedNetwork, selectedDevices, devices, isSmartScan }) => {
  const [triggering, setTriggering] = useState(false);
  const { addScan } = useScan();
  
  const typeMap = {
    'quick': 'Smart Quick Scan',
    'web': 'Web Validation',
    'network': 'Network Services',
    'exposures': 'Exposure Review',
    'cve': 'CVE Detection',
    'full': 'Deep Validation'
  };

  const typeDisplay = typeMap[scanType] || 'Custom Scan';

  const selectedCount = selectedDevices.length;
  const isLaunchDisabled = selectedCount === 0 || triggering;

  // Calculate target intelligence
  const selectedDevicesData = devices.filter(d => selectedDevices.includes(d.id));
  let webTargets = 0;
  let dbTargets = 0;
  let sshTargets = 0;
  let networkTargets = 0;

  const webPorts = [80, 443, 8080, 8443, 3000, 5000];
  const dbPorts = [3306, 5432, 27017, 1433, 6379, 1521];
  const sshPorts = [22, 2222];

  selectedDevicesData.forEach(d => {
    const ports = d.openPorts || [];
    if (ports.length === 0) {
      networkTargets++;
    } else {
      let matched = false;
      if (ports.some(p => webPorts.includes(p))) { webTargets++; matched = true; }
      if (ports.some(p => dbPorts.includes(p))) { dbTargets++; matched = true; }
      if (ports.some(p => sshPorts.includes(p))) { sshTargets++; matched = true; }
      // If it has ports but not matching the major buckets, just count as network target
      if (!matched) networkTargets++;
    }
  });

  let targetLabel = 'No devices selected';
  if (selectedCount > 0) {
    if (scanType === 'web' && webTargets > 0) {
      targetLabel = `${webTargets} generated web ${webTargets === 1 ? 'target' : 'targets'}`;
    } else if (scanType === 'network' && (dbTargets > 0 || sshTargets > 0 || networkTargets > 0)) {
      const netCount = dbTargets + sshTargets + networkTargets;
      targetLabel = `${netCount} generated network ${netCount === 1 ? 'target' : 'targets'}`;
    } else {
      targetLabel = `${selectedCount} selected ${selectedCount === 1 ? 'device' : 'devices'}`;
    }
  }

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
          target: !isSmartScan && selectedCount === 0 ? selectedNetwork : 'Targeted Discovered Assets',
          scanType: typeDisplay,
          intensity: intensity,
          deviceCount: selectedCount,
          triggeredBy: userId,
          smartMode: isSmartScan,
          selectedDeviceIds: selectedDevices
        })
      });
      
      if (!res.ok) {
        throw new Error('Failed to start scan');
      }
      
      const data = await res.json();
      if (data.scanId) {
        addScan(data.scanId);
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
        
        {selectedCount > 0 ? (
          <p className="text-primary-100 text-sm opacity-90 leading-relaxed">
            Executing <span className="font-bold border-b border-white/30">{typeDisplay}</span> on <span className="font-bold border-b border-white/30">{targetLabel}</span>.
          </p>
        ) : (
          <p className="text-amber-300 text-sm font-bold bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">
            <span className="material-symbols-outlined text-[16px] mr-1 align-middle">warning</span>
            Select at least one device to start a vulnerability scan.
          </p>
        )}

        {/* Dynamic Target Preview */}
        {selectedCount > 0 && isSmartScan && (
          <div className="mt-4 p-3 bg-white/5 rounded-lg border border-white/10">
            <p className="text-[10px] uppercase font-bold text-primary-200 mb-2 tracking-wider">Generated Targets Preview</p>
            <div className="flex flex-wrap gap-2">
              {webTargets > 0 && <span className="px-2 py-1 bg-indigo-500/30 text-indigo-100 rounded text-xs font-semibold">{webTargets} Web</span>}
              {dbTargets > 0 && <span className="px-2 py-1 bg-purple-500/30 text-purple-100 rounded text-xs font-semibold">{dbTargets} DB</span>}
              {sshTargets > 0 && <span className="px-2 py-1 bg-amber-500/30 text-amber-100 rounded text-xs font-semibold">{sshTargets} SSH</span>}
              {networkTargets > 0 && <span className="px-2 py-1 bg-emerald-500/30 text-emerald-100 rounded text-xs font-semibold">{networkTargets} Network</span>}
            </div>
            <p className="text-[10px] text-primary-200/70 mt-3 flex items-start gap-1">
              <span className="material-symbols-outlined text-[12px] mt-0.5">info</span>
              Targets are dynamically generated using open ports discovered during recent Nmap scans.
            </p>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-4">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold opacity-60">Intensity</span>
            <span className="text-sm font-bold capitalize">{intensity}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold opacity-60">Scan Mode</span>
            <span className="text-sm font-bold">{isSmartScan ? 'Smart Scan' : 'Force Full'}</span>
          </div>
        </div>
      </div>

      <button 
        onClick={handleTriggerScan}
        disabled={isLaunchDisabled}
        className="w-full bg-white text-primary hover:bg-slate-100 font-bold py-4 rounded-lg flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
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
