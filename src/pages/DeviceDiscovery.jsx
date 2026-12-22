import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
import EmptyState from '../components/ui/EmptyState';
import BackLink from '../components/ui/BackLink';
import MissingToolsNotice from '../components/scans/MissingToolsNotice';
const { canAccessFeature } = require('../shared/rbac');

const DISCOVERY_FILTER_STORAGE_KEY = 'device_discovery_filters';
const PAGE_SIZE = 10; // devices shown per page

// Scan types that perform host discovery (i.e. populate scan.devices with the
// devices they found). Vulnerability / web scans are excluded on purpose.
const DISCOVERY_SCAN_TYPES = new Set([
  'Full Discovery Scan',
  'Full Scan (Ports & OS)',
  'Deep Discovery (Aggressive)',
  'Quick Scan (Ping Sweep)'
]);

const scanTimestamp = (s) => new Date(s.ended_at || s.started_at || s.scheduled_at || 0).getTime();

// "New" devices = those found by the most recent completed discovery scan that
// were NOT present in the discovery scan before it. Needs at least two scans to
// establish a baseline; otherwise nothing is flagged (we don't mark everything new).
const computeNewDeviceIds = (scans) => {
  const discovery = (scans || [])
    .filter(s => s.status === 'Completed' && DISCOVERY_SCAN_TYPES.has(s.scan_type))
    .sort((a, b) => scanTimestamp(b) - scanTimestamp(a));
  if (discovery.length < 2) return new Set();

  const idsOf = (scan) => new Set((scan.devices || []).map(d => String(d && d._id ? d._id : d)));
  const latestIds = idsOf(discovery[0]);
  const prevIds = idsOf(discovery[1]);

  const result = new Set();
  latestIds.forEach((id) => { if (!prevIds.has(id)) result.add(id); });
  return result;
};

const getSavedDiscoveryFilters = () => {
  try {
    return JSON.parse(localStorage.getItem(DISCOVERY_FILTER_STORAGE_KEY) || '{}');
  } catch (error) {
    return {};
  }
};

// Build a compact page list with ellipses for large result sets.
const buildPageList = (current, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('…');
  for (let i = left; i <= right; i++) pages.push(i);
  if (right < total - 1) pages.push('…');
  pages.push(total);
  return pages;
};

