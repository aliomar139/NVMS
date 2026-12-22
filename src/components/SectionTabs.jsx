import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { sectionAt, sectionsFor } from '../utils/navigation';

/** Pages that belong together, as tabs above the page. Nothing shows for a section with one page. */
const SectionTabs = () => {
  const { pathname } = useLocation();
  const section = sectionAt(sectionsFor(JSON.parse(localStorage.getItem('user') || '{}')), pathname);
  if (!section || section.pages.length < 2) return null;
  return (
    <nav aria-label={`${section.label} pages`} className="mb-6 flex gap-6 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
      {section.pages.map(({ path, label }) => (
        <NavLink key={path} to={path} className={({ isActive }) => `-mb-px flex min-h-11 shrink-0 items-center border-b-2 text-sm transition-colors ${isActive ? 'border-primary font-medium text-slate-900 dark:text-white' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}>{label}</NavLink>
      ))}
    </nav>
  );
};

export default SectionTabs;
