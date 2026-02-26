import React from 'react';

const ActivityChart = () => {
  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Scan Activity Statistics</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Automated vulnerability scans performed</p>
        </div>
        <select className="bg-slate-100 dark:bg-slate-800 border-none rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 focus:ring-1 focus:ring-primary">
          <option>Last 7 Days</option>
          <option>Last 30 Days</option>
        </select>
      </div>
      <div className="h-48 w-full relative">
        <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 500 150">
          <path d="M0 120 Q 50 110, 100 130 T 200 80 T 300 100 T 400 40 T 500 60" fill="none" stroke="#137fec" strokeLinecap="round" strokeWidth="4" />
          <path d="M0 120 Q 50 110, 100 130 T 200 80 T 300 100 T 400 40 T 500 60 V 150 H 0 Z" fill="url(#blue-gradient)" opacity="0.1" />
          <defs>
            <linearGradient id="blue-gradient" x1="0%" x2="0%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="#137fec" />
              <stop offset="100%" stopColor="#137fec" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
        <div className="flex justify-between mt-4">
          <span className="text-[10px] text-slate-400 font-bold uppercase">Mon</span>
          <span className="text-[10px] text-slate-400 font-bold uppercase">Tue</span>
          <span className="text-[10px] text-slate-400 font-bold uppercase">Wed</span>
          <span className="text-[10px] text-slate-400 font-bold uppercase">Thu</span>
          <span className="text-[10px] text-slate-400 font-bold uppercase">Fri</span>
          <span className="text-[10px] text-slate-400 font-bold uppercase">Sat</span>
          <span className="text-[10px] text-slate-400 font-bold uppercase">Sun</span>
        </div>
      </div>
    </div>
  );
};

export default ActivityChart;