const DeviceDiscovery = () => {
  const navigate = useNavigate();
  const { addScan, activeDiscoveryScans } = useScan();
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
  const canMutateDevices = canAccessFeature(currentUser, 'deviceMutation');
  const [ipRange, setIpRange] = useState(() => {
    // Prefer the subnet configured in Settings (scanPreferences.targetRange),
    // falling back to the last-used discovery range, then a sensible default.
    try {
      const prefs = JSON.parse(localStorage.getItem('scanPreferences') || '{}');
      if (prefs.targetRange) return prefs.targetRange;
    } catch (error) { /* ignore */ }
    return localStorage.getItem('discovery_ipRange') || '192.168.0.0/24';
  });
  const [scanType, setScanType] = useState(localStorage.getItem('discovery_scanType') || 'Full Discovery Scan'); // Default matching option
  const [scheduledTime, setScheduledTime] = useState('');
  const savedFilters = getSavedDiscoveryFilters();
  const [searchQuery, setSearchQuery] = useState(savedFilters.searchQuery || '');
  const [filterStatus, setFilterStatus] = useState(savedFilters.filterStatus || 'All');
  const [filterRisk, setFilterRisk] = useState(savedFilters.filterRisk || 'All');
  const [sortConfig, setSortConfig] = useState(savedFilters.sortConfig || { key: 'risk', direction: 'desc' });
  const [showDeleteAllDevicesModal, setShowDeleteAllDevicesModal] = useState(false);
  const [isDeletingAllDevices, setIsDeletingAllDevices] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [scanState, setScanState] = useState({
    status: 'Idle',
    progress: 0,
    method: 'Ping Sweep',
    startTime: '-',
    lastCompleted: null,
    error: null,
    summary: null,
    scanId: null
  });

  const pollIntervalRef = useRef(null);
  const location = useLocation();
  const inventoryRef = useRef(null);

  // Arriving from the dashboard "Devices at Risk" tile: scroll to the inventory,
  // which is already sorted riskiest-first.
  useEffect(() => {
    if (!location.state?.focusAtRisk) return;
    const t = setTimeout(() => {
      inventoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 250);
    return () => clearTimeout(t);
  }, [location.state]);

  const globalRunningScan = activeDiscoveryScans && activeDiscoveryScans.length > 0 
    ? activeDiscoveryScans.find(s => s.status === 'Running' || s.status === 'Pending') 
    : null;
  const isScanning = !!globalRunningScan;

  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  const [discoveredDevices, setDiscoveredDevices] = useState([]);
  const [allVulnerabilities, setAllVulnerabilities] = useState([]);

  const [kpiStats, setKpiStats] = useState({
    total: 0,
    new: 0,
    unknown: 0,
    offline: 0
  });

  useEffect(() => {
    localStorage.setItem('discovery_ipRange', ipRange);
    localStorage.setItem('discovery_scanType', scanType);
  }, [ipRange, scanType]);

  // Pull the target subnet configured in Settings so changes there flow through
  // to the discovery target range.
  useEffect(() => {
    fetch('http://localhost:5000/api/data/system/config')
      .then(res => (res.ok ? res.json() : null))
      .then(config => {
        const targetRange = config?.scanPreferences?.targetRange;
        if (targetRange) {
          setIpRange(targetRange);
          localStorage.setItem('scanPreferences', JSON.stringify(config.scanPreferences));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem(DISCOVERY_FILTER_STORAGE_KEY, JSON.stringify({
      searchQuery,
      filterStatus,
      filterRisk,
      sortConfig
    }));
  }, [searchQuery, filterStatus, filterRisk, sortConfig]);

  const fetchData = () => {
    Promise.all([
      fetch('http://localhost:5000/api/data/devices').then(res => res.json()),
      fetch('http://localhost:5000/api/data/vulnerabilities').then(res => res.json()),
      fetch('http://localhost:5000/api/data/scans').then(res => res.ok ? res.json() : [])
    ])
      .then(([devicesData, vulnsData, scansData]) => {
        let cUnknown = 0;
        let cOffline = 0;
        let cNew = 0;
        const newDeviceIds = computeNewDeviceIds(scansData);

        const enhancedDevices = devicesData.map(d => {
          const deviceVulns = vulnsData.filter(v => v.device_id && v.device_id._id === d._id);
          let riskLevel = 'Low';
          let hasHigh = false;
          let hasMedium = false;
          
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

          const osStr = d.operating_system || 'Unknown';
          const statStr = d.status || 'Offline';

          if (osStr === 'Unknown' || osStr === 'Unknown OS') cUnknown++;
          if (statStr.toLowerCase() === 'offline') cOffline++;

          const isNew = newDeviceIds.has(String(d._id));
          if (isNew) cNew++;

          let dType = 'Workstation';
          if (osStr.toLowerCase().includes('ubuntu') || osStr.toLowerCase().includes('debian') || osStr.toLowerCase().includes('centos')) dType = 'Server';
          if (osStr.toLowerCase().includes('cisco') || osStr.toLowerCase().includes('pfsense')) dType = 'Network';

          return {
            id: d._id,
            name: d.hostname && d.hostname !== 'Unknown' ? d.hostname : d.ip_address,
            ip: d.ip_address,
            mac: d.mac_address || 'Unknown',
            os: osStr,
            type: dType,
            status: statStr === 'Online' ? 'Active' : 'Offline',
            risk: riskLevel,
            lastSeen: d.last_seen ? new Date(d.last_seen).toLocaleString() : 'Unknown',
            openPortsCount: (d.open_ports || []).length,
            openPorts: d.open_ports || [],
            isNew,
            fromDb: true
          };
        });

        setAllVulnerabilities(vulnsData);
        setKpiStats({
          total: devicesData.length,
          new: cNew,
          unknown: cUnknown,
          offline: cOffline
        });
        setDiscoveredDevices(enhancedDevices);
      })
      .catch(err => console.error('Failed to fetch devices/vulns:', err));
  };

  useEffect(() => {
    fetchData();
    // Check for running discovery scans on mount to "resume" tracking
    fetch('http://localhost:5000/api/data/scans')
      .then(res => res.json())
      .then(data => {
        const running = data.find(s => (s.status === 'Running' || s.status === 'Pending') && DISCOVERY_SCAN_TYPES.has(s.scan_type));
        if (running) {
          setScanState(prev => ({
            ...prev,
            status: running.status,
            progress: running.progress || 0,
            method: running.scan_type,
            scanId: running._id,
            startTime: running.started_at ? new Date(running.started_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '-',
            summary: running.result_summary
          }));
          startPolling(running._id);
        }

        // Derive "Last Completed" from the most recent finished scan (real data).
        const lastDone = (data || [])
          .filter(s => s.status === 'Completed' && s.ended_at)
          .sort((a, b) => new Date(b.ended_at) - new Date(a.ended_at))[0];
        if (lastDone) {
          setScanState(prev => ({ ...prev, lastCompleted: new Date(lastDone.ended_at).toLocaleString() }));
        }
      })
      .catch(console.error);
  }, []);

  const startPolling = (scanId) => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = setInterval(async () => {
      try {
        const statusRes = await fetch(`http://localhost:5000/api/data/scans/${scanId}/status`);
        if (!statusRes.ok) return;
        const scanData = await statusRes.json();

        setScanState(prev => ({
          ...prev,
          status: scanData.status,
          progress: scanData.progress || 0,
          method: scanData.scan_type || prev.method,
          summary: scanData.result_summary,
          error: scanData.error_message
        }));

        if (scanData.status === 'Completed' || scanData.status === 'Failed' || scanData.status === 'Cancelled') {
          clearInterval(pollIntervalRef.current);
          if (scanData.status === 'Completed') {
            setScanState(prev => ({ ...prev, lastCompleted: new Date().toLocaleString() }));
            fetchData();
          }
        }
      } catch (pollErr) {
        console.error("Polling error", pollErr);
      }
    }, 2000);
  };

  const handleScan = async () => {
    if (scanType === 'Scheduled Scan' && !scheduledTime) {
      alert('Please select a valid date and time for the scan.');
      return;
    }

    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);

    setScanState(prev => ({
      ...prev,
      status: scanType === 'Scheduled Scan' ? 'Scheduled' : 'Pending',
      progress: 0,
      method: scanType,
      startTime: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
      error: null,
      summary: null
    }));

    try {
      const userStr = localStorage.getItem('user');
      const userObj = userStr ? JSON.parse(userStr) : null;
      const userId = userObj ? (userObj._id || userObj.id) : null;

      const startRes = await fetch('http://localhost:5000/api/data/scans/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          target: ipRange, 
          scanType, 
          scheduledTime,
          triggeredBy: userId,
          triggeredByEmail: userObj ? userObj.email : null
        })
      });
      
      const startData = await startRes.json();
      if (!startRes.ok) throw new Error(startData.error || 'Failed to start scan');

      const scanId = startData.scanId;
      setScanState(prev => ({ ...prev, status: 'Running', scanId: scanId }));
      addScan(scanId);

      // Start polling
      startPolling(scanId);
      
    } catch (err) {
      console.error(err);
      setScanState(prev => ({
        ...prev,
        status: 'Failed',
        error: err.message
      }));
    }
  };

  const handleCancelGlobalScan = async () => {
    if (!globalRunningScan) return;

    try {
      const res = await fetch(`http://localhost:5000/api/data/scans/${globalRunningScan._id}/cancel`, {
        method: 'POST'
      });
      if (!res.ok) throw new Error('Failed to cancel scan');
      
      if (scanState.scanId === globalRunningScan._id) {
        setScanState(prev => ({
          ...prev,
          status: 'Cancelled',
          summary: 'Scan was manually cancelled by user.'
        }));
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      }
      addScan(globalRunningScan._id);
    } catch (err) {
      console.error(err);
      alert('Failed to cancel scan: ' + err.message);
    }
  };

  const handleDeleteDevice = async (e, deviceId) => {

    e.stopPropagation();
    if (!window.confirm('Remove this device from the database?')) return;
    try {
      const res = await fetch(`http://localhost:5000/api/data/devices/${deviceId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete device');
      setDiscoveredDevices(prev => prev.filter(d => d.id !== deviceId));
      setKpiStats(prev => ({ ...prev, total: prev.total - 1 }));
    } catch (err) {
      console.error('Delete error:', err);
      alert('Failed to delete device: ' + err.message);
    }
  };

  const handleDeleteAllDevices = async () => {
    setIsDeletingAllDevices(true);
    try {
      const res = await fetch('http://localhost:5000/api/data/devices', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete all devices');
      setDiscoveredDevices([]);
      setKpiStats({ total: 0, new: 0, unknown: 0, offline: 0 });
      setShowDeleteAllDevicesModal(false);
    } catch (err) {
      console.error('Delete all error:', err);
    } finally {
      setIsDeletingAllDevices(false);
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      'Active': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      'Unknown': 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-200 dark:border-orange-800',
      'Offline': 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
    };
    return (
      <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${styles[status]}`}>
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
      <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${styles[risk]}`}>
        {risk}
      </span>
    );
  };

  const filteredDevices = discoveredDevices.filter(device => {
    const query = searchQuery.toLowerCase();
    const queryMatch = device.name.toLowerCase().includes(query) ||
      device.ip.toLowerCase().includes(query) ||
      device.mac.toLowerCase().includes(query);

    const statusMatch = filterStatus === 'All' || device.status === filterStatus;
    const riskMatch = filterRisk === 'All' || device.risk === filterRisk;

    return queryMatch && statusMatch && riskMatch;
  });

  const sortedDevices = [...filteredDevices].sort((a, b) => {
    if (!sortConfig.key) return 0;
    
    let aValue = a[sortConfig.key];
    let bValue = b[sortConfig.key];

    if (sortConfig.key === 'lastSeen') {
      // lastSeen is now a real locale date string — parse to timestamp for comparison
      const parseLastSeen = (str) => {
        if (!str || str === 'Unknown') return 0;
        const ts = Date.parse(str);
        return isNaN(ts) ? 0 : ts;
      };
      aValue = parseLastSeen(aValue);
      bValue = parseLastSeen(bValue);
    } else if (sortConfig.key === 'ip') {
      const parseIP = (ip) => ip.split('.').map(num => num.padStart(3, '0')).join('');
      aValue = parseIP(aValue);
      bValue = parseIP(bValue);
    } else if (sortConfig.key === 'risk') {
      const riskMap = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
      aValue = riskMap[aValue] || 0;
      bValue = riskMap[bValue] || 0;
    } else if (typeof aValue === 'string') {
      aValue = aValue.toLowerCase();
      bValue = bValue.toLowerCase();
    }

    if (aValue < bValue) {
      return sortConfig.direction === 'asc' ? -1 : 1;
    }
    if (aValue > bValue) {
      return sortConfig.direction === 'asc' ? 1 : -1;
    }
    return 0;
  });

  // ── pagination (10 devices per page over the filtered + sorted list) ──
  const totalPages = Math.max(1, Math.ceil(sortedDevices.length / PAGE_SIZE));
  const paginatedDevices = sortedDevices.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageStart = sortedDevices.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, sortedDevices.length);

  // Jump back to page 1 whenever the result set changes shape.
  useEffect(() => { setCurrentPage(1); }, [searchQuery, filterStatus, filterRisk, sortConfig]);
  // Keep the current page in range after deletions or filtering.
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) return <span className="material-symbols-outlined text-[14px] opacity-0 group-hover:opacity-40 ml-1 transition-opacity">unfold_more</span>;
    return sortConfig.direction === 'asc' 
      ? <span className="material-symbols-outlined text-[14px] text-primary ml-1">arrow_upward</span>
      : <span className="material-symbols-outlined text-[14px] text-primary ml-1">arrow_downward</span>;
  };

  const handleExportLog = () => {
    let reportContent = "=== CYBERGUARD DEVICE DISCOVERY REPORT ===\n";
    reportContent += `Generated: ${new Date().toLocaleString()}\n`;
    reportContent += `Total Devices Exported: ${sortedDevices.length}\n\n`;

    sortedDevices.forEach((device, index) => {
      const deviceVulns = allVulnerabilities.filter(v => v.device_id && v.device_id._id === device.id);
      
      reportContent += `=================================================\n`;
      reportContent += `DEVICE [${index + 1}/${sortedDevices.length}]: ${device.name}\n`;
      reportContent += `=================================================\n`;
      reportContent += `Status: ${device.status}\n`;
      reportContent += `Risk Level: ${device.risk}\n`;
      reportContent += `Last Seen: ${device.lastSeen}\n`;
      reportContent += `IP Address: ${device.ip}\n`;
      reportContent += `MAC Address: ${device.mac}\n`;
      reportContent += `Device Type: ${device.type}\n`;
      reportContent += `Operating System: ${device.os}\n\n`;

      reportContent += `--- DEVICE INFORMATION ---\n`;
      reportContent += `General\n`;
      reportContent += `Hostname: ${device.name}\n`;
      reportContent += `Device Type: ${device.type}\n`;
      reportContent += `OS: ${device.os}\n\n`;

      const subIp = device.ip.split('.').slice(0,3).join('.');
      reportContent += `Network Details\n`;
      reportContent += `Subnet (inferred /24): ${subIp}.0/24\n\n`;

      reportContent += `Security Overview\n`;
      reportContent += `Risk Level: ${device.risk}\n`;
      reportContent += `Total CVEs: ${deviceVulns.length}\n`;
      reportContent += `Status: ${device.risk === 'Critical' || device.risk === 'High' ? 'Needs Attention' : device.risk === 'Medium' ? 'Monitor Closely' : 'Secure'}\n\n`;

      reportContent += `--- OPEN PORTS & SERVICES ---\n`;
      if (device.openPorts && device.openPorts.length > 0) {
        reportContent += `Port\tProtocol\tService\tVersion\tState\n`;
        device.openPorts.forEach(port => {
          reportContent += `${port.port}\t${port.protocol}\t${port.service}\t${port.version || '-'}\t${port.state}\n`;
        });
      } else {
        reportContent += `No open ports recorded.\n`;
      }
      reportContent += `\n`;

      reportContent += `--- DETECTED VULNERABILITIES ---\n`;
      if (deviceVulns.length === 0) {
        reportContent += `No vulnerabilities detected.\n`;
      } else {
        reportContent += `Vulnerability ID | Severity | Status | Description\n`;
        deviceVulns.forEach(v => {
          const cve = v.cve_id || 'CVE-UNKNOWN';
          const sev = v.severity_level || 'Unknown';
          const desc = v.description.replace(/\n/g, ' ').substring(0, 80);
          reportContent += `${cve} | ${sev} | Open | ${desc}...\n`;
        });
      }
      reportContent += `\n\n`;
    });

    const blob = new Blob([reportContent], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cyberguard_device_logs_${new Date().getTime()}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const handleExportExcel = async () => {
    const devicesData = [];
    const portsData = [];

    sortedDevices.forEach(device => {
      devicesData.push({
        'Device Name': device.name,
        'IP Address': device.ip,
        'MAC Address': device.mac,
        'Device Type': device.type,
        'OS': device.os,
        'Status': device.status,
        'Risk Level': device.risk,
        'Last Seen': device.lastSeen,
        'Total Open Ports': device.openPortsCount
      });

      if (device.openPorts && device.openPorts.length > 0) {
        device.openPorts.forEach(port => {
          portsData.push({
            'Device Name': device.name,
            'IP Address': device.ip,
            'Port': port.port,
            'Protocol': port.protocol,
            'Service': port.service,
            'Version': port.version || '',
            'State': port.state
          });
        });
      }
    });

    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const wsDevices = XLSX.utils.json_to_sheet(devicesData);
    XLSX.utils.book_append_sheet(wb, wsDevices, "Devices");

    if (portsData.length > 0) {
      const wsPorts = XLSX.utils.json_to_sheet(portsData);
      XLSX.utils.book_append_sheet(wb, wsPorts, "Open Ports");
    }

    XLSX.writeFile(wb, `cyberguard_discovery_${new Date().getTime()}.xlsx`);
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <BackLink />
      {/* ── page header ── */}
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
              Device Discovery
            </h1>
            {isScanning && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary"></span>
                </span>
                Scanning
              </span>
            )}
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Scan and identify active devices across the internal network
          </p>
        </div>
      </div>

      <MissingToolsNotice requires={['nmap']} />

      {/* ── scan control panel ── */}
      <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60 p-6 flex flex-col md:flex-row gap-4 items-end justify-between shadow-sm">
        <div className="flex flex-col md:flex-row gap-4 flex-1">
          <div className="flex flex-col gap-2 flex-1 max-w-sm">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Target IP Range</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">podcasts</span>
              <input 
                type="text" 
                value={ipRange}
                onChange={(e) => setIpRange(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-slate-900 dark:text-white sm:text-sm transition-shadow"
                placeholder="e.g. 192.168.1.0/24"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2 w-full md:w-64">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Scan Type</label>
            <div className="relative">
              <select 
                value={scanType}
                onChange={(e) => setScanType(e.target.value)}
                className="w-full pl-4 pr-10 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-slate-900 dark:text-white sm:text-sm appearance-none transition-shadow"
              >
                <option>Full Discovery Scan</option>
                <option>Full Scan (Ports & OS)</option>
                <option>Deep Discovery (Aggressive)</option>
                <option>Quick Scan (Ping Sweep)</option>
                <option>Scheduled Scan</option>
              </select>
              <span className="absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 pointer-events-none">expand_more</span>
            </div>
          </div>
          {scanType === 'Scheduled Scan' && (
            <div className="flex flex-col gap-2 w-full md:w-56 animate-fade-in">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Date & Time</label>
              <div className="relative">
                <input 
                  type="datetime-local" 
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full pl-4 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-slate-900 dark:text-white sm:text-sm transition-shadow"
                />
              </div>
            </div>
          )}
        </div>
        {isScanning ? (
          <button 
            onClick={handleCancelGlobalScan}
            className="flex items-center gap-2 px-6 py-2 rounded-lg font-medium text-white transition-all bg-red-500 hover:bg-red-600 shadow-xl shadow-red-500/20"
          >
            <span className="material-symbols-outlined">cancel</span>
            Cancel Active Scan
          </button>
        ) : (
          <button 
            onClick={handleScan}
            className="flex items-center gap-2 px-6 py-2 rounded-lg font-medium text-white transition-all bg-primary hover:bg-primary/90 shadow-md hover:shadow-lg"
          >
            <span className="material-symbols-outlined">
               {scanType === 'Scheduled Scan' ? 'calendar_clock' : 'radar'}
            </span>
            {scanType === 'Scheduled Scan' ? 'Schedule Scan' : 'Start Discovery'}
          </button>
        )}
      </div>

      {/* Discovery Scan Status Panel */}
      {scanState.status !== 'Idle' && (
        <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60 p-6 flex flex-col gap-6 shadow-sm relative overflow-hidden animate-fade-in">
          {/* Header */}
          <div className="flex justify-between items-center">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Discovery Scan Status</h3>
            <div className="flex items-center gap-3">
              <div className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 ${
                  scanState.status === 'Running' ? 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800' :
                  scanState.status === 'Completed' ? 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800' :
                  scanState.status === 'Cancelled' ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900/50 dark:text-slate-400 dark:border-slate-800' :
                  'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800'
                }`}>
                {scanState.status === 'Running' && <span className="size-2 rounded-full bg-blue-500 animate-pulse"></span>}
                {scanState.status}
              </div>
            </div>

          </div>

          {/* Progress Bar */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Progress: {scanState.progress}%</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800/80 rounded-full h-2.5 overflow-hidden">
              <div 
                className={`h-2.5 rounded-full transition-all duration-1000 ease-out relative ${
                  scanState.status === 'Running' ? 'bg-blue-500' : 
                  scanState.status === 'Completed' ? 'bg-emerald-500' : 'bg-red-500'
                }`} 
                style={{ width: `${scanState.progress}%` }}
              >
                {scanState.status === 'Running' && (
                  <div className="absolute inset-0 overflow-hidden rounded-full animate-pulse bg-white/30" />
                )}
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-2">
            <div className="flex flex-col gap-1 col-span-2 md:col-span-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status Information</p>
              <p className={`text-sm font-medium ${scanState.error ? 'text-red-500' : 'text-slate-900 dark:text-white'}`}>
                {scanState.error || scanState.summary || (scanState.status === 'Running' ? 'Scanning...' : 'Idle')}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Scan Method</p>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{scanState.method}</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Started</p>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{scanState.startTime}</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Last Completed</p>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{scanState.lastCompleted || 'No scans yet'}</p>
            </div>
          </div>
        </div>
      )}

      {/* ── overview KPIs ── */}
      <section className="space-y-4">
        <SectionLabel>Overview</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { label: 'Total Discovered', value: kpiStats.total, icon: 'devices', color: 'text-primary', bg: 'bg-primary/10' },
            { label: 'New Devices', value: kpiStats.new, icon: 'fiber_new', color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
            { label: 'Unknown OS', value: kpiStats.unknown, icon: 'help_outline', color: 'text-amber-500', bg: 'bg-amber-500/10' },
            { label: 'Offline Devices', value: kpiStats.offline, icon: 'wifi_off', color: 'text-slate-500', bg: 'bg-slate-500/10' }
          ].map((stat, i) => (
            <div key={i} className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60 p-5 flex items-center gap-4 shadow-sm hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${stat.bg} ${stat.color}`}>
                <span className="material-symbols-outlined text-[22px]">{stat.icon}</span>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">{stat.label}</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── discovered devices ── */}
      <section ref={inventoryRef} className="space-y-4 scroll-mt-6">
        <SectionLabel>Discovered Devices</SectionLabel>
        <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm overflow-hidden flex flex-col">
        {/* Table Toolbar */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row gap-4 items-center justify-between bg-slate-50/50 dark:bg-slate-800/20">
          <div className="relative w-full sm:w-80">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400">search</span>
            <input 
              type="text" 
              placeholder="Search by IP, Name, or MAC..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-sm transition-shadow"
            />
          </div>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <div className="flex gap-2">
              <select 
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-primary focus:border-primary appearance-none outline-none pr-8 relative transition-colors"
                style={{ backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%2394a3b8%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right .7rem top 50%', backgroundSize: '.65rem auto' }}
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Offline">Offline</option>
                <option value="Unknown">Unknown</option>
              </select>

              <select 
                value={filterRisk}
                onChange={(e) => setFilterRisk(e.target.value)}
                className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-primary focus:border-primary appearance-none outline-none pr-8 relative transition-colors"
                style={{ backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%2394a3b8%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right .7rem top 50%', backgroundSize: '.65rem auto' }}
              >
                <option value="All">All Risks</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            
            <div className="relative">
              <button 
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm"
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

            <button
              onClick={() => setShowDeleteAllDevicesModal(true)}
              disabled={discoveredDevices.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-red-500 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed border border-red-500 rounded-lg text-sm font-semibold text-white transition-all shadow-sm hover:shadow-md focus:ring-4 focus:ring-red-500/20"
            >
              <span className="material-symbols-outlined text-[18px]">delete_sweep</span>
              Delete All
            </button>
          </div>
        </div>

        {/* Devices Table */}
        <div className="overflow-x-auto w-full">
          {sortedDevices.length === 0 ? (
            <EmptyState
              icon={discoveredDevices.length === 0 ? 'travel_explore' : 'filter_alt_off'}
              title={discoveredDevices.length === 0 ? 'No devices discovered yet' : 'No devices match these filters'}
              description={discoveredDevices.length === 0 ? 'Run a discovery scan to populate this inventory.' : 'Try clearing search, status, or risk filters to broaden the device list.'}
              actionLabel={discoveredDevices.length === 0 ? 'Start Discovery' : undefined}
              onAction={discoveredDevices.length === 0 ? handleScan : undefined}
              secondaryLabel={discoveredDevices.length > 0 ? 'Clear Filters' : undefined}
              onSecondary={discoveredDevices.length > 0 ? () => {
                setSearchQuery('');
                setFilterStatus('All');
                setFilterRisk('All');
              } : undefined}
            />
          ) : (
            <table className="w-full text-left border-collapse table-fixed">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                <th className="px-3 py-3 w-1/4 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('name')}>
                  <div className="flex items-center">Device Name {renderSortIcon('name')}</div>
                </th>
                <th className="px-3 py-3 w-[12%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('ip')}>
                  <div className="flex items-center">IP Address {renderSortIcon('ip')}</div>
                </th>
                <th className="px-3 py-3 w-[15%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('mac')}>
                  <div className="flex items-center">MAC Address {renderSortIcon('mac')}</div>
                </th>
                <th className="px-3 py-3 w-[18%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('os')}>
                  <div className="flex items-center">OS & Type {renderSortIcon('os')}</div>
                </th>
                <th className="px-3 py-3 w-[8%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('openPortsCount')}>
                  <div className="flex items-center">Ports {renderSortIcon('openPortsCount')}</div>
                </th>
                <th className="px-3 py-3 w-[10%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('status')}>
                  <div className="flex items-center">Status {renderSortIcon('status')}</div>
                </th>
                <th className="px-3 py-3 w-[10%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('risk')}>
                  <div className="flex items-center">Risk Level {renderSortIcon('risk')}</div>
                </th>
                <th className="px-3 py-3 w-[15%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('lastSeen')}>
                  <div className="flex items-center">Last Seen {renderSortIcon('lastSeen')}</div>
                </th>
                <th className="px-3 py-3 w-24 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-right">Actions</th>
              </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
              {paginatedDevices.map((device) => (
                <tr
                  key={device.id}
                  className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors group cursor-pointer"
                  onClick={() => navigate(`/discovery/${device.id}`)}
                >
                  <td className="px-3 py-3 truncate">
                    <div className="flex items-center gap-2.5">
                      <div className="size-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                        <span className="material-symbols-outlined text-[15px]">
                          {device.type === 'Server' ? 'dns' :
                           device.type === 'Workstation' ? 'laptop_windows' :
                           device.type === 'Network' ? 'router' :
                           device.type === 'Database' ? 'database' : 'help_center'}
                        </span>
                      </div>
                      <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">{device.name}</span>
                      {device.isNew && (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                          <span className="material-symbols-outlined text-[12px]">fiber_new</span>
                          New
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs font-mono text-slate-600 dark:text-slate-400 truncate">{device.ip}</td>
                  <td className="px-3 py-3 text-[11px] font-mono text-slate-500 dark:text-slate-500 truncate">{device.mac}</td>
                  <td className="px-3 py-3 truncate">
                    <div className="flex flex-col truncate">
                      <span className="text-[13px] font-medium text-slate-700 dark:text-slate-300 leading-tight truncate">{device.os}</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-500 mt-0.5 truncate">{device.type}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {device.openPortsCount}
                    </span>
                  </td>
                  <td className="px-3 py-3">{getStatusBadge(device.status)}</td>
                  <td className="px-3 py-3">{getRiskBadge(device.risk)}</td>
                  <td className="px-3 py-3 text-[11px] text-slate-500 dark:text-slate-400 truncate">{device.lastSeen}</td>
                  <td className="px-3 py-3 text-right">
                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {canMutateDevices && (
                        <button 
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                          title="Delete device"
                          onClick={(e) => handleDeleteDevice(e, device.id)}
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      )}
                      <button 
                        className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                        title="View details"
                        onClick={(e) => { e.stopPropagation(); navigate(`/discovery/${device.id}`); }}
                      >
                        <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination footer */}
        {sortedDevices.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{sortedDevices.length}</span> devices
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                aria-label="Previous page"
                className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">chevron_left</span>
              </button>
              {buildPageList(currentPage, totalPages).map((page, i) =>
                page === '…' ? (
                  <span key={`gap-${i}`} className="w-9 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
                ) : (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-current={currentPage === page ? 'page' : undefined}
                    className={`h-9 min-w-9 px-2 rounded-lg text-sm font-semibold tabular-nums transition-colors ${
                      currentPage === page
                        ? 'bg-primary text-white shadow-sm shadow-primary/25'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    {page}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                aria-label="Next page"
                className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">chevron_right</span>
              </button>
            </div>
          </div>
        )}
        </div>
      </section>

      {/* Delete All Devices Modal */}
      {showDeleteAllDevicesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="size-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-500 mb-2">
                <span className="material-symbols-outlined text-3xl">delete_forever</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Delete All Devices?</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                This will permanently remove <strong className="text-slate-900 dark:text-white">all {discoveredDevices.length} devices</strong> along with all associated vulnerabilities and scan records from the database. This action <strong className="text-red-500">cannot be undone</strong>.
              </p>

              <div className="flex gap-3 w-full mt-4">
                <button
                  onClick={() => setShowDeleteAllDevicesModal(false)}
                  disabled={isDeletingAllDevices}
                  className="flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteAllDevices}
                  disabled={isDeletingAllDevices}
                  className="flex-1 px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-500 hover:bg-red-600 text-white transition-colors focus:ring-4 focus:ring-red-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isDeletingAllDevices ? (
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

// Lightweight section divider, matching the dashboard's scannable-zone pattern.
const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

export default DeviceDiscovery;
