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
      label: 'Smart quick scan', 
      description: 'Fast validation of the most relevant checks based on known open ports.',
      bestFor: 'normal day-to-day scans',
      
      badgeColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
    },
    { 
      id: 'web', 
      label: 'Web validation', 
      description: 'Runs web-focused checks only against generated HTTP/HTTPS targets.',
      bestFor: 'hosts with ports like 80, 443, 8580, 3001',
      hint: hasWebTargets ? 'Highly relevant' : null
    },
    { 
      id: 'network', 
      label: 'Network services', 
      description: 'Runs network/service checks against non-web services (SSH, SMB, databases).',
      bestFor: 'infrastructure and service validation',
      hint: hasNetworkTargets ? 'Highly relevant' : null
    },
    { 
      id: 'exposures', 
      label: 'Exposure review', 
      description: 'Looks for exposed panels, default services, and public dashboards.',
      bestFor: 'quick exposure hunting'
    },
    { 
      id: 'cve', 
      label: 'CVE detection', 
      description: 'Focuses on version/signature-based CVE-oriented checks.',
      bestFor: 'deeper validation when service context exists'
    },
    { 
      id: 'dvwa', 
      label: 'DVWA vulnerability scan', 
      description: 'Tailored assessment for DVWA lab environment (port 8580).',
      bestFor: 'selected device IP on port 8580',
      badgeColor: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300 border-red-200 dark:border-red-500/30',
      badge: 'Lab environment'
    },
    { 
      id: 'juice', 
      label: 'Juice Shop vulnerability scan', 
      description: 'Tailored assessment for OWASP Juice Shop lab environment (port 3001).',
      bestFor: 'selected device IP on port 3001',
      badgeColor: 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border-orange-200 dark:border-orange-500/30',
      badge: 'Lab environment'
    },
    { 
      id: 'full', 
      label: 'Deep validation', 
      description: 'Broadest and slowest profile combining multiple relevant checks.',
      bestFor: 'thorough assessment of a small selected set'
    }
  ];

  const webAssessmentProfiles = [
    {
      id: 'webquick',
      label: 'Quick web check',
      description: 'Fast ZAP crawl with passive alerts only.',
      bestFor: 'quick sanity checks',
      badge: 'ZAP'
    },
    {
      id: 'content',
      label: 'Content discovery',
      description: 'Runs ffuf only to find hidden or interesting web paths on the selected lab app.',
      bestFor: 'DVWA / Juice Shop route discovery',
      badge: 'ffuf'
    },
    {
      id: 'passive',
      label: 'Passive web review',
      description: 'Runs ZAP spider and passive review without active attacks.',
      bestFor: 'headers, cookies, exposure review',
      badge: 'ZAP'
    },
    {
      id: 'active',
      label: 'Active web scan',
      description: 'Runs ZAP spider followed by active vulnerability testing.',
      bestFor: 'authorized web vulnerability checks',
      badge: 'ZAP active'
    },
    {
      id: 'weblab',
      label: 'Lab web assessment',
      description: 'Combined ffuf + ZAP active scan against OWASP Juice Shop (port 3001).',
      bestFor: 'Juice Shop lab demonstrations',
      hint: hasWebTargets ? 'Recommended' : null,
      badge: 'Lab'
    },
    { 
      id: 'webfull', 
      label: 'Full web assessment', 
      description: 'Runs ffuf path discovery, then OWASP ZAP spider and active scan.',
      bestFor: 'DVWA, Juice Shop, and web apps',
      hint: hasWebTargets ? 'Recommended' : null,
      badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300 border-slate-200 dark:border-slate-500/30',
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
        <h3 className="text-slate-900 dark:text-slate-100 text-lg font-semibold flex items-center gap-2 mb-1">
          <span className="material-symbols-outlined text-primary">psychology</span>
          {engine === 'web' ? 'ZAP + ffuf scan mode' : 'Nuclei scan mode'}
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
              className={`relative flex flex-col h-full p-4 rounded-xl cursor-pointer border transition duration-200 ${
                isSelected
                  ? 'bg-primary/5 dark:bg-primary/10 border-primary shadow-sm ring-1 ring-primary/20'
                  : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600 '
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
              
              <div className="flex items-start justify-between gap-2 mb-2">
                <span className={`font-semibold text-sm ${isSelected ? 'text-primary' : 'text-slate-900 dark:text-slate-100'}`}>
                  {profile.label}
                </span>
                
                <div className="flex shrink-0 gap-2">
                  <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 ${
                    isSelected ? 'border-primary bg-primary text-white' : 'border-slate-300 dark:border-slate-600'
                  }`}>
                    {isSelected && <span className="material-symbols-outlined text-[12px] font-semibold">check</span>}
                  </div>
                </div>
              </div>
              
              <p className={`text-xs mb-3 flex-grow leading-relaxed ${isSelected ? 'text-slate-700 dark:text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                {profile.description}
              </p>
              {(profile.badge || profile.hint) && (
                <p className="mb-3 text-xs font-medium text-slate-600 dark:text-slate-300">{profile.badge || profile.hint}</p>
              )}
              
              <div className="mt-auto pt-3 border-t border-slate-200 dark:border-slate-700/50 ">
                <span className="block text-xs text-slate-500 dark:text-slate-400">Best for</span>
                <span className={`text-xs font-medium ${isSelected ? 'text-slate-600 dark:text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>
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
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">ffuf Lab Target</p>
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
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5 ${
                  ffufTarget === opt.id
                    ? 'bg-primary text-white shadow-sm '
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
                <span className={`text-xs font-medium ${ffufTarget === opt.id ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'}`}>:{opt.port}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ScanTypeSelector;
