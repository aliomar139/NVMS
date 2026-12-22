import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useScan } from '../../context/ScanContext';

const ScanSummary = ({ scanType, intensity, selectedNetwork, selectedDevices, devices, isSmartScan, engine = 'nuclei', ffufTarget = 'dvwa' }) => {
  const [triggering, setTriggering] = useState(false);
  const [launchedScanId, setLaunchedScanId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [scanResults, setScanResults] = useState(null);
  const navigate = useNavigate();
  const { addScan, activeAssessmentScans } = useScan();
  
  const globalRunningScan = activeAssessmentScans && activeAssessmentScans.length > 0 
    ? activeAssessmentScans.find(s => s.status === 'Running' || s.status === 'Pending') 
    : null;
  const isGlobalScanRunning = !!globalRunningScan;

  const typeMap = {
    'quick': 'Smart Quick Scan',
    'web': 'Web Validation',
    'network': 'Network Services',
    'exposures': 'Exposure Review',
    'cve': 'CVE Detection',
    'dvwa': 'DVWA Vulnerability Scan',
    'juice': 'Juice Shop Vulnerability Scan',
    'webquick': 'Quick Web Check',
    'content': 'Content Discovery',
    'passive': 'Passive Web Review',
    'active': 'Active Web Scan',
    'weblab': 'Lab Web Assessment',
    'webfull': 'Full Web Assessment',
    'full': 'Deep Validation'
  };

  const typeDisplay = typeMap[scanType] || 'Custom Scan';

  const selectedCount = selectedDevices.length;
  const isLaunchDisabled = (!isGlobalScanRunning) && (selectedCount === 0 || triggering);

  // Calculate target intelligence
  const selectedDevicesData = devices.filter(d => selectedDevices.includes(d.id));
  let webTargets = 0;
  let dbTargets = 0;
  let sshTargets = 0;
  let networkTargets = 0;

  const webPorts = [80, 443, 8080, 8580, 8443, 3000, 3001, 5000];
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
      
      let url = 'http://localhost:5000/api/data/scans/start';
      if (engine === 'web' || typeDisplay === 'Full Web Assessment') {
        url = 'http://localhost:5000/api/data/scans/web-assessment/start';
      } else if (Object.values(typeMap).includes(typeDisplay) || isSmartScan) {
        url = 'http://localhost:5000/api/data/scans/nuclei/start';
      }

      const res = await fetch(url, {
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
          triggeredByEmail: userObj ? userObj.email : null,
          smartMode: isSmartScan,
          selectedDeviceIds: selectedDevices,
          ffufTarget: ffufTarget
        })
      });
      
      if (!res.ok) {
        throw new Error('Failed to start scan');
      }
      
      const data = await res.json();
      if (data.scanId) {
        addScan(data.scanId);
        setLaunchedScanId(data.scanId);
      }
      
    } catch (err) {
      console.error(err);
    } finally {
      setTriggering(false);
    }
  };

  const handleCancelScan = async () => {
    if (!globalRunningScan) return;
    setTriggering(true);
    try {
      const res = await fetch(`http://localhost:5000/api/data/scans/${globalRunningScan._id}/cancel`, {
        method: 'POST'
      });
      if (!res.ok) throw new Error('Failed to cancel scan');
      addScan(globalRunningScan._id);
    } catch (err) {
      console.error(err);
      alert('Failed to cancel scan: ' + err.message);
    } finally {
      setTriggering(false);
    }
  };

  useEffect(() => {
    if (!launchedScanId) return;
    
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://localhost:5000/api/data/scans/${launchedScanId}/status`);
        if (!res.ok) return;
        const scanData = await res.json();
        
        if (scanData.status === 'Completed') {
          clearInterval(interval);
          setLaunchedScanId(null);
          
          try {
            const vRes = await fetch(`http://localhost:5000/api/data/scans/${launchedScanId}/details`);
            if (vRes.ok) {
              const details = await vRes.json();
              const allVulns = details.vulnerabilities || [];
              const relevantId = selectedDevices[0];
              const matchVulns = allVulns.filter(v => {
                const deviceId = v.device_id && (v.device_id._id || v.device_id);
                const firstSeen = v.first_seen_scan_id && (v.first_seen_scan_id._id || v.first_seen_scan_id);
                return selectedDevices.includes(deviceId) && firstSeen === launchedScanId;
              });
              
              setScanResults({
                total: matchVulns.length,
                critical: matchVulns.filter(v => (v.severity_level || '').toLowerCase() === 'critical').length,
                high: matchVulns.filter(v => (v.severity_level || '').toLowerCase() === 'high').length,
                medium: matchVulns.filter(v => (v.severity_level || '').toLowerCase() === 'medium').length,
                low: matchVulns.filter(v => (v.severity_level || '').toLowerCase() === 'low').length,
                info: matchVulns.filter(v => (v.severity_level || '').toLowerCase() === 'info').length,
                deviceId: relevantId, // Kept for single-device fallback
                items: matchVulns,
                hasNewFindings: matchVulns.length > 0
              });
              setShowModal(true);
            }
          } catch (vErr) {
            console.error('Failed to fetch results for modal', vErr);
          }
        } else if (scanData.status === 'Failed' || scanData.status === 'Cancelled') {
          clearInterval(interval);
          setLaunchedScanId(null);
        }
      } catch (err) {
        console.error('Scan completion polling failed', err);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [launchedScanId, navigate, selectedDevices]);

  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-5">
      <div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{isGlobalScanRunning ? 'Scan running' : 'Ready to launch'}</h3>

        {selectedCount > 0 ? (
          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <span className="font-medium text-slate-900 dark:text-white">{typeDisplay}</span> on <span className="font-medium text-slate-900 dark:text-white">{targetLabel}</span>
          </p>
        ) : (
          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {isGlobalScanRunning
              ? 'You can start another scan when this one finishes.'
              : 'Select at least one device to start a vulnerability scan.'}
          </p>
        )}

        {selectedCount > 0 && isSmartScan && (
          <div className="mt-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Generated targets</p>
            <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-900 dark:text-white tabular-nums">
              {webTargets > 0 && <span>{webTargets} web</span>}
              {dbTargets > 0 && <span>{dbTargets} database</span>}
              {sshTargets > 0 && <span>{sshTargets} SSH</span>}
              {networkTargets > 0 && <span>{networkTargets} network</span>}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Built from the open ports found in recent Nmap scans.
            </p>
          </div>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Intensity</dt>
            <dd className="mt-0.5 text-sm font-medium capitalize text-slate-900 dark:text-white">{intensity}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Scan mode</dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900 dark:text-white">Smart scan</dd>
          </div>
        </dl>
      </div>

      {isGlobalScanRunning ? (
        <button
          onClick={handleCancelScan}
          disabled={triggering}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-200 dark:border-red-500/30 text-sm font-medium text-red-600 dark:text-red-400 transition-colors hover:bg-red-50 dark:hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={`material-symbols-outlined text-[20px] ${triggering ? 'animate-spin' : ''}`}>
            {triggering ? 'refresh' : 'cancel'}
          </span>
          {triggering ? 'Cancelling…' : 'Cancel scan'}
        </button>
      ) : (
        <button
          onClick={handleTriggerScan}
          disabled={isLaunchDisabled}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {triggering && <span className="material-symbols-outlined animate-spin text-[20px]">refresh</span>}
          {triggering ? 'Starting…' : 'Launch scan'}
        </button>
      )}

      {/* Result Modal */}
      {showModal && scanResults && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700 animate-in zoom-in-95 duration-200">
            <div className="bg-primary p-6 text-white relative shrink-0">
              <button 
                onClick={() => setShowModal(false)}
                className="absolute top-4 right-4 text-white/60 hover:text-white transition-colors"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
              <div className="flex items-center gap-3 mb-2">
                <span className="material-symbols-outlined text-4xl">{scanResults.hasNewFindings ? 'verified_user' : 'task_alt'}</span>
                <div>
                  <h3 className="text-xl font-semibold leading-tight">Assessment complete</h3>
                  <p className="text-primary-100/80 text-xs">
                    {scanResults.hasNewFindings ? 'New vulnerabilities were recorded' : 'No new vulnerabilities were found'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl mb-6">
                <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Findings summary</span>
                  <span className="text-xs text-slate-400">{scanResults.total} new items</span>
                </div>
                
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col items-center bg-red-500/10 p-2 rounded-lg border border-red-500/20">
                    <span className="text-red-600 dark:text-red-400 font-semibold text-lg">{scanResults.critical + scanResults.high}</span>
                    <span className="text-xs font-semibold text-red-500">Critical/High</span>
                  </div>
                  <div className="flex flex-col items-center bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">
                    <span className="text-amber-600 dark:text-amber-400 font-semibold text-lg">{scanResults.medium}</span>
                    <span className="text-xs font-semibold text-amber-500">Medium</span>
                  </div>
                  <div className="flex flex-col items-center bg-blue-500/10 p-2 rounded-lg border border-blue-500/20">
                    <span className="text-blue-600 dark:text-blue-400 font-semibold text-lg">{scanResults.low + scanResults.info}</span>
                    <span className="text-xs font-semibold text-blue-500">Low/Info</span>
                  </div>
                </div>
              </div>

              {/* Finding Details List */}
              <div className="mb-6">
                <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2 leading-none">Detected findings</p>
                <div className="max-h-48 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                  {scanResults.items.length > 0 ? (
                    scanResults.items.map((v, i) => {
                      const sev = (v.severity_level || v.severity || 'info').toLowerCase();
                      let sevColor = 'bg-blue-500/10 text-blue-600 border-blue-200';
                      if (sev === 'critical' || sev === 'high') sevColor = 'bg-red-500/10 text-red-700 border-red-200';
                      else if (sev === 'medium') sevColor = 'bg-amber-500/10 text-amber-600 border-amber-200';
                      
                      return (
                        <div key={i} className="flex items-start justify-between p-3 bg-slate-50 dark:bg-slate-900/40 rounded-lg border border-slate-100 dark:border-slate-800/50 hover:border-slate-200 transition-colors">
                          <div className="flex-grow pr-3">
                            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">{v.title}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{v.description || 'No additional details.'}</p>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-xs font-semibold border shrink-0 ${sevColor}`}>
                            {sev}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-center py-6 bg-slate-50 dark:bg-slate-900/40 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
                      <p className="text-xs text-slate-400 font-medium italic">No new vulnerabilities found in this scan pass. Previously recorded findings were not repeated here.</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {selectedDevices.length === 1 ? (
                  <button 
                    onClick={() => {
                      setShowModal(false);
                      navigate(`/discovery/${scanResults.deviceId}#vulnerabilities`);
                    }}
                    className="w-full bg-primary text-white font-semibold py-3 rounded-xl hover:bg-primary/90 transition-colors shadow-lg flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-xl">visibility</span>
                    View full device details
                  </button>
                ) : (
                  <button 
                    onClick={() => {
                      setShowModal(false);
                      navigate(`/findings`);
                    }}
                    className="w-full bg-primary text-white font-semibold py-3 rounded-xl hover:bg-primary/90 transition-colors shadow-lg flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-xl">visibility</span>
                    View all vulnerabilities
                  </button>
                )}
                <button 
                  onClick={() => setShowModal(false)}
                  className="w-full text-slate-500 dark:text-slate-400 font-semibold py-3 text-sm hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  Stay on this page
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScanSummary;
