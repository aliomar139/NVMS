import React from 'react';

const ScanTypeSelector = ({ scanType, onScanTypeChange, devices = [], selectedDevices = [], engine = 'nuclei', ffufTarget = 'dvwa', onFfufTargetChange = () => {} }) => {
  // Analyze current selection for smart hints
  const selectedDevicesData = devices.filter(d => selectedDevices.includes(d.id));
  
  const webPorts = [80, 443, 8080, 8580, 8443, 3000, 3001, 5000];
  const dbPorts = [3306, 5432, 27017, 1433, 6379, 1521];
  const sshPorts = [22, 2222];
  
  let hasWebTargets = false;
  let hasNetworkTargets = false;
  
  selectedDevicesData.forEach(d => {
    const ports = d.openPorts || [];
    if (ports.some(p => webPorts.includes(p))) hasWebTargets = true;
    if (ports.some(p => dbPorts.includes(p) || sshPorts.includes(p))) hasNetworkTargets = true;
  });

  const profiles = [
    { 
      id: 'quick', 
      label: 'Smart Quick Scan', 
      description: 'Fast validation of the most relevant checks based on known open ports.',
      bestFor: 'normal day-to-day scans',
      
      badgeColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
    },
    { 
      id: 'web', 
      label: 'Web Validation', 
      description: 'Runs web-focused checks only against generated HTTP/HTTPS targets.',
      bestFor: 'hosts with ports like 80, 443, 8580, 3001',
      hint: hasWebTargets ? 'Highly Relevant' : null
    },
    { 
      id: 'network', 
      label: 'Network Services', 
      description: 'Runs network/service checks against non-web services (SSH, SMB, databases).',
      bestFor: 'infrastructure and service validation',
      hint: hasNetworkTargets ? 'Highly Relevant' : null
    },
    { 
      id: 'exposures', 
      label: 'Exposure Review', 
      description: 'Looks for exposed panels, default services, and public dashboards.',
      bestFor: 'quick exposure hunting'
    },
    { 
      id: 'cve', 
      label: 'CVE Detection', 
      description: 'Focuses on version/signature-based CVE-oriented checks.',
      bestFor: 'deeper validation when service context exists'
    },
    { 
      id: 'dvwa', 
      label: 'DVWA Vulnerability Scan', 
      description: 'Tailored assessment for DVWA lab environment (port 8580).',
      bestFor: 'selected device IP on port 8580',
      badgeColor: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
      badge: 'Lab Env'
    },
    { 
      id: 'juice', 
      label: 'Juice Shop Vulnerability Scan', 
      description: 'Tailored assessment for OWASP Juice Shop lab environment (port 3001).',
      bestFor: 'selected device IP on port 3001',
      badgeColor: 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border-orange-200 dark:border-orange-500/30',
      badge: 'Lab Env'
    },
    { 
      id: 'full', 
      label: 'Deep Validation', 
      description: 'Broadest and slowest profile combining multiple relevant checks.',
      bestFor: 'thorough assessment of a small selected set'
    }
  ];

  const webAssessmentProfiles = [
    {
      id: 'webquick',
      label: 'Quick Web Check',
      description: 'Fast ZAP crawl with passive alerts only.',
      bestFor: 'quick sanity checks',
      badge: 'ZAP'
    },
    {
      id: 'content',
      label: 'Content Discovery',
      description: 'Runs ffuf only to find hidden or interesting web paths on the selected lab app.',
      bestFor: 'DVWA / Juice Shop route discovery',
      badge: 'ffuf'
    },
    {
      id: 'passive',
      label: 'Passive Web Review',
      description: 'Runs ZAP spider and passive review without active attacks.',
      bestFor: 'headers, cookies, exposure review',
      badge: 'ZAP'
    },
    {
      id: 'active',
      label: 'Active Web Scan',
      description: 'Runs ZAP spider followed by active vulnerability testing.',
      bestFor: 'authorized web vulnerability checks',
      badge: 'ZAP Active'
    },
    {
      id: 'weblab',
      label: 'Lab Web Assessment',
      description: 'Combined ffuf + ZAP active scan against OWASP Juice Shop (port 3001).',
      bestFor: 'Juice Shop lab demonstrations',
      hint: hasWebTargets ? 'Recommended' : null,
      badge: 'Lab'
    },
    { 
      id: 'webfull', 
      label: 'Full Web Assessment', 
      description: 'Runs ffuf path discovery, then OWASP ZAP spider and active scan.',
      bestFor: 'DVWA, Juice Shop, and web apps',
      hint: hasWebTargets ? 'Recommended' : null,
      badgeColor: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30',
      badge: 'ZAP + ffuf'
    }
  ];

  const visibleProfiles = engine === 'web' ? webAssessmentProfiles : profiles;

  // Choose a column count that divides the number of cards evenly so the last
  // row is never ragged (8 → 4 cols, 6 → 3 cols, otherwise 2 cols).
  const count = visibleProfiles.length;
  const gridCols = count % 4 === 0
    ? 'sm:grid-cols-2 xl:grid-cols-4'
    : count % 3 === 0
      ? 'sm:grid-cols-2 xl:grid-cols-3'
      : 'sm:grid-cols-2';

  return (
    <div className="bg-white dark:bg-slate-800/50 p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex flex-col gap-6">
      <div>
        <h3 className="text-slate-900 dark:text-slate-100 text-lg font-bold flex items-center gap-2 mb-1">
          <span className="material-symbols-outlined text-primary">psychology</span>
          {engine === 'web' ? 'ZAP + ffuf Scan Mode' : 'Nuclei Scan Mode'}
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {engine === 'web'
            ? 'Profiles use selected web assets for content discovery and OWASP ZAP validation.'
            : 'Profiles use selected devices and known open ports to generate relevant Nuclei targets.'}
        </p>
      </div>
      
      <div className={`grid grid-cols-1 ${gridCols} gap-4`}>
        {visibleProfiles.map((profile) => {
          const isSelected = scanType === profile.id;
          return (
            <label
              key={profile.id}
              className={`relative flex flex-col h-full p-4 rounded-xl cursor-pointer border transition-all duration-200 ${
                isSelected
                  ? 'bg-primary/5 dark:bg-primary/10 border-primary shadow-sm ring-1 ring-primary/20'
                  : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600 hover:shadow-sm'
              }`}
            >
              <input
                type="radio"
                name="scan-type"
                value={profile.id}
                checked={isSelected}
                onChange={(e) => onScanTypeChange(e.target.value)}
                className="sr-only"
              />
              
              <div className="flex items-start justify-between mb-2">
                <span className={`font-bold text-sm ${isSelected ? 'text-primary' : 'text-slate-900 dark:text-slate-100'}`}>
                  {profile.label}
                </span>
                
                <div className="flex gap-2">
                  {profile.hint && !profile.badge && (
                    <span className="px-2 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">
                      {profile.hint}
                    </span>
                  )}
                  {profile.badge && (
                    <span className={`px-2 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase border ${profile.badgeColor}`}>
                      {profile.badge}
                    </span>
                  )}
                  <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 ${
                    isSelected ? 'border-primary bg-primary text-white' : 'border-slate-300 dark:border-slate-600'
                  }`}>
                    {isSelected && <span className="material-symbols-outlined text-[12px] font-bold">check</span>}
                  </div>
                </div>
              </div>
              
              <p className={`text-xs mb-3 flex-grow leading-relaxed ${isSelected ? 'text-slate-700 dark:text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                {profile.description}
              </p>
              
              <div className="mt-auto pt-3 border-t border-slate-200 dark:border-slate-700/50 flex align-center">
                <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-slate-500 mr-2">Best For:</span>
                <span className={`text-[10px] font-medium ${isSelected ? 'text-slate-600 dark:text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>
                  {profile.bestFor}
                </span>
              </div>
            </label>
          );
        })}
      </div>

      {engine === 'web' && scanType === 'content' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-900/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">ffuf Lab Target</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose which lab app content discovery fuzzes.
            </p>
          </div>
          <div className="bg-white dark:bg-slate-800/60 p-1 rounded-lg border border-slate-200 dark:border-slate-700/60 flex shrink-0">
            {[
              { id: 'dvwa', label: 'DVWA', port: '8580' },
              { id: 'juice', label: 'Juice Shop', port: '3001' }
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onFfufTargetChange(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 ${
                  ffufTarget === opt.id
                    ? 'bg-primary text-white shadow-sm shadow-primary/25'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
                <span className={`text-[10px] font-medium ${ffufTarget === opt.id ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'}`}>:{opt.port}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ScanTypeSelector;
