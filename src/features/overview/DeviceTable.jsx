import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import EmptyState from '../../ui/EmptyState';
import { deviceTypeFromOs } from '../devices/deviceType';
import { API_ORIGIN } from '../../lib/api';

const PAGE_SIZE = 8; // devices per page

// Compact page list with ellipses for large inventories.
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

const DeviceTable = ({ refreshKey = 0 }) => {
  const [devices, setDevices] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('health-asc');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const navigate = useNavigate();

  useEffect(() => {
    if (devices.length === 0) setLoading(true);
    setError(false);

    Promise.all([
      fetch(`${API_ORIGIN}/api/data/devices`).then(res => {
        if (!res.ok) throw new Error('Failed to load devices');
        return res.json();
      }),
      fetch(`${API_ORIGIN}/api/data/vulnerabilities`).then(res => {
        if (!res.ok) throw new Error('Failed to load vulnerabilities');
        return res.json();
      })
    ])
      .then(([devicesData, vulnsData]) => {
        const enhancedDevices = devicesData.map(d => {
          const deviceVulns = vulnsData.filter(v => 
            v.device_id && 
            v.device_id._id === d._id && 
            (v.status || 'Open').toLowerCase() === 'open'
          );
          
          let healthPenalty = 0;
          deviceVulns.forEach(v => {
            const severity = (v.severity_level || '').toLowerCase();
            if (severity === 'critical') healthPenalty += 30;
            else if (severity === 'high') healthPenalty += 15;
            else if (severity === 'medium') healthPenalty += 5;
            else healthPenalty += 1;
          });
          
          let healthScore = 100 - healthPenalty;
          if (healthScore < 0) healthScore = 0;
          
          let healthColor = 'bg-emerald-500';
          if (healthScore < 50) healthColor = 'bg-red-500';
          else if (healthScore < 80) healthColor = 'bg-amber-500';
          else if (healthScore < 100) healthColor = 'bg-emerald-500';

          return {
            id: d._id,
            name: d.hostname || 'Unknown Device',
            os: d.operating_system || 'Unknown OS',
            icon: { Server: 'dns', Network: 'router', Workstation: 'desktop_windows', Unknown: 'device_unknown' }[deviceTypeFromOs(d.operating_system)],
            status: d.status || 'Offline',
            statusColor: (d.status || '').toLowerCase() === 'online' ? 'green' : ((d.status || '').toLowerCase() === 'offline' ? 'slate' : 'red'),
            ip: d.ip_address || '0.0.0.0',
            health: healthScore,
            healthColor: healthColor,
            fromDb: true
          };
        });
        
        // Sort devices by health (lowest first) to show riskiest devices at the top
        enhancedDevices.sort((a, b) => a.health - b.health);
        setDevices(enhancedDevices);
        setLoading(false);
      })
      .catch(error => {
        console.error(error);
        setError(true);
        setLoading(false);
      });
  }, [refreshKey]);

  const filteredDevices = devices.filter(d => 
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.ip.includes(searchQuery) ||
    d.os.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sortedDevices = [...filteredDevices].sort((a, b) => {
    switch (sortBy) {
      case 'health-asc':
        return a.health - b.health;
      case 'health-desc':
        return b.health - a.health;
      case 'status-online':
        if (a.status === b.status) return a.health - b.health;
        return a.status === 'Online' ? -1 : 1;
      case 'status-offline':
        if (a.status === b.status) return a.health - b.health;
        return a.status === 'Offline' ? -1 : 1;
      case 'name-asc':
        return a.name.localeCompare(b.name);
      case 'name-desc':
        return b.name.localeCompare(a.name);
      default:
        return a.health - b.health;
    }
  });

  // ── pagination ──
  const totalPages = Math.max(1, Math.ceil(sortedDevices.length / PAGE_SIZE));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedDevices = sortedDevices.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE);
  const pageStart = sortedDevices.length === 0 ? 0 : (activePage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(activePage * PAGE_SIZE, sortedDevices.length);

  useEffect(() => { setCurrentPage(1); }, [searchQuery, sortBy]);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  const statusBadge = (status, color) => {
    const badgeClasses = {
      green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
      red: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
      slate: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-400',
    };
    const dotClasses = {
      green: 'bg-emerald-500',
      red: 'bg-red-500',
      slate: 'bg-slate-500',
    };

    return (
      <span className={`inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md text-xs font-medium ${badgeClasses[color]}`}>
        <span className={`size-1.5 rounded-full ${dotClasses[color]}`}></span>
        {status}
      </span>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="p-6 border-b border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-4">
        <h2 className="text-base font-medium text-slate-900 dark:text-white">Devices</h2>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center w-full sm:w-auto" data-html2canvas-ignore="true">
          <div className="relative w-full sm:w-64">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">search</span>
            <input 
              type="text" 
              placeholder="Search devices" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-slate-900 dark:text-white text-sm "
            />
          </div>
          <select 
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-2 rounded-lg text-sm font-medium border transition-colors bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-primary/50 outline-none cursor-pointer appearance-none pr-8 relative"
            style={{ backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%2394a3b8%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right .7rem top 50%', backgroundSize: '.65rem auto' }}
          >
            <option value="health-asc">Sort: Health (worst first)</option>
            <option value="health-desc">Sort: Health (best first)</option>
            <option value="status-online">Sort: Status (online first)</option>
            <option value="status-offline">Sort: Status (offline first)</option>
            <option value="name-asc">Sort: Name (A-Z)</option>
            <option value="name-desc">Sort: Name (Z-A)</option>
          </select>
        </div>
      </div>

      <div className="overflow-auto relative">
        {loading ? (
          <div className="h-64 flex items-center justify-center">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-400">
              <span className="material-symbols-outlined animate-spin text-[20px]">autorenew</span>
              Loading device inventory
            </div>
          </div>
        ) : error ? (
          <EmptyState
            icon="sync_problem"
            title="Device inventory unavailable"
            description="The device endpoint did not respond. Refresh telemetry or check the API connection."
          />
        ) : devices.length === 0 ? (
          <EmptyState
            icon="lan"
            title="No devices discovered yet"
            description="Run discovery to populate the asset inventory and begin tracking health."
            actionLabel="Discover devices"
            onAction={() => navigate('/discovery')}
            secondaryLabel="Start scan"
            onSecondary={() => navigate('/scans')}
          />
        ) : sortedDevices.length === 0 ? (
          <EmptyState
            icon="filter_alt_off"
            title="No devices match this search"
            description="Try a different hostname, IP address, operating system, or sort option."
            secondaryLabel="Clear search"
            onSecondary={() => setSearchQuery('')}
          />
        ) : (
        <table className="w-full text-left border-collapse whitespace-nowrap">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="px-6 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Device name</th>
              <th className="px-6 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Status</th>
              <th className="px-6 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">IP address</th>
              <th className="px-6 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">Health</th>
              <th className="px-6 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 text-right bg-slate-50 dark:bg-slate-800">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {paginatedDevices.map((device, index) => (
              <tr key={index} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="px-6 py-3">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-slate-400">{device.icon}</span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{device.name}</p>
                      <p className="text-xs text-slate-500">{device.os}</p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-3">
                  {statusBadge(device.status, device.statusColor)}
                </td>
                <td className="px-6 py-3 font-mono text-sm text-slate-600 dark:text-slate-400">{device.ip}</td>
                <td className="px-6 py-3">
                  <div className="w-24 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div className={`${device.healthColor} h-full`} style={{ width: `${device.health}%` }}></div>
                  </div>
                  <span className="text-xs text-slate-500 mt-1 block">{device.health}% {device.health >= 80 ? 'Good' : device.health >= 50 ? 'Warning' : 'Critical'}</span>
                </td>
                <td className="px-6 py-3 text-right">
                  <button
                    onClick={() => navigate(`/discovery/${device.id}`, { state: { from: '/dashboard', fromLabel: 'Overview' } })}
                    className="px-4 py-1.5 text-primary hover:underline underline-offset-4 text-sm font-medium transition-colors"
                  >
                    Details
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          {loading
            ? 'Loading devices'
            : sortedDevices.length === 0
              ? 'No devices'
              : <>Showing <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">{sortedDevices.length}</span> devices</>}
        </p>
        {!loading && totalPages > 1 && (
          <div className="flex items-center gap-1" data-html2canvas-ignore="true">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={activePage === 1}
              aria-label="Previous page"
              className="flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_left</span>
            </button>
            {buildPageList(activePage, totalPages).map((page, i) =>
              page === '…' ? (
                <span key={`gap-${i}`} className="w-8 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
              ) : (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  aria-current={activePage === page ? 'page' : undefined}
                  className={`h-8 min-w-8 px-2 rounded-lg text-sm font-medium tabular-nums transition-colors ${
                    activePage === page
                      ? 'bg-primary text-white shadow-sm '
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
              disabled={activePage === totalPages}
              aria-label="Next page"
              className="flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_right</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default DeviceTable;
