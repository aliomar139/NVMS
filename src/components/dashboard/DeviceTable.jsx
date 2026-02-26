import React from 'react';

const DeviceTable = () => {
  const devices = [
    {
      name: 'Main-HQ-Workstation-01',
      os: 'Windows 11 Pro',
      icon: 'desktop_windows',
      status: 'Online',
      statusColor: 'green',
      ip: '192.168.1.105',
      health: 95,
      healthColor: 'bg-primary'
    },
    {
      name: 'DB-Cluster-Primary',
      os: 'Ubuntu 22.04 LTS',
      icon: 'dns',
      status: 'Online',
      statusColor: 'green',
      ip: '10.0.4.22',
      health: 62,
      healthColor: 'bg-amber-500'
    },
    {
      name: 'Edge-Gateway-V4',
      os: 'Cisco IOS XE',
      icon: 'router',
      status: 'Compromised',
      statusColor: 'red',
      ip: '172.16.0.1',
      health: 28,
      healthColor: 'bg-red-500'
    },
    {
      name: 'Admin-MacBook-M2',
      os: 'macOS Sonoma',
      icon: 'laptop_mac',
      status: 'Offline',
      statusColor: 'slate',
      ip: '192.168.1.112',
      health: 88,
      healthColor: 'bg-primary'
    },
  ];

  const statusBadge = (status, color) => {
    const badgeClasses = {
      green: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
      red: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
      slate: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-400',
    };
    const dotClasses = {
      green: 'bg-green-500',
      red: 'bg-red-500',
      slate: 'bg-slate-500',
    };

    return (
      <span className={`inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-medium ${badgeClasses[color]}`}>
        <span className={`size-1.5 rounded-full ${dotClasses[color]}`}></span>
        {status}
      </span>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
      <div className="p-6 border-b border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-4">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">Device Security Inventory</h3>
        <div className="flex gap-2">
          <button className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700">
            Filter
          </button>
          <button className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700">
            Sort By Status
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/80">
              <th className="px-6 py-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Device Name</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">IP Address</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Health</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {devices.map((device, index) => (
              <tr key={index} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-slate-400">{device.icon}</span>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{device.name}</p>
                      <p className="text-[11px] text-slate-500">{device.os}</p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  {statusBadge(device.status, device.statusColor)}
                </td>
                <td className="px-6 py-4 font-mono text-sm text-slate-600 dark:text-slate-400">{device.ip}</td>
                <td className="px-6 py-4">
                  <div className="w-24 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div className={`${device.healthColor} h-full`} style={{ width: `${device.health}%` }}></div>
                  </div>
                  <span className="text-[11px] text-slate-500 mt-1 block">{device.health}% {device.health >= 80 ? 'Secure' : device.health >= 50 ? 'Warning' : 'Critical'}</span>
                </td>
                <td className="px-6 py-4 text-right">
                  <button className="text-slate-400 hover:text-primary transition-colors" aria-label="More">
                    <span className="material-symbols-outlined">more_vert</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Showing 4 of 1,248 devices</p>
        <div className="flex gap-2">
          <button className="px-3 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs text-slate-600 dark:text-slate-300 disabled:opacity-50">
            Previous
          </button>
          <button className="px-3 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs text-slate-600 dark:text-slate-300">
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeviceTable;
