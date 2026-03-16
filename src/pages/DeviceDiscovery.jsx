import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const DeviceDiscovery = () => {
  const navigate = useNavigate();
  const [ipRange, setIpRange] = useState('192.168.1.0/24');
  const [scanType, setScanType] = useState('Quick Scan (Ping Sweep)'); // Default matching option
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterRisk, setFilterRisk] = useState('All');
  const [sortConfig, setSortConfig] = useState({ key: 'lastSeen', direction: 'asc' });
  
  const [scanState, setScanState] = useState({
    status: 'Idle',
    progress: 0,
    hostsScanned: 0,
    totalHosts: 254,
    timeRemaining: 0,
    method: 'Ping Sweep',
    startTime: '-',
    lastCompleted: 'Yesterday, 10:34 AM'
  });

  const scanIntervalRef = useRef(null);
  const isScanning = scanState.status === 'Running';

  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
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
    Promise.all([
      fetch('http://localhost:5000/api/data/devices').then(res => res.json()),
      fetch('http://localhost:5000/api/data/vulnerabilities').then(res => res.json())
    ])
      .then(([devicesData, vulnsData]) => {
        let maxNew = 0;
        let cUnknown = 0;
        let cOffline = 0;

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

          if (osStr === 'Unknown') cUnknown++;
          if (statStr.toLowerCase() === 'offline') cOffline++;
          
          // Seed files mostly happened recently, let's treat 10% randomly as "New"
          const isNew = Math.random() > 0.8;
          if(isNew) maxNew++;

          let dType = 'Workstation';
          if (osStr.toLowerCase().includes('ubuntu') || osStr.toLowerCase().includes('debian') || osStr.toLowerCase().includes('centos')) dType = 'Server';
          if (osStr.toLowerCase().includes('cisco') || osStr.toLowerCase().includes('pfsense')) dType = 'Network';

          return {
            id: d._id,
            name: d.hostname || 'Unknown',
            ip: d.ip_address,
            mac: d.mac_address || '00:00:00:00:00:00',
            os: osStr,
            type: dType,
            status: statStr === 'Online' ? 'Active' : 'Offline',
            risk: riskLevel,
            lastSeen: statStr === 'Online' ? 'Just now' : '12 hours ago',
            fromDb: true
          };
        });
        
        setAllVulnerabilities(vulnsData);

        setKpiStats({
          total: devicesData.length,
          new: maxNew,
          unknown: cUnknown,
          offline: cOffline
        });

        setDiscoveredDevices(enhancedDevices);
      })
      .catch(console.error);
  }, []);

  const handleScan = () => {
    if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);

    // Determine method from scan type
    const methodMap = {
      'Quick Scan (Ping Sweep)': 'Ping Sweep',
      'Full Scan (Ports & OS)': 'TCP Scan',
      'Deep Discovery (Aggressive)': 'Deep Scan',
      'Scheduled Scan': 'Scheduled'
    };
    
    const method = methodMap[scanType] || 'Ping Sweep';
    const total = 254; // Assuming a /24 network
    
    setScanState({
      status: 'Running',
      progress: 0,
      hostsScanned: 0,
      totalHosts: total,
      timeRemaining: 18,
      method: method,
      startTime: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
      lastCompleted: scanState.lastCompleted
    });

    scanIntervalRef.current = setInterval(() => {
      setScanState(prev => {
        if (prev.progress >= 100) {
          clearInterval(scanIntervalRef.current);
          return { 
            ...prev, 
            status: 'Completed', 
            progress: 100, 
            hostsScanned: prev.totalHosts, 
            timeRemaining: 0, 
            lastCompleted: 'Just now' 
          };
        }
        
        const newProgress = Math.min(100, prev.progress + (100 / 18));
        const newHostsScanned = Math.floor((newProgress / 100) * prev.totalHosts);
        const newTimeRemaining = Math.max(0, prev.timeRemaining - 1);
        
        return { 
          ...prev, 
          progress: Math.floor(newProgress), 
          hostsScanned: newHostsScanned, 
          timeRemaining: newTimeRemaining 
        };
      });
    }, 1000);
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
      const parseLastSeen = (str) => {
        if (!str || str === 'Just now') return 0;
        const val = parseInt(str.split(' ')[0], 10);
        if (str.includes('min')) return val;
        if (str.includes('hour')) return val * 60;
        if (str.includes('day')) return val * 1440;
        return 999999;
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

  const handleExport = () => {
    let reportContent = "=== CYBERGUARD DEVICE DISCOVERY REPORT ===\n";
    reportContent += `Generated: ${new Date().toLocaleString()}\n`;
    reportContent += `Total Devices Exported: ${sortedDevices.length}\n\n`;

    sortedDevices.forEach((device, index) => {
      // Find vulns for this device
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
      reportContent += `Vendor: ${device.os.includes('Windows') ? 'Microsoft Corporation' : device.os.includes('Ubuntu') || device.os.includes('Debian') ? 'Canonical Ltd.' : device.os.includes('Cisco') ? 'Cisco Systems' : 'Generic Vendor'}\n`;
      reportContent += `Device Type: ${device.type}\n`;
      reportContent += `OS: ${device.os}\n\n`;

      const subIp = device.ip.split('.').slice(0,3).join('.');
      reportContent += `Network Details\n`;
      reportContent += `Subnet: ${subIp}.0/24\n`;
      reportContent += `Gateway: ${subIp}.1\n`;
      reportContent += `DNS Server: ${subIp}.1\n`;
      reportContent += `VLAN ID: VLAN 10 - ${device.type} Mgmt\n\n`;

      reportContent += `Security Overview\n`;
      reportContent += `Risk Level: ${device.risk}\n`;
      reportContent += `Total CVEs: ${deviceVulns.length}\n`;
      reportContent += `Status: ${device.risk === 'Critical' || device.risk === 'High' ? 'Needs Attention' : device.risk === 'Medium' ? 'Monitor Closely' : 'Secure'}\n\n`;

      reportContent += `--- OPEN PORTS & SERVICES ---\n`;
      reportContent += `Port\tProtocol\tService\tStatus\tRisk Level\n`;
      if (device.os.includes('Windows')) {
         reportContent += `80\tTCP\tHTTP\tOpen\tHigh\n`;
         reportContent += `443\tTCP\tHTTPS\tOpen\tLow\n`;
         reportContent += `445\tTCP\tSMB\tOpen\tCritical\n`;
         reportContent += `3389\tTCP\tRDP\tFiltered\tMedium\n`;
      } else if (device.os.includes('Cisco')) {
         reportContent += `22\tTCP\tSSH\tOpen\tMedium\n`;
         reportContent += `443\tTCP\tHTTPS\tOpen\tLow\n`;
      } else {
         reportContent += `22\tTCP\tSSH\tOpen\tMedium\n`;
         reportContent += `80\tTCP\tHTTP\tOpen\tHigh\n`;
         reportContent += `443\tTCP\tHTTPS\tOpen\tLow\n`;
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

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Device Discovery</h1>
        <p className="text-slate-500 dark:text-slate-400">Scan and identify active devices across the internal network</p>
      </div>

      {/* Action Panel */}
      <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col md:flex-row gap-4 items-end justify-between shadow-sm">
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
                <option>Quick Scan (Ping Sweep)</option>
                <option>Full Scan (Ports & OS)</option>
                <option>Deep Discovery (Aggressive)</option>
                <option>Scheduled Scan</option>
              </select>
              <span className="absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 pointer-events-none">expand_more</span>
            </div>
          </div>
        </div>
        <button 
          onClick={handleScan}
          disabled={isScanning}
          className={`flex items-center gap-2 px-6 py-2 rounded-lg font-medium text-white transition-all ${
            isScanning ? 'bg-primary/70 cursor-wait' : 'bg-primary hover:bg-primary/90 shadow-md hover:shadow-lg'
          }`}
        >
          <span className={`material-symbols-outlined ${isScanning ? 'animate-spin' : ''}`}>
            {isScanning ? 'autorenew' : 'radar'}
          </span>
          {isScanning ? 'Scanning...' : 'Start Discovery'}
        </button>
      </div>

      {/* Discovery Scan Status Panel */}
      {scanState.status !== 'Idle' && (
        <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col gap-6 shadow-sm relative overflow-hidden animate-fade-in">
          {/* Header */}
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Discovery Scan Status</h3>
            <div className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border flex items-center gap-1.5 ${
                scanState.status === 'Running' ? 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800' :
                scanState.status === 'Completed' ? 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800' :
                'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800'
              }`}>
              {scanState.status === 'Running' && <span className="size-2 rounded-full bg-blue-500 animate-pulse"></span>}
              {scanState.status}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Progress: {scanState.progress}%</span>
              <span className="font-medium text-slate-500 dark:text-slate-400">Hosts scanned: {scanState.hostsScanned} / {scanState.totalHosts}</span>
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
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Estimated Time</p>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                {scanState.status === 'Running' ? `${scanState.timeRemaining} seconds` : '-'}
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
              <p className="text-sm font-medium text-slate-900 dark:text-white">{scanState.lastCompleted}</p>
            </div>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Discovered', value: kpiStats.total, icon: 'devices', color: 'text-blue-500', bg: 'bg-blue-100 dark:bg-blue-900/20' },
          { label: 'New Devices', value: kpiStats.new, icon: 'fiber_new', color: 'text-emerald-500', bg: 'bg-emerald-100 dark:bg-emerald-900/20' },
          { label: 'Unknown OS', value: kpiStats.unknown, icon: 'help_outline', color: 'text-orange-500', bg: 'bg-orange-100 dark:bg-orange-900/20' },
          { label: 'Offline Devices', value: kpiStats.offline, icon: 'wifi_off', color: 'text-slate-500', bg: 'bg-slate-100 dark:bg-slate-800' }
        ].map((stat, i) => (
          <div key={i} className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex items-center gap-4 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
            <div className={`size-12 rounded-lg flex items-center justify-center ${stat.bg} ${stat.color}`}>
              <span className="material-symbols-outlined text-2xl">{stat.icon}</span>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Main Table Section */}
      <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
        {/* Table Toolbar */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-4 items-center justify-between bg-slate-50/50 dark:bg-slate-800/20">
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
            <button 
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              Export
            </button>
          </div>
        </div>

        {/* Devices Table */}
        <div className="overflow-y-auto max-h-[500px] w-full">
          <table className="w-full text-left border-collapse table-fixed">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                <th className="px-2 py-2 w-1/4 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('name')}>
                  <div className="flex items-center">Device Name {renderSortIcon('name')}</div>
                </th>
                <th className="px-2 py-2 w-[12%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('ip')}>
                  <div className="flex items-center">IP Address {renderSortIcon('ip')}</div>
                </th>
                <th className="px-2 py-2 w-[15%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('mac')}>
                  <div className="flex items-center">MAC Address {renderSortIcon('mac')}</div>
                </th>
                <th className="px-2 py-2 w-[18%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('os')}>
                  <div className="flex items-center">OS & Type {renderSortIcon('os')}</div>
                </th>
                <th className="px-2 py-2 w-[10%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('status')}>
                  <div className="flex items-center">Status {renderSortIcon('status')}</div>
                </th>
                <th className="px-2 py-2 w-[10%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('risk')}>
                  <div className="flex items-center">Risk Level {renderSortIcon('risk')}</div>
                </th>
                <th className="px-2 py-2 w-[15%] text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('lastSeen')}>
                  <div className="flex items-center">Last Seen {renderSortIcon('lastSeen')}</div>
                </th>
                <th className="px-2 py-2 w-20 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
              {sortedDevices.map((device) => (
                <tr 
                  key={device.id} 
                  className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors group cursor-pointer"
                  onClick={() => navigate(`/discovery/${device.id}`)}
                >
                  <td className="px-2 py-2 truncate">
                    <div className="flex items-center gap-2">
                      <div className="size-6 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                        <span className="material-symbols-outlined text-[14px]">
                          {device.type === 'Server' ? 'dns' : 
                           device.type === 'Workstation' ? 'laptop_windows' :
                           device.type === 'Network' ? 'router' : 
                           device.type === 'Database' ? 'database' : 'help_center'}
                        </span>
                      </div>
                      <span className={`text-[13px] font-bold text-slate-900 dark:text-slate-100 truncate ${device.fromDb ? 'underline decoration-primary' : ''}`}>{device.name}</span>
                    </div>
                  </td>
                  <td className={`px-2 py-2 text-xs font-mono text-slate-600 dark:text-slate-400 truncate ${device.fromDb ? 'underline decoration-primary' : ''}`}>{device.ip}</td>
                  <td className={`px-2 py-2 text-[11px] font-mono text-slate-500 dark:text-slate-500 truncate ${device.fromDb ? 'underline decoration-primary' : ''}`}>{device.mac}</td>
                  <td className="px-2 py-2 truncate">
                    <div className="flex flex-col truncate">
                      <span className={`text-[13px] font-semibold text-slate-700 dark:text-slate-300 leading-tight truncate ${device.fromDb ? 'underline decoration-primary' : ''}`}>{device.os}</span>
                      <span className={`text-[10px] text-slate-500 dark:text-slate-500 mt-0.5 truncate ${device.fromDb ? 'underline decoration-primary' : ''}`}>{device.type}</span>
                    </div>
                  </td>
                  <td className="px-2 py-2">{getStatusBadge(device.status)}</td>
                  <td className="px-2 py-2">{getRiskBadge(device.risk)}</td>
                  <td className="px-2 py-2 text-[11px] text-slate-500 dark:text-slate-400 truncate">{device.lastSeen}</td>
                  <td className="px-2 py-2 text-right">
                    <button 
                      className="px-4 py-1.5 rounded-lg text-blue-600 bg-blue-50 hover:bg-blue-100 dark:text-blue-400 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 transition-colors flex items-center justify-center ml-auto opacity-0 group-hover:opacity-100"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/discovery/${device.id}`);
                      }}
                    >
                      <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default DeviceDiscovery;
