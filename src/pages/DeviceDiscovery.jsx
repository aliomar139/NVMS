import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const DeviceDiscovery = () => {
  const navigate = useNavigate();
  const [ipRange, setIpRange] = useState('192.168.1.0/24');
  const [scanType, setScanType] = useState('Quick Scan (Ping Sweep)'); // Default matching option
  const [searchQuery, setSearchQuery] = useState('');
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

  // Mock data for initial UI
  const discoveredDevices = [
    { id: 1, name: 'WIN-DC-01', ip: '192.168.1.10', mac: '00:1A:2B:3C:4D:5E', os: 'Windows Server 2022', type: 'Server', status: 'Active', risk: 'Low', lastSeen: 'Just now' },
    { id: 2, name: 'HR-Laptop-74', ip: '192.168.1.45', mac: 'F4:8E:38:AE:52:1B', os: 'Windows 11', type: 'Workstation', status: 'Active', risk: 'Medium', lastSeen: '2 mins ago' },
    { id: 3, name: 'Unknown Device', ip: '192.168.1.103', mac: 'B8:27:EB:AA:BB:CC', os: 'Linux', type: 'Unknown', status: 'Unknown', risk: 'High', lastSeen: '15 mins ago' },
    { id: 4, name: 'Core-Router-A', ip: '192.168.1.1', mac: '00:14:22:01:23:45', os: 'Cisco IOS', type: 'Network', status: 'Active', risk: 'Low', lastSeen: 'Just now' },
    { id: 5, name: 'Dev-DB-Staging', ip: '192.168.1.205', mac: '52:54:00:12:34:56', os: 'Ubuntu 22.04', type: 'Database', status: 'Offline', risk: 'Critical', lastSeen: '2 days ago' },
    { id: 6, name: 'Guest-WiFi-AP', ip: '192.168.1.5', mac: '00:23:69:89:14:1A', os: 'Ubiquiti OS', type: 'Network', status: 'Active', risk: 'Medium', lastSeen: '1 min ago' },
    { id: 7, name: 'Exec-MacBook-Pro', ip: '192.168.1.88', mac: 'C0:C1:C0:FF:EE:00', os: 'macOS 14.1', type: 'Workstation', status: 'Active', risk: 'Low', lastSeen: 'Just now' },
    { id: 8, name: 'Printer-Floor-2', ip: '192.168.1.150', mac: 'A4:5E:60:DE:AD:BE', os: 'HP JetDirect', type: 'Unknown', status: 'Active', risk: 'High', lastSeen: '10 mins ago' },
    { id: 9, name: 'Intranet-Server', ip: '192.168.1.15', mac: '00:50:56:C0:00:08', os: 'CentOS 8', type: 'Server', status: 'Active', risk: 'Critical', lastSeen: 'Just now' },
    { id: 10, name: 'Marketing-iMac', ip: '192.168.1.92', mac: '3C:07:54:2A:43:2F', os: 'macOS 13.5', type: 'Workstation', status: 'Offline', risk: 'Low', lastSeen: '5 hours ago' },
    { id: 11, name: 'Sec-Camera-BackDoor', ip: '192.168.1.210', mac: 'E0:CB:4E:55:6A:11', os: 'Linux', type: 'Unknown', status: 'Active', risk: 'Medium', lastSeen: 'Just now' },
    { id: 12, name: 'Jenkins-Build-Node', ip: '192.168.1.200', mac: '08:00:27:D1:2C:F4', os: 'Ubuntu 20.04', type: 'Server', status: 'Active', risk: 'High', lastSeen: 'Just now' }
  ];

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
    return (
      device.name.toLowerCase().includes(query) ||
      device.ip.toLowerCase().includes(query) ||
      device.mac.toLowerCase().includes(query)
    );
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
          { label: 'Total Discovered', value: '254', icon: 'devices', color: 'text-blue-500', bg: 'bg-blue-100 dark:bg-blue-900/20' },
          { label: 'New Devices', value: '12', icon: 'fiber_new', color: 'text-emerald-500', bg: 'bg-emerald-100 dark:bg-emerald-900/20' },
          { label: 'Unknown Devices', value: '3', icon: 'help_outline', color: 'text-orange-500', bg: 'bg-orange-100 dark:bg-orange-900/20' },
          { label: 'Offline Devices', value: '45', icon: 'wifi_off', color: 'text-slate-500', bg: 'bg-slate-100 dark:bg-slate-800' }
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
          <div className="flex gap-2 w-full sm:w-auto">
            <button className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
              <span className="material-symbols-outlined text-[18px]">filter_list</span>
              Filters
            </button>
            <button className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
              <span className="material-symbols-outlined text-[18px]">download</span>
              Export
            </button>
          </div>
        </div>

        {/* Devices Table */}
        <div className="overflow-x-auto overflow-y-auto max-h-[500px] w-full">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                <th className="px-3 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('name')}>
                  <div className="flex items-center">Device Name {renderSortIcon('name')}</div>
                </th>
                <th className="px-3 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('ip')}>
                  <div className="flex items-center">IP Address {renderSortIcon('ip')}</div>
                </th>
                <th className="px-3 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('mac')}>
                  <div className="flex items-center">MAC Address {renderSortIcon('mac')}</div>
                </th>
                <th className="px-3 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('os')}>
                  <div className="flex items-center">OS & Type {renderSortIcon('os')}</div>
                </th>
                <th className="px-3 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('status')}>
                  <div className="flex items-center">Status {renderSortIcon('status')}</div>
                </th>
                <th className="px-3 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('risk')}>
                  <div className="flex items-center">Risk Level {renderSortIcon('risk')}</div>
                </th>
                <th className="px-3 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer group hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={() => handleSort('lastSeen')}>
                  <div className="flex items-center">Last Seen {renderSortIcon('lastSeen')}</div>
                </th>
                <th className="pl-3 pr-8 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
              {sortedDevices.map((device) => (
                <tr 
                  key={device.id} 
                  className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors group cursor-pointer"
                  onClick={() => navigate(`/discovery/${device.id}`)}
                >
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="size-8 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                        <span className="material-symbols-outlined text-lg">
                          {device.type === 'Server' ? 'dns' : 
                           device.type === 'Workstation' ? 'laptop_windows' :
                           device.type === 'Network' ? 'router' : 
                           device.type === 'Database' ? 'database' : 'help_center'}
                        </span>
                      </div>
                      <span className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">{device.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-sm font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">{device.ip}</td>
                  <td className="px-3 py-3 text-sm font-mono text-slate-500 dark:text-slate-500 whitespace-nowrap">{device.mac}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-300 leading-tight">{device.os}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-500 mt-0.5">{device.type}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{getStatusBadge(device.status)}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{getRiskBadge(device.risk)}</td>
                  <td className="px-3 py-3 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{device.lastSeen}</td>
                  <td className="pl-3 pr-4 py-3 text-right">
                    <button 
                      className="px-2 py-1.5 rounded-lg text-sm font-medium text-primary hover:bg-primary/10 transition-colors flex items-center gap-0.5 ml-auto opacity-0 group-hover:opacity-100 whitespace-nowrap"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/discovery/${device.id}`);
                      }}
                    >
                      Expand
                      <span className="material-symbols-outlined text-[16px]">chevron_right</span>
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
