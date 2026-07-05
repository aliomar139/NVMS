import React, { useEffect, useState } from 'react';

const PAGE_SIZE = 5; // devices shown per page

// Compact page list with ellipses for large device sets.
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

const TargetSelection = ({
  devices,
  defaultNetwork,
  intensity,
  onIntensityChange,
  selectedDevices,
  onDeviceSelection,
  isSmartScan,
  onSmartScanChange,
  engine = 'nuclei'
}) => {
  const intensities = [
    { value: 'light', label: 'Fast' },
    { value: 'standard', label: 'Standard' },
    { value: 'aggressive', label: 'Aggressive' }
  ];

  const handleDeviceToggle = (deviceId) => {
    if (selectedDevices.includes(deviceId)) {
      onDeviceSelection(selectedDevices.filter(id => id !== deviceId));
    } else {
      onDeviceSelection([...selectedDevices, deviceId]);
    }
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      onDeviceSelection(devices.map(d => d.id));
    } else {
      onDeviceSelection([]);
    }
  };

  const isAllSelected = devices.length > 0 && selectedDevices.length === devices.length;
  const isPartiallySelected = selectedDevices.length > 0 && selectedDevices.length < devices.length;

  // Asset categorization logic
  const webPorts = [80, 443, 8080, 8580, 8443, 3000, 3001, 5000];
  const dbPorts = [3306, 5432, 27017, 1433, 6379, 1521];
  const sshPorts = [22, 2222];

  const getDeviceRoles = (openPorts) => {
    if (!openPorts || openPorts.length === 0) return ['Unknown'];
    const roles = [];
    if (openPorts.some(p => webPorts.includes(p))) roles.push('Web');
    if (openPorts.some(p => dbPorts.includes(p))) roles.push('Database');
    if (openPorts.some(p => sshPorts.includes(p))) roles.push('SSH');
    if (roles.length === 0) return ['Network'];
    return roles;
  };

  const selectGroup = (role) => {
    const ids = devices.filter(d => getDeviceRoles(d.openPorts).includes(role)).map(d => d.id);
    const newSelection = Array.from(new Set([...selectedDevices, ...ids]));
    onDeviceSelection(newSelection);
  };

  const clearSelection = () => onDeviceSelection([]);

  // ── pagination (5 devices per page) ──
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(devices.length / PAGE_SIZE));
  const paginatedDevices = devices.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageStart = devices.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, devices.length);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h3 className="text-slate-900 dark:text-slate-100 text-base font-bold flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">target</span>
          Scan Scope
        </h3>
        
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg">
          <button
            onClick={() => onSmartScanChange(true)}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
              isSmartScan 
                ? 'bg-white dark:bg-slate-800 text-primary shadow-sm' 
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
            }`}
          >
            Smart Scan
          </button>
          <button
            onClick={() => onSmartScanChange(false)}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
              !isSmartScan 
                ? 'bg-white dark:bg-slate-800 text-primary shadow-sm' 
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
            }`}
          >
            Force Full
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="flex flex-col gap-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Scan Intensity</label>
          <div className="relative">
            <select
              value={intensity}
              onChange={(e) => onIntensityChange(e.target.value)}
              className="form-select w-full rounded-lg bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-primary focus:ring-primary h-12 pr-10"
            >
              {intensities.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </div>
        </div>
        
        {!isSmartScan && (
          <div className="flex flex-col gap-2 animate-fadeIn">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Fallback Subnet Range</label>
            <div className="h-12 flex items-center px-4 rounded-lg bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-500/30 text-orange-700 dark:text-orange-400 font-mono text-sm">
              {defaultNetwork}
            </div>
            <p className="text-[10px] text-orange-600/80 dark:text-orange-400/80 leading-tight">
              Only used if targeting fails or is overridden by Force Full mode.
            </p>
          </div>
        )}
        
        {isSmartScan && (
          <div className="flex flex-col justify-center animate-fadeIn p-3 bg-blue-50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-900/30 h-12 mt-7">
            <p className="text-xs text-blue-700 dark:text-blue-400 font-medium flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]">lightbulb</span>
              {engine === 'web' ? 'ZAP + ffuf targets selected web assets using Nmap results.' : 'Smart Scan securely targets selected assets using Nmap results.'}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500">QUICK SELECT:</span>
            <button onClick={() => selectGroup('Web')} className="px-2 py-1 text-[10px] font-bold rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400 dark:hover:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/20">Web Servers</button>
            <button onClick={() => selectGroup('Database')} className="px-2 py-1 text-[10px] font-bold rounded-md bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-500/10 dark:text-purple-400 dark:hover:bg-purple-500/20 border border-purple-200 dark:border-purple-500/20">Databases</button>
            <button onClick={() => selectGroup('SSH')} className="px-2 py-1 text-[10px] font-bold rounded-md bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:hover:bg-amber-500/20 border border-amber-200 dark:border-amber-500/20">SSH Nodes</button>
            {selectedDevices.length > 0 && (
              <button onClick={clearSelection} className="px-2 py-1 text-[10px] font-bold rounded-md text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 ml-1">Clear</button>
            )}
          </div>
          <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
            {selectedDevices.length} of {devices.length} selected
          </span>
        </div>

        <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
          <div className="bg-slate-50 dark:bg-slate-900/50 px-4 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center gap-4">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-primary focus:ring-primary dark:bg-slate-900 dark:border-slate-700 cursor-pointer"
              checked={isAllSelected}
              ref={(input) => {
                if (input) input.indeterminate = isPartiallySelected;
              }}
              onChange={handleSelectAll}
            />
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Select All Discovered Assets</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {paginatedDevices.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-slate-400 dark:text-slate-500">
                No discovered assets available. Run a discovery scan first.
              </div>
            ) : paginatedDevices.map((device) => {
              const roles = getDeviceRoles(device.openPorts);
              const isChecked = selectedDevices.includes(device.id);

              return (
                <div
                  key={device.id}
                  className={`flex items-center gap-4 px-4 py-3 transition-colors cursor-pointer ${isChecked ? 'bg-primary/5 dark:bg-primary/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                  onClick={() => handleDeviceToggle(device.id)}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => {}} // Handled by parent div click
                    className="rounded border-slate-300 text-primary focus:ring-primary dark:bg-slate-900 dark:border-slate-700 shadow-sm shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {device.name}
                      </p>

                      {/* Asset Role Badges */}
                      <div className="flex items-center gap-1">
                        {roles.includes('Web') && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">Web</span>}
                        {roles.includes('Database') && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30">DB</span>}
                        {roles.includes('SSH') && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">SSH</span>}
                        {roles.includes('Unknown') && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">Unknown</span>}
                        {roles.includes('Network') && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">Net</span>}
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                      {device.ip} · {device.os}
                      {device.openPortsCount > 0 && ` · ${device.openPortsCount} open port(s)`}
                    </p>
                  </div>
                  <span className={`shrink-0 px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                    device.status === 'Online'
                      ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                      : 'bg-slate-500/10 text-slate-500 border border-slate-500/20'
                  }`}>
                    {device.status}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Pagination footer */}
          {devices.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{devices.length}</span> assets
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  aria-label="Previous page"
                  className="flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                </button>
                {buildPageList(currentPage, totalPages).map((page, i) =>
                  page === '…' ? (
                    <span key={`gap-${i}`} className="w-8 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
                  ) : (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      aria-current={currentPage === page ? 'page' : undefined}
                      className={`h-8 min-w-8 px-2 rounded-lg text-sm font-semibold tabular-nums transition-colors ${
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
                  className="flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TargetSelection;
