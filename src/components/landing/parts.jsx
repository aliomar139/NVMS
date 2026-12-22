import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Moon } from '@phosphor-icons/react/dist/csr/Moon';
import { Sun } from '@phosphor-icons/react/dist/csr/Sun';
import { useTheme } from '../../context/ThemeContext';
import '../../landing.css';

const PRESS = 'inline-flex items-center justify-center whitespace-nowrap rounded-lg transition duration-300 active:scale-[0.98]';
export const PRIMARY = `${PRESS} button-md bg-primary px-3 py-2 text-white hover:bg-[#0959b0]`;
export const QUIET = `${PRESS} button-md px-3 py-2 text-slate-900 hover:bg-slate-200/70 dark:text-white dark:hover:bg-slate-800`;
export const MUTED = 'text-slate-600 dark:text-slate-300';
export const WRAP = 'mx-auto w-full max-w-[1200px] px-4 sm:px-6';

export const Brand = () => (
  <Link to="/" className="flex min-h-10 items-center gap-2 rounded-lg px-1 text-slate-900 dark:text-white">
    <img src="/favicon.svg" alt="" width="28" height="28" />
    <span className="title-3">CyberGuard</span>
  </Link>
);

/** Adds a class once, the first time the element is on screen. */
export const Reveal = ({ as: Tag = 'div', className = '', children, ...rest }) => {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      watcher.disconnect();
    }, { rootMargin: '0px 0px -10% 0px' });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, []);
  return <Tag ref={ref} className={`reveal ${seen ? 'seen' : ''} ${className}`} {...rest}>{children}</Tag>;
};

const LINKS = [['how', 'How it works'], ['product', 'Product'], ['questions', 'Questions']];
const goTo = (id) => (event) => {
  event.preventDefault();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(id)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  window.history.replaceState(window.history.state, '', `#${id}`);
};

const SiteNav = ({ sections }) => {
  const { darkMode, toggleDarkMode } = useTheme();
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    const wide = window.matchMedia('(min-width: 768px)');
    const close = () => setOpen(false);
    window.addEventListener('keydown', onKey);
    wide.addEventListener('change', close);
    return () => { window.removeEventListener('keydown', onKey); wide.removeEventListener('change', close); };
  }, [open]);

  const icon = 'flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors duration-300 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800';
  const line = 'absolute left-0 h-0.5 w-5 rounded-full bg-current transition-transform duration-500';
  return (
    <>
      <header className="sticky top-3 z-40 mx-auto w-[calc(100%-2rem)] max-w-[1152px]">
        <nav aria-label="Main" className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/80 p-2 backdrop-blur-lg dark:border-slate-700 dark:bg-slate-900/80">
          <Brand />
          {sections && (
            <div className="hidden items-center gap-1 md:flex">
              {LINKS.map(([id, label]) => <a key={id} href={`#${id}`} onClick={goTo(id)} className={`button-sm rounded-lg px-3 py-2 transition-colors duration-300 hover:text-slate-900 dark:hover:text-white ${MUTED}`}>{label}</a>)}
            </div>
          )}
          <div className="flex items-center gap-1">
            <button type="button" onClick={toggleDarkMode} aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} className={icon}>{darkMode ? <Sun size={20} /> : <Moon size={20} />}</button>
            <Link to="/login" className={`${QUIET} button-sm !hidden sm:!inline-flex`}>Sign in</Link>
            <Link to="/login?new=1" className={`${PRIMARY} button-sm !hidden sm:!inline-flex`}>Create an account</Link>
            <button ref={toggle} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="menu" aria-label={open ? 'Close menu' : 'Open menu'} className={`${icon} md:hidden`}>
              <span aria-hidden="true" className="relative h-3 w-5">
                <span className={`${line} top-0 ${open ? 'translate-y-[5px] rotate-45' : ''}`} />
                <span className={`${line} bottom-0 ${open ? '-translate-y-[5px] -rotate-45' : ''}`} />
              </span>
            </button>
          </div>
        </nav>
      </header>
      {open && (
        <div id="menu" className="fixed inset-0 z-30 flex flex-col gap-2 bg-background-light/95 px-6 pt-24 backdrop-blur-xl dark:bg-background-dark/95 md:hidden">
          {(sections ? LINKS : []).map(([id, label], index) => <a key={id} href={`#${id}`} onClick={(event) => { setOpen(false); goTo(id)(event); }} className="rise heading-3 py-2 text-slate-900 dark:text-white" style={{ animationDelay: `${index * 60}ms` }}>{label}</a>)}
          <div className="rise mt-6 grid gap-3" style={{ animationDelay: '180ms' }}>
            <Link to="/login?new=1" className={`${PRIMARY} min-h-12`}>Create an account</Link>
            <Link to="/login" className={`${QUIET} min-h-12 border border-slate-300 dark:border-slate-700`}>Sign in</Link>
          </div>
        </div>
      )}
    </>
  );
};

/** Frame shared by the public pages. The body never scrolls, so this does. */
export const PublicFrame = ({ title, sections = false, children }) => {
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => { document.title = before; };
  }, [title]);
  return (
    <div className="landing relative h-[100dvh] overflow-y-auto overflow-x-clip bg-background-light text-slate-900 dark:bg-background-dark dark:text-slate-100">
      <a href="#content" className="button-sm fixed left-4 top-4 z-50 -translate-y-24 rounded-lg bg-primary px-3 py-2 text-white focus:translate-y-0">Skip to content</a>
      <SiteNav sections={sections} />
      <main id="content" tabIndex={-1} className="outline-none">{children}</main>
      <footer className={`${WRAP} flex flex-col gap-4 py-10 sm:flex-row sm:items-center sm:justify-between`}>
        <p className={`caption-2 ${MUTED}`}>CyberGuard, network vulnerability monitoring</p>
        <nav aria-label="Footer" className={`caption-2 flex flex-wrap gap-x-6 ${MUTED}`}>
          {[['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/login', 'Sign in']].map(([to, label]) => <Link key={to} to={to} className="flex min-h-10 items-center hover:text-slate-900 hover:underline dark:hover:text-white">{label}</Link>)}
        </nav>
      </footer>
    </div>
  );
};

/** A real screen of the app, in the visitor's theme and at a size they can read. */
export const Shot = ({ name, alt, wide, eager }) => {
  const { darkMode } = useTheme();
  const theme = darkMode ? 'dark' : 'light';
  return (
    <picture>
      <source media="(max-width: 639px)" srcSet={`/product/${name}-phone-${theme}.webp`} width="780" height="1200" />
      <img src={`/product/${name}-wide-${theme}.webp`} alt={alt} width={wide ? 1920 : 1584} height={wide ? 1200 : 1116} loading={eager ? 'eager' : 'lazy'} decoding="async" className="block h-auto w-full" />
    </picture>
  );
};
