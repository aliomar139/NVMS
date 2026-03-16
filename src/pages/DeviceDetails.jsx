import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const DeviceDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  // Mock device data for the page based on requirements
  const device = {
    id: id,
    name: 'WIN-DC-01',
    ip: '192.168.1.10',
    mac: '00:1A:2B:3C:4D:5E',
    type: 'Server',
    os: 'Windows Server 2022',
    status: 'Active',
    risk: 'Medium',
    vendor: 'Microsoft Corporation',
    subnet: '192.168.1.0/24',
    gateway: '192.168.1.1',
    dns: '192.168.1.1',
    vlan: 'VLAN 10 - Server Mgmt',
    lastScan: 'Today, 10:34 AM',
    lastSeen: '2 mins ago',
    vulnerabilityCount: 3,
    securityStatus: 'Needs Attention'
  };

  const openPorts = [
    { port: 22, protocol: 'TCP', service: 'SSH', status: 'Open', risk: 'Medium' },
    { port: 80, protocol: 'TCP', service: 'HTTP', status: 'Open', risk: 'High' },
    { port: 443, protocol: 'TCP', service: 'HTTPS', status: 'Open', risk: 'Low' },
    { port: 445, protocol: 'TCP', service: 'SMB', status: 'Open', risk: 'Critical' },
    { port: 3389, protocol: 'TCP', service: 'RDP', status: 'Filtered', risk: 'Medium' }
  ];

  const [vulnerabilities, setVulnerabilities] = useState([]);

  useEffect(() => {
    fetch('http://localhost:5000/api/data/vulnerabilities')
      .then(res => res.json())
      .then(data => {
        setVulnerabilities(data.map(v => ({
          id: v.cve_id || v.title,
          severity: v.severity_level,
          description: v.description,
          status: 'Open',
          fromDb: true
        })));
      })
      .catch(console.error);
  }, []);

  const getStatusBadge = (status) => {
    const styles = {
      'Active': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      'Unknown': 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-200 dark:border-orange-800',
      'Offline': 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
    };
    
    const descriptions = {
      'Active': 'Device is currently responding on the network and active.',
      'Unknown': 'Device was detected but state and specifics are unconfirmed.',
      'Offline': 'Device was previously detected but is no longer responding.'
    };
    
    return (
      <span 
        title={descriptions[status]}
        className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase border cursor-help ${styles[status]}`}
      >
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
    
    const descriptions = {
      'Critical': 'Immediate action required. Vulnerabilities present severe risk.' ,
      'High': 'Important. Contains unpatched services or significant vulnerabilities.',
      'Medium': 'Monitor closely. Some misconfigurations or minor issues detected.',
      'Low': 'Clean. No major security concerns detected on last scan.'
    };
    
    return (
      <span 
        title={descriptions[risk]}
        className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-widest uppercase border cursor-help ${styles[risk]}`}
      >
        {risk}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-6 animate-fade-in relative pb-10">
      {/* Top Navigation */}
      <button 
        onClick={() => navigate('/discovery')}
        className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-primary transition-colors w-fit mb-2"
      >
        <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        Back to Device Discovery
      </button>

      {/* Header Section */}
      <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 p-8 flex flex-col md:flex-row gap-8 shadow-sm items-start justify-between">
        <div className="flex gap-6 items-start">
          <div className="size-16 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20 shrink-0 mt-1">
            <span className="material-symbols-outlined text-4xl">dns</span>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3 md:gap-4">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white leading-none mr-1">{device.name}</h1>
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
              <span className="flex items-center gap-1.5 whitespace-nowrap"><strong className="font-semibold text-slate-700 dark:text-slate-300">Type:</strong> {device.type}</span>
              <span className="flex items-center gap-1.5 whitespace-nowrap"><strong className="font-semibold text-slate-700 dark:text-slate-300">OS:</strong> {device.os}</span>
            </div>
          </div>
        </div>
        
        {/* Actions Button Group */}
        <div className="flex flex-wrap md:flex-nowrap md:justify-end gap-2 w-full md:w-auto mt-2 md:mt-0 md:ml-auto">
          <button className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 shadow-sm order-1 whitespace-nowrap">
            <span className="material-symbols-outlined text-[18px]">radar</span>
            Scan
          </button>
          <button className="px-5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-2 order-2 whitespace-nowrap">
            <span className="material-symbols-outlined text-[18px]">add_alert</span>
            Monitor
          </button>
          <button className="px-5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-2 order-3 whitespace-nowrap">
            <span className="material-symbols-outlined text-[18px]">download</span>
            Export
          </button>
          <button className="px-5 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-900/10 dark:hover:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-800/30 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 order-4 whitespace-nowrap">
            <span className="material-symbols-outlined text-[18px]">block</span>
            Isolate
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: 'Open Ports', value: openPorts.filter(p => p.status === 'Open').length, icon: 'hub', color: 'text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/10' },
          { label: 'Detected Vulnerabilities', value: device.vulnerabilityCount, icon: 'bug_report', color: 'text-red-400', bg: 'bg-red-50 dark:bg-red-900/10' },
          { label: 'Last Scan Time', value: '10:34 AM', icon: 'schedule', color: 'text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/10' },
          { label: 'Network Traffic', value: 'Moderate', icon: 'monitoring', color: 'text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-900/10' }
        ].map((stat, i) => (
          <div key={i} className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-4 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
            <div className={`size-10 rounded-lg flex items-center justify-center border border-slate-100 dark:border-slate-800 shrink-0 ${stat.bg} ${stat.color}`}>
              <span className="material-symbols-outlined text-[20px]">{stat.icon}</span>
            </div>
            <div className="flex flex-col min-w-0">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">{stat.label}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5 tracking-tight truncate">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Device Info Panel */}
        <div className="flex flex-col gap-8 lg:col-span-4 xl:col-span-4">
          <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">info</span>
                Device Information
              </h3>
            </div>
            
            <div className="p-6 flex flex-col gap-8">
              {/* General Info */}
              <div className="flex flex-col gap-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">General</h4>
                <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
                  <span className="text-slate-500 dark:text-slate-400">Hostname:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.name}</span>
                  <span className="text-slate-500 dark:text-slate-400">Vendor:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.vendor}</span>
                  <span className="text-slate-500 dark:text-slate-400">Device Type:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.type}</span>
                  <span className="text-slate-500 dark:text-slate-400">OS:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.os}</span>
                </div>
              </div>

              {/* Network Info */}
              <div className="flex flex-col gap-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Network Details</h4>
                <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
                  <span className="text-slate-500 dark:text-slate-400">Subnet:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.subnet}</span>
                  <span className="text-slate-500 dark:text-slate-400">Gateway:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.gateway}</span>
                  <span className="text-slate-500 dark:text-slate-400">DNS Server:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.dns}</span>
                  <span className="text-slate-500 dark:text-slate-400">VLAN ID:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.vlan}</span>
                </div>
              </div>

              {/* Security Status */}
              <div className="flex flex-col gap-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Security Overview</h4>
                <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
                  <span className="text-slate-500 dark:text-slate-400">Risk Level:</span>
                  <span>{getRiskBadge(device.risk)}</span>
                  <span className="text-slate-500 dark:text-slate-400">Total CVEs:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{device.vulnerabilityCount}</span>
                  <span className="text-slate-500 dark:text-slate-400">Status:</span>
                  <span className={`font-medium ${device.securityStatus === 'Needs Attention' ? 'text-orange-600 dark:text-orange-400' : 'text-slate-900 dark:text-white'}`}>
                    {device.securityStatus}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Tables */}
        <div className="flex flex-col gap-8 lg:col-span-8 xl:col-span-8">
          
          {/* Open Ports Table */}
          <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-slate-400">door_open</span>
                Open Ports & Services
              </h3>
              <span className="text-xs font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 px-2 py-1 rounded">{openPorts.length} Total</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse table-fixed min-w-[600px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800">
                    <th className="w-[15%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Port</th>
                    <th className="w-[15%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Protocol</th>
                    <th className="w-[30%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Service</th>
                    <th className="w-[20%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                    <th className="w-[20%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Risk Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {openPorts.map((port, idx) => (
                    <tr key={idx} className="even:bg-slate-50/50 dark:even:bg-slate-800/20 hover:bg-slate-100/50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-3 font-mono text-sm text-slate-900 dark:text-slate-100">{port.port}</td>
                      <td className="px-5 py-3 text-sm text-slate-600 dark:text-slate-400">{port.protocol}</td>
                      <td className="px-5 py-3 text-sm font-medium text-slate-700 dark:text-slate-300 truncate">{port.service}</td>
                      <td className="px-5 py-3">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold tracking-wide uppercase ${
                          port.status === 'Open' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' :
                          'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {port.status}
                        </span>
                      </td>
                      <td className="px-5 py-3">{getRiskBadge(port.risk)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Vulnerability Summary Table */}
          <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-red-500">bug_report</span>
                Detected Vulnerabilities
              </h3>
              <button className="text-sm font-medium text-primary hover:text-primary/80">View Full Report</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse table-fixed min-w-[700px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800">
                    <th className="w-[20%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Vulnerability ID</th>
                    <th className="w-[15%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Severity</th>
                    <th className="w-[50%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Description</th>
                    <th className="w-[15%] px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {vulnerabilities.map((vuln, idx) => (
                    <tr key={idx} className="even:bg-slate-50/50 dark:even:bg-slate-800/20 hover:bg-slate-100/50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className={`px-5 py-4 font-mono text-sm font-medium text-primary hover:underline cursor-pointer ${vuln.fromDb ? 'underline decoration-primary underline-offset-2' : ''}`}>{vuln.id}</td>
                      <td className="px-5 py-4">{getRiskBadge(vuln.severity)}</td>
                      <td className={`px-5 py-4 text-sm text-slate-600 dark:text-slate-400 max-w-xs truncate ${vuln.fromDb ? 'underline decoration-primary underline-offset-2' : ''}`} title={vuln.description}>
                        {vuln.description}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold tracking-wide uppercase ${
                          vuln.status === 'Open' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' :
                          'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {vuln.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default DeviceDetails;
