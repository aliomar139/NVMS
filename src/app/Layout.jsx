import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import Header from './Header';
import SectionTabs from './SectionTabs';
import Sidebar from './Sidebar';

const DESKTOP = '(min-width: 1024px)';

const Layout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false); // small-screen drawer
  const location = useLocation();
  const mainRef = useRef(null);
  const contentRef = useRef(null);
  const lenisRef = useRef(null);

  // Smooths wheel scrolling of the content area only. Tables and menus inside
  // it keep native scrolling, and Lenis turns itself off for reduced motion.
  useEffect(() => {
    const lenis = new Lenis({
      wrapper: mainRef.current,
      content: contentRef.current,
      lerp: 0.18,
      allowNestedScroll: true,
      autoRaf: true
    });
    lenisRef.current = lenis;
    return () => {
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    lenisRef.current?.scrollTo(0, { immediate: true, force: true });
    setIsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMenuOpen) return undefined;
    const media = window.matchMedia(DESKTOP);
    const close = () => setIsMenuOpen(false);
    const onKeyDown = (event) => { if (event.key === 'Escape') close(); };
    media.addEventListener('change', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      media.removeEventListener('change', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMenuOpen]);

  const toggleSidebar = () => {
    if (window.matchMedia(DESKTOP).matches) setIsSidebarOpen((open) => !open);
    else setIsMenuOpen((open) => !open);
  };

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-background-light dark:bg-background-dark text-slate-900 dark:text-slate-100 font-display">
      <Header toggleSidebar={toggleSidebar} />
      <div className="flex flex-1 min-h-0">
        <Sidebar isOpen={isSidebarOpen} isMenuOpen={isMenuOpen} onCloseMenu={() => setIsMenuOpen(false)} />
        <main ref={mainRef} className="flex-1 min-w-0 overflow-y-auto overscroll-contain">
          <div ref={contentRef} className="px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] mx-auto w-full">
            <SectionTabs />
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
