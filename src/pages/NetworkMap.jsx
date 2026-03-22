import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const NetworkMap = () => {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetch('http://localhost:5000/api/data/devices')
      .then(r => r.json())
      .then(data => {
        setDevices(data);
        setLoading(false);
      })
      .catch(err => {
        console.warn(err);
        setLoading(false);
      });
  }, []);

  const grouped = devices.reduce((acc, dev) => {
    if (!dev.ip_address || dev.ip_address === 'Unknown') return acc;
    const parts = dev.ip_address.split('.');
    const subnet = parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.0/24` : 'Unknown';
    if (!acc[subnet]) acc[subnet] = [];
    acc[subnet].push(dev);
    return acc;
  }, {});

  const getRiskColor = (risk) => {
    if (risk === 'Critical') return 'bg-red-500 shadow-red-500/50';
    if (risk === 'High') return 'bg-orange-500 shadow-orange-500/50';
    if (risk === 'Medium') return 'bg-yellow-500 shadow-yellow-500/50';
    return 'bg-emerald-500 shadow-emerald-500/50';
  };

  return (
    <div className="flex flex-col gap-8 animate-in fade-in duration-500 min-h-[80vh]">
      <div className="flex flex-col gap-1">
        <h1 className="text-slate-900 dark:text-white text-3xl font-extrabold leading-tight tracking-tight flex items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-primary">hub</span>
          Network Topology
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-base">
          Real-time logical mapping of all discovered endpoints, segmented by subnet arrays.
        </p>
      </div>

      <div className="relative flex-1 bg-slate-50/50 dark:bg-slate-900/20 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 overflow-hidden shadow-inner overflow-x-auto">
        {/* Core Internet / Gateway Node */}
        <div className="flex flex-col items-center justify-center relative z-10 mb-16">
          <div className="h-24 w-24 bg-gradient-to-br from-indigo-500 to-primary rounded-full flex items-center justify-center shadow-lg shadow-primary/30 relative animate-pulse-slow">
            <span className="material-symbols-outlined text-white text-4xl">public</span>
          </div>
          <div className="text-sm font-bold mt-4 text-slate-800 dark:text-slate-200">WAN Gateway / Core Router</div>
          <div className="text-xs text-slate-500">192.168.1.1</div>
          
          {/* Main Trunk Line */}
          <div className="w-1 bg-slate-300 dark:bg-slate-700 h-16 mt-4 opacity-50 relative">
            <div className="absolute inset-0 bg-primary animate-ping opacity-30" style={{ animationDuration: '3s' }}></div>
          </div>
        </div>

        {/* Subnets */}
        {loading ? (
          <div className="flex justify-center items-center h-32">
            <span className="material-symbols-outlined animate-spin text-4xl text-primary">autorenew</span>
          </div>
        ) : Object.keys(grouped).length === 0 ? (
          <div className="text-center text-slate-500 py-10">No recognized devices to map. Run a network scan.</div>
        ) : (
          <div className="flex flex-nowrap justify-center gap-16 pb-20 mt-[-10px]">
            {Object.entries(grouped).map(([subnet, _devices], sIdx) => (
              <div key={subnet} className="flex flex-col items-center relative animate-in slide-in-from-bottom-8 duration-700" style={{ animationDelay: `${sIdx * 150}ms` }}>
                
                {/* Visual Branch Line bridging from main trunk */}
                {Object.keys(grouped).length > 1 && (
                  <div className="absolute -top-[55px] h-1 bg-slate-300 dark:bg-slate-700 opacity-50 w-[calc(100%+4rem)] z-0" style={{ 
                    left: sIdx === 0 ? '50%' : sIdx === Object.keys(grouped).length - 1 ? 'auto' : '-2rem',
                    right: sIdx === Object.keys(grouped).length - 1 ? '50%' : 'auto'
                  }}></div>
                )}
                
                <div className="w-1 bg-slate-300 dark:bg-slate-700 h-10 mb-4 opacity-50"></div>

                {/* Subnet Switch Node */}
                <div className="bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 rounded-xl px-4 py-2 flex items-center gap-2 shadow-sm z-10">
                  <span className="material-symbols-outlined text-slate-400">router</span>
                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">{subnet}</span>
                </div>
                
                <div className="w-1 bg-slate-300 dark:bg-slate-700 h-10 mt-4 opacity-50 relative"></div>

                {/* Device Grid for this Subnet */}
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-6 relative mt-4">
                   <div className="absolute -top-14 left-1/2 -translate-x-1/2 w-[90%] h-1 border-t-2 border-dashed border-slate-300 dark:border-slate-700 opacity-30"></div>
                   
                   {_devices.map((dev, dIdx) => (
                     <div 
                       key={dev._id} 
                       onClick={() => navigate(`/discovery/${dev._id}`)}
                       className="group relative bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 rounded-xl shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer flex flex-col items-center text-center w-36 hover:border-primary/50"
                     >
                       <div className="absolute -top-6 left-1/2 w-[2px] h-6 bg-slate-200 dark:bg-slate-700 group-hover:bg-primary/50 transition-colors"></div>
                       
                       <div className="relative mb-3">
                         <div className="h-12 w-12 rounded-full bg-slate-100 dark:bg-slate-700/50 flex items-center justify-center">
                           <span className="material-symbols-outlined text-3xl text-slate-500 dark:text-slate-400 group-hover:text-primary transition-colors">
                            {dev.device_type === 'Laptop' ? 'laptop_mac' : dev.device_type === 'Server' ? 'dns' : dev.device_type === 'Phone' ? 'smartphone' : 'desktop_windows'}
                           </span>
                         </div>
                         {/* Status/Risk Pip */}
                         <div className={`absolute bottom-0 right-0 h-4 w-4 rounded-full border-2 border-white dark:border-slate-800 ${getRiskColor(dev.risk || 'Low')}`}></div>
                       </div>
                       
                       <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate w-full">{dev.hostname && dev.hostname !== 'Unknown' ? dev.hostname : (dev.mac_address || 'Unknown')}</p>
                       <p className="text-[10px] font-mono text-slate-500 dark:text-slate-500 mt-1">{dev.ip_address}</p>
                     </div>
                   ))}
                </div>

              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default NetworkMap;
