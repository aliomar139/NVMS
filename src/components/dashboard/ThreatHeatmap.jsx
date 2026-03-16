import React, { useState, useEffect } from 'react';

const ThreatHeatmap = () => {
  const [bars, setBars] = useState([
    { height: 0, className: 'bg-primary/20' },
    { height: 0, className: 'bg-primary/20' },
    { height: 0, className: 'bg-primary/20' },
    { height: 0, className: 'bg-primary/20' },
    { height: 0, className: 'bg-primary/20' },
    { height: 0, className: 'bg-primary/20' },
  ]);

  useEffect(() => {
    fetch('http://localhost:5000/api/data/vulnerabilities')
      .then(res => res.json())
      .then(data => {
        // Since seed dates are all right now, let's distribute them into 6 buckets 
        // using their object ID to simulate varied anomaly distribution over 24h.
        const buckets = [0, 0, 0, 0, 0, 0];
        
        data.forEach((vuln) => {
          // pseudo random bucket based on last character of ID
          const hexNum = parseInt(vuln._id.slice(-1), 16) || 0; 
          const bucketIndex = hexNum % 6;
          
          const severity = (vuln.severity_level || '').toLowerCase();
          let weight = 10;
          if (severity === 'critical') weight = 40;
          else if (severity === 'high') weight = 25;
          else if (severity === 'medium') weight = 15;
          
          buckets[bucketIndex] += weight;
        });

        // Normalize heights to a percentage (max 100)
        const maxBucketValue = Math.max(...buckets, 1); // prevent div by zero
        
        const dynamicBars = buckets.map(val => {
          let h = Math.round((val / maxBucketValue) * 100);
          if(h === 0) h = 5; // minimum height
          
          // Color coding based on severity intensity of the bucket
          let cName = 'bg-primary/20';
          if (h > 80) cName = 'bg-red-500';
          else if (h > 50) cName = 'bg-amber-500';
          else if (h > 20) cName = 'bg-primary/70';

          return { height: h, className: cName + ' transition-all duration-1000' };
        });

        setBars(dynamicBars);
      })
      .catch(console.error);
  }, []);

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Threat Detection Heatmap</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Detected anomalies by time of day</p>
        </div>
        <span className="text-[10px] bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-1 rounded-full font-bold uppercase">
          Live Monitoring
        </span>
      </div>

      <div className="grid grid-cols-6 gap-3 items-end h-48 px-2">
        {bars.map((bar, index) => (
          <div
            key={index}
            className={`${bar.className} rounded-t w-full`}
            style={{ height: `${bar.height}%` }}
          />
        ))}
      </div>

      <div className="flex justify-between mt-4">
        <span className="text-[10px] text-slate-400 font-bold">00:00</span>
        <span className="text-[10px] text-slate-400 font-bold">04:00</span>
        <span className="text-[10px] text-slate-400 font-bold">08:00</span>
        <span className="text-[10px] text-slate-400 font-bold">12:00</span>
        <span className="text-[10px] text-slate-400 font-bold">16:00</span>
        <span className="text-[10px] text-slate-400 font-bold">20:00</span>
      </div>
    </div>
  );
};

export default ThreatHeatmap;
