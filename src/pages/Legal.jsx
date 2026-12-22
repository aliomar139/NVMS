import React from 'react';
import { MUTED, PublicFrame, WRAP } from '../components/landing/parts';

const PAGES = {
  privacy: ['Privacy', 'CyberGuard is software you run yourself. The person who runs your installation holds your data.', [
    ['What is stored', 'Your name, email address, role and a hashed password. Also the scans you run, the devices and findings they return, your reports and a log of actions.'],
    ['Where it is stored', 'In the MongoDB database your installation is connected to. Your browser keeps your session, theme and last used filters.'],
    ['What leaves the computer', 'Scans send traffic to the addresses you enter. If a mail account is set up, codes and notifications are sent through it. The scanners are separate programs and may download their own updates.'],
    ['How to remove it', 'Ask the person who runs your installation. An admin can delete accounts, devices, scans and findings.'],
  ]],
  terms: ['Terms of use', 'A scanner can do harm in the wrong place. Please use this one with care.', [
    ['Scan only with permission', 'Use CyberGuard only on networks and devices you own, or have clear permission to test. You are responsible for the scans you start.'],
    ['Results need checking', 'Scanners miss things and sometimes report problems that are not there. Confirm a finding before you act on it, and do not treat an empty list as proof of safety.'],
    ['No warranty', 'The software is offered as it is. Deep scans can slow down or interrupt fragile devices, so plan them with the people who depend on those devices.'],
  ]],
};

const Legal = ({ page }) => {
  const [title, lead, parts] = PAGES[page];
  return (
    <PublicFrame title={`${title}, CyberGuard`}>
      <article className={`${WRAP} py-16 lg:py-24`}>
        <h1 className="heading-2 text-slate-900 dark:text-white">{title}</h1>
        <p className={`title-2 mt-4 max-w-[680px] ${MUTED}`}>{lead}</p>
        {parts.map(([heading, text]) => <section key={heading} className="mt-10 max-w-[680px]"><h2 className="heading-6 text-slate-900 dark:text-white">{heading}</h2><p className={`body-3 mt-2 ${MUTED}`}>{text}</p></section>)}
      </article>
    </PublicFrame>
  );
};

export default Legal;
