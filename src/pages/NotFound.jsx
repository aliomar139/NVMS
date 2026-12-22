import React from 'react';
import { Link } from 'react-router-dom';
import { MUTED, PRIMARY, PublicFrame, WRAP } from '../components/landing/parts';

const NotFound = () => {
  const signedIn = Boolean(localStorage.getItem('token'));
  return (
    <PublicFrame title="Page not found, CyberGuard">
      <section className={`${WRAP} flex min-h-[70vh] flex-col items-start justify-center py-16`}>
        <p className={`mono title-2 ${MUTED}`}>404</p>
        <h1 className="heading-2 mt-2 text-slate-900 dark:text-white">Nothing answers at this address</h1>
        <p className={`body-3 mt-4 max-w-[480px] ${MUTED}`}>The link may be old, or the page has moved.</p>
        <Link to={signedIn ? '/dashboard' : '/'} className={`${PRIMARY} mt-6`}>{signedIn ? 'Back to the overview' : 'Back to the front page'}</Link>
      </section>
    </PublicFrame>
  );
};

export default NotFound;
