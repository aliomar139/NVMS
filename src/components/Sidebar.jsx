import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
import SystemStatus from './SystemStatus';
import { needsSetup, sectionAt, sectionsFor } from '../utils/navigation';

const Sidebar = ({ isOpen: isExpanded, isMenuOpen, onCloseMenu }) => {
  const isOpen = isExpanded || isMenuOpen; // the small-screen drawer always shows labels
  const { pathname } = useLocation();
  const { activeAssessmentScans, activeDiscoveryScans, activePortScans } = useScan();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const setup = needsSetup(user);
  const sections = sectionsFor(user);
  const current = sectionAt(sections, pathname);

  // How many scans are running right now, on the section that shows them.
  const running = {
    devices: (activeDiscoveryScans || []).length + (activePortScans || []).length,
    scans: (activeAssessmentScans || []).length,
  };

  const renderSection = ({ id, label, icon, pages }) => {
    const on = current?.id === id;
    const count = running[id];
    return (
      <Link
        key={id}
        to={pages[0].path}
        onClick={onCloseMenu}
        title={isOpen ? undefined : label}
        aria-label={isOpen ? undefined : label}
        aria-current={on ? 'page' : undefined}
        className={`relative flex h-11 items-center rounded-lg text-sm transition-colors lg:h-10 ${isOpen ? 'gap-3 px-3' : 'justify-center'} ${on
          ? 'bg-primary/10 font-medium text-primary dark:bg-primary/20'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-white'}`}
      >
        <span aria-hidden="true" className="material-symbols-outlined w-5 text-center text-[20px]">{icon}</span>
        {isOpen && <span className="whitespace-nowrap">{label}</span>}
        {count > 0 && <span className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-medium text-white ${isOpen ? 'ml-auto' : 'absolute right-0.5 top-0.5'}`}>{count > 9 ? '9+' : count}<span className="sr-only"> running</span></span>}
      </Link>
    );
  };

  return (
    <>
      {isMenuOpen && (
        <div className="fixed inset-0 top-14 z-30 bg-slate-950/50 lg:hidden" onClick={onCloseMenu} aria-hidden="true" />
      )}
      <aside
        id="main-navigation"
        className={`${isMenuOpen ? 'fixed bottom-0 left-0 top-14 z-40 flex w-72 animate-fade-in' : 'hidden'} lg:static lg:z-30 lg:flex lg:h-full lg:animate-none ${isExpanded ? 'lg:w-56' : 'lg:w-16'} flex-col overflow-y-auto overscroll-contain border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-4`}
      >
        {setup && isOpen && (
          <p className="mx-3 mb-4 rounded-lg border border-amber-200 dark:border-amber-500/25 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300">
            Finish or skip setup
          </p>
        )}
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 px-3">
          {sections.filter(({ apart }) => !apart).map(renderSection)}
          <div className="mt-auto pt-4">{sections.filter(({ apart }) => apart).map(renderSection)}</div>
        </nav>
        {isOpen && <SystemStatus />}
      </aside>
    </>
  );
};

export default Sidebar;
