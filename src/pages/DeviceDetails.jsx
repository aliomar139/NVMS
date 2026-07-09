import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import VulnerabilityExplorer from '../components/vulnerabilities/VulnerabilityExplorer';
import { PageSkeleton } from '../components/ui/Skeleton';
import BackLink from '../components/ui/BackLink';
import { useScan } from '../context/ScanContext';

const ACTIVE_SCAN_STATUSES = ['Pending', 'Running'];
const PORT_SCAN_STORAGE_PREFIX = 'device_port_scan_state';

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const DeviceDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { addScan, fetchActiveScans } = useScan();

  const [device, setDevice] = useState(null);
  const [vulnerabilities, setVulnerabilities] = useState([]);
  const [openPorts, setOpenPorts] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [portScanState, setPortScanState] = useState({ status: 'Idle', error: null, scanId: null });
  const [portActionBusy, setPortActionBusy] = useState(false);
  const [fullScanState, setFullScanState] = useState({ status: 'Idle', error: null, scanId: null });
  const portScanIntervalRef = useRef(null);
  const fullScanIntervalRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
  const currentUserId = currentUser._id || currentUser.id || 'anonymous';
  const portScanStorageKey = `${PORT_SCAN_STORAGE_PREFIX}:${currentUserId}:${id}`;

  useEffect(() => {
    // Fetch device by ID and its vulnerabilities in parallel
    Promise.all([
      fetch(`http://localhost:5000/api/data/devices`).then(r => r.json()),
      fetch(`http://localhost:5000/api/data/vulnerabilities`).then(r => r.json()),
      fetch(`http://localhost:5000/api/data/policies`).then(r => r.json())
    ])
      .then(([devicesData, vulnsData, policiesData]) => {
        setPolicies(policiesData || []);
        const found = devicesData.find(d => d._id === id);
        if (!found) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        // Map raw DB fields to display-ready fields
        const ip = found.ip_address || 'Not Detected';
        const subnetParts = ip !== 'Not Detected' ? ip.split('.').slice(0, 3).join('.') : null;

        setDevice({
          id: found._id,
          name: (found.hostname && found.hostname !== 'Unknown') ? found.hostname : ip,
          ip,
          mac: found.mac_address || 'Not Detected',
          os: (found.operating_system && found.operating_system !== 'Unknown OS') ? found.operating_system : 'Not Detected',
          vendor: (found.operating_system && found.operating_system !== 'Unknown OS') ? found.operating_system : 'Not Detected',
          type: found.device_type || 'Unknown',
          status: found.status === 'Online' ? 'Active' : (found.status || 'Unknown'),
          risk: 'Low',
          // /24 is inferred from the host address; we don't probe the actual mask.
          subnet: subnetParts ? `${subnetParts}.0/24` : 'Not Detected',
          lastSeen: found.last_seen ? new Date(found.last_seen).toLocaleString() : 'Not Detected',
          lastScan: found.last_seen ? new Date(found.last_seen).toLocaleString() : 'Not Detected',
          createdAt: found.created_at ? new Date(found.created_at).toLocaleDateString() : 'Not Detected',
        });

        // Load previously scanned ports from DB
        if (found.open_ports && found.open_ports.length > 0) {
          setOpenPorts(found.open_ports);
        }

        // Filter vulns for this device
        const deviceVulns = vulnsData.filter(v => v.device_id && v.device_id._id === id);
        let riskLevel = 'Low';
        let hasHigh = false, hasMedium = false;
        deviceVulns.forEach(v => {
          const sev = (v.severity_level || '').toLowerCase();
          if (sev === 'critical') riskLevel = 'Critical';
          else if (sev === 'high' && riskLevel !== 'Critical') hasHigh = true;
          else if (sev === 'medium' && riskLevel !== 'Critical' && riskLevel !== 'High') hasMedium = true;
        });
        if (riskLevel === 'Low') {
          if (hasHigh) riskLevel = 'High';
          else if (hasMedium) riskLevel = 'Medium';
        }

        // Update risk on device state after vuln inspection
        setDevice(prev => prev ? ({
          ...prev,
          risk: riskLevel,
          vulnerabilityCount: deviceVulns.length,
          securityStatus: riskLevel === 'Critical' || riskLevel === 'High' ? 'Needs Attention' : riskLevel === 'Medium' ? 'Monitor Closely' : 'Secure'
        }) : null);

        setVulnerabilities(deviceVulns);

        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to load device details:', err);
        setNotFound(true);
        setLoading(false);
      });

    // Cleanup all intervals on unmount
    return () => {
      if (portScanIntervalRef.current) clearInterval(portScanIntervalRef.current);
      if (fullScanIntervalRef.current) clearInterval(fullScanIntervalRef.current);
    };
  }, [id]);

  useEffect(() => {
    if (!loading && !notFound && location.hash === '#vulnerabilities') {
      setTimeout(() => {
        const el = document.getElementById('vulnerabilities');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 500);
    }
  }, [loading, notFound, location.hash]);

  // Reload device data and vulnerabilities from DB and refresh component state (called after any scan)
  const reloadDevice = async () => {
    try {
      const [devRes, vulnRes, polRes] = await Promise.all([
        fetch('http://localhost:5000/api/data/devices'),
        fetch('http://localhost:5000/api/data/vulnerabilities'),
        fetch('http://localhost:5000/api/data/policies')
      ]);
      const devList = await devRes.json();
      const vulnsData = await vulnRes.json();
      const policiesData = await polRes.json();
      setPolicies(policiesData || []);
      
      const found = devList.find(d => d._id === id);
      if (!found) return;

      const ip = found.ip_address || 'Not Detected';
      const subnetParts = ip !== 'Not Detected' ? ip.split('.').slice(0, 3).join('.') : null;

      // Filter vulns for this device to calculate risk
      const deviceVulns = vulnsData.filter(v => v.device_id && v.device_id._id === id);
      let riskLevel = 'Low';
      let hasHigh = false, hasMedium = false;
      deviceVulns.forEach(v => {
        const sev = (v.severity_level || '').toLowerCase();
        if (sev === 'critical') riskLevel = 'Critical';
        else if (sev === 'high' && riskLevel !== 'Critical') hasHigh = true;
        else if (sev === 'medium' && riskLevel !== 'Critical' && riskLevel !== 'High') hasMedium = true;
      });
      if (riskLevel === 'Low') {
        if (hasHigh) riskLevel = 'High';
        else if (hasMedium) riskLevel = 'Medium';
      }

      setDevice(prev => prev ? ({
        ...prev,
        name: (found.hostname && found.hostname !== 'Unknown') ? found.hostname : ip,
        ip,
        mac: found.mac_address || 'Not Detected',
        os: (found.operating_system && found.operating_system !== 'Unknown OS') ? found.operating_system : 'Not Detected',
        vendor: (found.operating_system && found.operating_system !== 'Unknown OS') ? found.operating_system : 'Not Detected',
        type: found.device_type || 'Unknown',
        status: found.status === 'Online' ? 'Active' : (found.status || 'Unknown'),
        risk: riskLevel,
        subnet: subnetParts ? `${subnetParts}.0/24` : 'Not Detected',
        lastSeen: found.last_seen ? new Date(found.last_seen).toLocaleString() : 'Not Detected',
        lastScan: found.last_seen ? new Date(found.last_seen).toLocaleString() : 'Not Detected',
        vulnerabilityCount: deviceVulns.length,
        securityStatus: riskLevel === 'Critical' || riskLevel === 'High' ? 'Needs Attention' : riskLevel === 'Medium' ? 'Monitor Closely' : 'Secure'
      }) : null);
      
      if (found.open_ports) setOpenPorts(found.open_ports);

      setVulnerabilities(deviceVulns);

    } catch (e) {
      console.error('reloadDevice error:', e);
    }
  };

  // Full scan (header button) — runs nmap -A, enriches hostname/MAC/OS + ports
  const savePortScanState = (scanId) => {
    if (!scanId) return;
    localStorage.setItem(portScanStorageKey, JSON.stringify({
      scanId,
      deviceId: id,
      target: device?.ip || null,
      startedAt: Date.now()
    }));
  };

  const clearSavedPortScanState = () => {
    localStorage.removeItem(portScanStorageKey);
  };

  const applyPortScanStatus = async (scanData, fallbackScanId) => {
    const status = scanData?.status;
    const scanId = scanData?._id || fallbackScanId;

    if (ACTIVE_SCAN_STATUSES.includes(status)) {
      savePortScanState(scanId);
      setPortScanState({ status: 'Scanning', error: null, scanId });
      return true;
    }

    if (status === 'Completed') {
      clearSavedPortScanState();
      setPortScanState({ status: 'Done', error: null, scanId: null });
      await reloadDevice();
    } else if (status === 'Failed') {
      clearSavedPortScanState();
      setPortScanState({ status: 'Failed', error: scanData.error_message || 'Port scan failed.', scanId: null });
    } else if (status === 'Cancelled') {
      clearSavedPortScanState();
      setPortScanState({ status: 'Idle', error: null, scanId: null });
    } else {
      setPortScanState(prev => (
        prev.status === 'Scanning' && prev.scanId === scanId
          ? prev
          : { status: 'Scanning', error: null, scanId }
      ));
      return true;
    }

    return false;
  };

  const pollPortScanStatus = async (scanId) => {
    if (!scanId) return false;
    const statusRes = await fetch(`http://localhost:5000/api/data/scans/${scanId}/status`);
    if (!statusRes.ok) {
      setPortScanState(prev => (
        prev.status === 'Scanning' && prev.scanId === scanId
          ? prev
          : { status: 'Scanning', error: null, scanId }
      ));
      return true;
    }

    const scanData = await statusRes.json();
    return applyPortScanStatus(scanData, scanId);
  };

  const startPortScanPolling = (scanId) => {
    if (!scanId) return;
    if (portScanIntervalRef.current) clearInterval(portScanIntervalRef.current);

    setPortScanState({ status: 'Scanning', error: null, scanId });
    savePortScanState(scanId);

    portScanIntervalRef.current = setInterval(async () => {
      try {
        const stillActive = await pollPortScanStatus(scanId);
        if (!stillActive && portScanIntervalRef.current) {
          clearInterval(portScanIntervalRef.current);
          portScanIntervalRef.current = null;
        }
      } catch (pollErr) {
        console.error('Port scan poll error:', pollErr);
      }
    }, 3000);

    pollPortScanStatus(scanId).catch(pollErr => console.error('Port scan poll error:', pollErr));
  };

  const restoreActivePortScan = async () => {
    if (!device) return false;

    const saved = localStorage.getItem(portScanStorageKey);
    if (saved) {
      try {
        const savedState = JSON.parse(saved);
        if (savedState?.scanId) {
          const stillActive = await pollPortScanStatus(savedState.scanId);
          if (stillActive) {
            startPortScanPolling(savedState.scanId);
            return true;
          }
        }
      } catch (error) {
        clearSavedPortScanState();
      }
    }

    const scansRes = await fetch('http://localhost:5000/api/data/scans');
    if (!scansRes.ok) return false;
    const scans = await scansRes.json();
    const activeScan = (scans || []).find(scan => {
      const isActive = ACTIVE_SCAN_STATUSES.includes(scan.status);
      const isPortScan = scan.scan_type === 'Port Scan';
      const matchesTarget = scan.target === device.ip;
      const matchesDevice = (scan.devices || []).some(scanDevice => {
        const scanDeviceId = scanDevice?._id || scanDevice;
        return String(scanDeviceId) === String(device.id);
      });
      return isActive && isPortScan && (matchesTarget || matchesDevice);
    });

    if (activeScan) {
      startPortScanPolling(activeScan._id);
      return true;
    }

    clearSavedPortScanState();
    return false;
  };

  useEffect(() => {
    if (!device) return undefined;

    let cancelled = false;
    const syncActiveScan = async () => {
      try {
        if (!cancelled) await restoreActivePortScan();
      } catch (error) {
        console.error('Failed to restore active port scan:', error);
      }
    };

    syncActiveScan();

    const handleVisibilityCheck = () => {
      if (document.visibilityState === 'visible') syncActiveScan();
    };

    window.addEventListener('focus', syncActiveScan);
    document.addEventListener('visibilitychange', handleVisibilityCheck);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', syncActiveScan);
      document.removeEventListener('visibilitychange', handleVisibilityCheck);
    };
  }, [device?.id, device?.ip, portScanStorageKey]);

  const handleFullScan = async () => {
    if (!device) return;
    if (fullScanIntervalRef.current) clearInterval(fullScanIntervalRef.current);
    setFullScanState({ status: 'Scanning', error: null });
    try {
      const userStr = localStorage.getItem('user');
      const userObj = userStr ? JSON.parse(userStr) : null;
      const userId = userObj ? (userObj._id || userObj.id) : null;

      const res = await fetch('http://localhost:5000/api/data/scans/portscan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: device.ip, deviceId: device.id, triggeredBy: userId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start scan');
      const scanId = data.scanId;
      setFullScanState({ status: 'Scanning', error: null, scanId: scanId });
      fullScanIntervalRef.current = setInterval(async () => {
        try {
          const sRes = await fetch(`http://localhost:5000/api/data/scans/${scanId}/status`);
          const sData = await sRes.json();
          if (sData.status === 'Completed') {
            clearInterval(fullScanIntervalRef.current);
            setFullScanState({ status: 'Done', error: null });
            await reloadDevice();
          } else if (sData.status === 'Failed') {
            clearInterval(fullScanIntervalRef.current);
            setFullScanState({ status: 'Failed', error: sData.error_message || 'Scan failed.', scanId: null });
          } else if (sData.status === 'Cancelled') {
            clearInterval(fullScanIntervalRef.current);
            setFullScanState({ status: 'Idle', error: null, scanId: null });
          }

        } catch (e) { console.error('Full scan poll:', e); }
      }, 3000);
    } catch (err) {
      setFullScanState({ status: 'Failed', error: err.message });
    }
  };

  // Port scan (card button) — runs nmap -p- -sV to scan all ports and detect services
  const handlePortScan = async () => {
    if (!device || portActionBusy) return;
    setPortActionBusy(true);

    if (portScanState.status === 'Scanning') {
      try {
        await handleCancelScan(portScanState.scanId, 'port');
      } finally {
        setPortActionBusy(false);
      }
      return;
    }

    if (portScanIntervalRef.current) clearInterval(portScanIntervalRef.current);
    setPortScanState({ status: 'Scanning', error: null, scanId: null });

    try {
      const userStr = localStorage.getItem('user');
      const userObj = userStr ? JSON.parse(userStr) : null;
      const userId = userObj ? (userObj._id || userObj.id) : null;

      const res = await fetch('http://localhost:5000/api/data/scans/portscan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: device.ip, deviceId: device.id, triggeredBy: userId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start port scan');

      const scanId = data.scanId;
      startPortScanPolling(scanId);
      addScan(scanId);
    } catch (err) {
      clearSavedPortScanState();
      setPortScanState({ status: 'Failed', error: err.message, scanId: null });
    } finally {
      setPortActionBusy(false);
    }
  };

  const handleCancelScan = async (scanId, type) => {
    if (!scanId) return;
    try {
      const res = await fetch(`http://localhost:5000/api/data/scans/${scanId}/cancel`, {
        method: 'POST'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to cancel scan');
      
      if (type === 'port') {
        clearInterval(portScanIntervalRef.current);
        clearSavedPortScanState();
        setPortScanState({ status: 'Idle', error: null, scanId: null });
        await fetchActiveScans();
      } else {
        clearInterval(fullScanIntervalRef.current);
        setFullScanState({ status: 'Idle', error: null, scanId: null });
      }
    } catch (err) {
      console.error(err);
      alert('Failed to cancel scan: ' + err.message);
    }
  };

  const handleClearPorts = async () => {
    if (!device) return;
    
    try {
      const res = await fetch(`http://localhost:5000/api/data/devices/${device.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ open_ports: [] })
      });
      if (!res.ok) throw new Error('Failed to clear ports');
      
      setOpenPorts([]);
    } catch (err) {
      console.error(err);
    }
  };

  const handleVulnerabilityStatusChange = async (vulnerabilityId, status) => {
    const res = await fetch(`http://localhost:5000/api/data/vulnerabilities/${vulnerabilityId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error('Failed to update vulnerability status');
    const updated = await res.json();
    setVulnerabilities(prev => prev.map(v => v._id === vulnerabilityId ? updated : v));
  };

  // Returns the policy-based risk level for a single open port, or null if no violation

  const getRiskForPort = (portInfo) => {
    const DENIED_RE = /^(Denied|Closed|Block|Blocked)$/i;
    const match = policies.find(p => {
      if (!DENIED_RE.test(p.status)) return false;
      if (p.port !== portInfo.port) return false;
      const pl = (p.protocol || '').toLowerCase();
      const pr = (portInfo.protocol || '').toLowerCase();
      const sv = (portInfo.service || '').toLowerCase();
      return pl === pr || pl === sv || (sv !== 'unknown' && sv !== '' && pl.includes(sv)) || (pl !== 'unknown' && pl !== '' && sv.includes(pl));
    });
    return match ? (match.violation_risk_level || 'High') : null;
  };

  const getStatusBadge = (status) => {
    const styles = {
      'Active': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      'Unknown': 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-200 dark:border-orange-800',
      'Offline': 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
    };
    const descriptions = {
      'Active': 'Device is currently responding on the network.',
      'Unknown': 'Device state is unconfirmed.',
      'Offline': 'Device is no longer responding.'
    };
    return (
      <span title={descriptions[status]} className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase border cursor-help ${styles[status] || styles['Unknown']}`}>
        {status}
      </span>
    );
  };

  const getRiskBadge = (risk) => {
    const styles = {
      'Critical': 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-200 dark:border-red-800',
      'High': 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-200 dark:border-orange-800',
      'Medium': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-500 border-yellow-200 dark:border-yellow-800',
      'Low': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800'
    };
    return (
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase border cursor-help ${styles[risk] || styles['Low']}`}>
        {risk || 'Low'}
      </span>
    );
  };

  if (loading) {
    return <PageSkeleton rows={6} />;
  }

  if (notFound || !device) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <span className="material-symbols-outlined text-5xl text-slate-300 dark:text-slate-600">device_unknown</span>
        <p className="text-slate-500 dark:text-slate-400 font-medium">Device not found.</p>
        <button onClick={() => navigate('/discovery')} className="text-primary hover:underline text-sm font-medium">Back to Device Discovery</button>
      </div>
    );
  }

  const handleExportExcel = async () => {
    if (!device) return;
    const targetData = [];
    if (openPorts.length > 0) {
      openPorts.forEach(port => {
        targetData.push({
          'Host Name': device.name,
          'IP Address': device.ip,
          'Device OS': device.os,
          'Port Number': port.port,
          'Protocol': port.protocol,
          'Service': port.service,
          'Version': port.version || '—',
          'Port Risk': getRiskForPort(port) || 'Low'
        });
      });
    } else {
       targetData.push({
          'Host Name': device.name,
          'IP Address': device.ip,
          'Device OS': device.os,
          'Port Number': 'None',
          'Protocol': '—',
          'Service': '—',
          'Version': '—',
          'Port Risk': '—'
       });
    }

    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(targetData);
    XLSX.utils.book_append_sheet(wb, ws, "Device Details");
    XLSX.writeFile(wb, `cyberguard_${device.ip.replace(/\\./g, '_')}_details.xlsx`);
  };

  const handleExportLog = () => {
    if (!device) return;
    let reportContent = `=== CYBERGUARD DEVICE REPORT: ${device.name || device.ip} ===\n`;
    reportContent += `Generated: ${new Date().toLocaleString()}\n`;
    reportContent += `-------------------------------------------------\n`;
    reportContent += `IP Address: ${device.ip}\n`;
    reportContent += `MAC Address: ${device.mac}\n`;
    reportContent += `OS: ${device.os}\n`;
    reportContent += `Status: ${device.status}\n`;
    reportContent += `Risk Level: ${device.risk}\n`;
    reportContent += `-------------------------------------------------\n`;
    reportContent += `OPEN PORTS & SERVICES\n`;
    reportContent += `Port\tProtocol\tService\tVersion\tRisk\n`;
    if (openPorts.length > 0) {
      openPorts.forEach(port => {
        reportContent += `${port.port}\t${port.protocol}\t${port.service}\t${port.version || '-'}\t${getRiskForPort(port) || 'Low'}\n`;
      });
    } else {
      reportContent += `No open ports detected.\n`;
    }
    reportContent += `-------------------------------------------------\n`;
    reportContent += `VULNERABILITIES (${vulnerabilities.length})\n`;
    vulnerabilities.forEach(v => {
        reportContent += `${v.cve_id || v.title || 'Unknown'} | ${v.severity_level || 'Unknown'} | ${(v.description || v.title || '').replace(/\\n/g, ' ').substring(0, 80)}\n`;
    });

    // Filesystem-safe timestamp: YYYY-MM-DD_HH-MM-SS
    const ts = new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
    const blob = new Blob([reportContent], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cyberguard_${device.ip.replace(/\./g, '_')}_log_${ts}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-8 animate-fade-in relative">
      {/* Top Navigation — returns to wherever you came from (dashboard, discovery, …) */}
      <BackLink fallbackTo="/discovery" fallbackLabel="Device Discovery" />

      {/* Header Section */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm p-6 sm:p-8 flex flex-col md:flex-row gap-8 items-start justify-between">
        <div className="flex gap-6 items-start">
          <div className="size-16 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 mt-1">
            <span className="material-symbols-outlined text-4xl">
              {device.type === 'Server' ? 'dns' : device.type === 'Network' ? 'router' : device.type === 'Unknown' ? 'device_unknown' : 'laptop_windows'}
            </span>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3 md:gap-4">
              <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white mr-1">{device.name}</h1>
              <div className="flex items-center gap-2">
                {getStatusBadge(device.status)}
                {getRiskBadge(device.risk)}
              </div>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5 md:ml-2">
                <span className="size-1.5 rounded-full bg-slate-300 dark:bg-slate-600"></span>
                Last Seen: {device.lastSeen}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5 whitespace-nowrap"><strong className="font-semibold text-slate-700 dark:text-slate-300">IP:</strong> <span className="font-mono">{device.ip}</span></span>
              <span className="flex items-center gap-1.5 whitespace-nowrap"><strong className="font-semibold text-slate-700 dark:text-slate-300">MAC:</strong> <span className="font-mono">{device.mac}</span></span>
              <span className="flex items-center gap-1.5 whitespace-nowrap"><strong className="font-semibold text-slate-700 dark:text-slate-300">OS:</strong> {device.os}</span>
            </div>
          </div>
        </div>
        
        <div className="flex flex-wrap md:flex-nowrap md:justify-end gap-2.5 w-full md:w-auto md:ml-auto">
          <button
            onClick={handleFullScan}
            disabled={fullScanState.status === 'Scanning'}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25 whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className={`material-symbols-outlined text-[18px] ${fullScanState.status === 'Scanning' ? 'animate-spin' : ''}`}>
              {fullScanState.status === 'Scanning' ? 'refresh' : 'radar'}
            </span>
            {fullScanState.status === 'Scanning' ? 'Scanning…' : 'Scan'}
          </button>
          {fullScanState.status === 'Scanning' && (
            <button
              onClick={() => handleCancelScan(fullScanState.scanId, 'full')}
              className="inline-flex items-center gap-2 rounded-lg bg-red-500 hover:bg-red-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors"
            >
              Cancel
            </button>
          )}

          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              Export
              <span className={`material-symbols-outlined text-[18px] transition-transform ${showExportMenu ? 'rotate-180' : ''}`}>expand_more</span>
            </button>
            
            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden z-20 animate-fade-in">
                <div className="flex flex-col p-1">
                  <button
                    onClick={() => { setShowExportMenu(false); handleExportExcel(); }}
                    className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-900/20 dark:hover:text-emerald-400 rounded-lg transition-colors text-left"
                  >
                    <span className="material-symbols-outlined text-[20px]">table_chart</span>
                    Excel (.xlsx)
                  </button>
                  <button
                    onClick={() => { setShowExportMenu(false); handleExportLog(); }}
                    className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50 rounded-lg transition-colors text-left"
                  >
                    <span className="material-symbols-outlined text-[20px]">description</span>
                    Log (.txt)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <section className="space-y-4">
        <SectionLabel>Overview</SectionLabel>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { label: 'Open Ports', value: openPorts.length, icon: 'hub', chip: 'bg-sky-500/10 text-sky-500' },
            { label: 'Detected Vulnerabilities', value: device.vulnerabilityCount ?? 0, icon: 'bug_report', chip: 'bg-red-500/10 text-red-500' },
            { label: 'Last Scan Time', value: device.lastScan, icon: 'schedule', chip: 'bg-emerald-500/10 text-emerald-500' },
            { label: 'Risk Level', value: device.risk || 'Low', icon: 'shield', chip: 'bg-primary/10 text-primary' }
          ].map((stat, i) => (
            <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 p-5 flex items-center gap-4 shadow-sm hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${stat.chip}`}>
                <span className="material-symbols-outlined text-[22px]">{stat.icon}</span>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">{stat.label}</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums truncate">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <SectionLabel>Details &amp; Findings</SectionLabel>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Device Info */}
        <div className="flex flex-col gap-8 lg:col-span-5 xl:col-span-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">info</span>
                Device Information
              </h3>
            </div>
            <div className="p-6 flex flex-col gap-8">
              {/* General */}
              <div className="flex flex-col gap-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">General</h4>
                <div className="flex flex-col gap-2.5 text-sm">
                  {[
                    ['Hostname', device.name],
                    ['Vendor', device.vendor],
                    ['Device Type', device.type],
                    ['OS', device.os],
                    ['First Seen', device.createdAt],
                  ].map(([label, value]) => (
                    <div key={label} className="flex gap-3">
                      <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 w-28">{label}:</span>
                      <span className="font-medium text-slate-900 dark:text-white break-words">{value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Network */}
              <div className="flex flex-col gap-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Network Details</h4>
                <div className="flex flex-col gap-2.5 text-sm">
                  {[['IP Address', device.ip, true], ['MAC Address', device.mac, true], ['Subnet', device.subnet, false]].map(([label, value, mono]) => (
                    <div key={label} className="flex gap-3">
                      <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 w-24">{label}:</span>
                      <span className={`font-medium text-slate-900 dark:text-white break-words ${mono ? 'font-mono' : ''}`}>{value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Security */}
              <div className="flex flex-col gap-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Security Overview</h4>
                <div className="flex flex-col gap-2.5 text-sm">
                  <div className="flex gap-3 items-center">
                    <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 w-24">Risk Level:</span>
                    <span>{getRiskBadge(device.risk)}</span>
                  </div>
                  <div className="flex gap-3">
                    <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 w-24">Total CVEs:</span>
                    <span className="font-medium text-slate-900 dark:text-white">{device.vulnerabilityCount ?? 0}</span>
                  </div>
                  <div className="flex gap-3">
                    <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 w-24">Status:</span>
                    <span className={`font-medium ${device.securityStatus === 'Needs Attention' ? 'text-orange-600 dark:text-orange-400' : 'text-slate-900 dark:text-white'}`}>{device.securityStatus || 'Secure'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-8 lg:col-span-7 xl:col-span-7">
          {/* Open Ports & Services */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">door_open</span>
                <span className="truncate">Open Ports &amp; Services</span>
                <span className="text-[11px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded-full shrink-0 tabular-nums">{openPorts.length}</span>
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handlePortScan}
                  disabled={!device || portActionBusy || (portScanState.status === 'Scanning' && !portScanState.scanId)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed shrink-0 whitespace-nowrap ${
                    portScanState.status === 'Scanning'
                      ? 'bg-red-500 hover:bg-red-600 shadow-red-500/25'
                      : 'bg-primary hover:bg-primary/90 shadow-primary/25'
                  }`}
                >
                  <span className={`material-symbols-outlined text-[14px] ${portActionBusy ? 'animate-spin' : ''}`}>
                    {portActionBusy ? 'refresh' : (portScanState.status === 'Scanning' ? 'cancel' : 'radar')}
                  </span>
                  {portActionBusy ? (portScanState.status === 'Scanning' ? 'Cancelling...' : 'Starting...') : (portScanState.status === 'Scanning' ? 'Cancel Scan' : 'Scan Ports')}
                </button>
                <button
                  onClick={handleClearPorts}
                  disabled={openPorts.length === 0 || portScanState.status === 'Scanning' || !device}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[14px]">delete_outline</span>
                  Clear Ports
                </button>
              </div>


            </div>

            {/* Error state */}
            {portScanState.error && (
              <div className="px-5 py-3 bg-red-50 dark:bg-red-900/20 border-b border-red-100 dark:border-red-800/30 text-xs text-red-600 dark:text-red-400 font-medium">
                {portScanState.error}
              </div>
            )}

            {openPorts.length === 0 ? (
              <div className="py-10 px-6 flex flex-col items-center justify-center gap-2 text-center">
                <span className={`material-symbols-outlined text-4xl text-slate-300 dark:text-slate-600 ${portScanState.status === 'Scanning' ? 'animate-pulse' : ''}`}>
                  {portScanState.status === 'Scanning' ? 'radar' : 'door_front'}
                </span>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  {portScanState.status === 'Scanning' ? `Scanning ${device?.ip}…` : 'No port data available'}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  {portScanState.status === 'Scanning' ? 'Scanning all ports (0-65535) with service detection. This may take 5-30 minutes.' : 'Click "Scan Ports" to scan all ports and detect services.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60">
                      <th className="px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider w-16">Port</th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider w-16">Proto</th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider w-24">Service</th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Version</th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider w-20">Risk</th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider w-16">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                    {[...openPorts].sort((a, b) => {
                      const riskMap = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
                      const riskA = riskMap[getRiskForPort(a) || 'Low'] || 0;
                      const riskB = riskMap[getRiskForPort(b) || 'Low'] || 0;
                      return riskB - riskA;
                    }).map((p, idx) => {
                      const risk = getRiskForPort(p);
                      let rowBg = "even:bg-slate-50/30 dark:even:bg-slate-800/20 hover:bg-slate-100/50 dark:hover:bg-slate-800/40";
                      
                      if (risk === 'High' || risk === 'Critical') {
                        rowBg = "bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40";
                      } else if (risk === 'Medium') {
                        rowBg = "bg-yellow-50 dark:bg-yellow-900/20 hover:bg-yellow-100 dark:hover:bg-yellow-900/40";
                      }

                      return (
                        <tr key={idx} className={`${rowBg} transition-colors`}>
                          <td className="px-4 py-2.5 font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">{p.port}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 uppercase">{p.protocol}</td>
                          <td className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 truncate">{p.service}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 truncate" title={p.version}>{p.version || '—'}</td>
                          <td className="px-4 py-2.5">
                            {(() => {
                              const riskColors = {
                                Critical: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
                                High:     'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
                                Medium:   'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-500',
                                Low:      'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
                              };
                              return risk
                                ? <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase ${riskColors[risk]}`}>{risk}</span>
                                : <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">Safe</span>;
                            })()}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                              {p.state}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Vulnerabilities */}
          <div id="vulnerabilities" className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-red-500">bug_report</span>
                Detected Vulnerabilities
              </h3>
              <span className="text-xs font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 px-2 py-1 rounded tabular-nums">{vulnerabilities.length} Total</span>
            </div>
            <VulnerabilityExplorer
              vulnerabilities={vulnerabilities}
              onStatusChange={handleVulnerabilityStatusChange}
            />
          </div>
        </div>
        </div>
      </section>
    </div>
  );
};

export default DeviceDetails;



