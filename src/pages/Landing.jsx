import React from 'react';
import { Link } from 'react-router-dom';
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown';
import { Devices } from '@phosphor-icons/react/dist/csr/Devices';
import { FileText } from '@phosphor-icons/react/dist/csr/FileText';
import { SortDescending } from '@phosphor-icons/react/dist/csr/SortDescending';
import { UsersThree } from '@phosphor-icons/react/dist/csr/UsersThree';
import Steps from '../components/landing/Steps';
import Tagline from '../components/landing/Tagline';
import Tour from '../components/landing/Tour';
import { MUTED, PRIMARY, PublicFrame, QUIET, Reveal, Shot, WRAP } from '../components/landing/parts';

const BENEFITS = [
  [Devices, 'No more guessing what is connected', 'New devices are marked after each discovery, and ones that went quiet are shown as offline.'],
  [SortDescending, 'You know what to do first', 'The overview ranks open findings by severity and names the device and port behind each one.'],
  [FileText, 'The next shift knows what happened', 'Write a report from the scans you ran and hand it over, with the evidence attached.'],
  [UsersThree, 'People see what they should', 'Admins see everything. Analysts and users see their own scans, devices and findings.'],
];

const QUESTIONS = [
  ['What do I need to run it?', 'A computer with Node.js and MongoDB, plus the scanners you want to use. The repository has install guides for Windows and macOS.'],
  ['Which scanners does it use?', 'Nmap finds devices, ports and systems. Nuclei checks for known weaknesses. OWASP ZAP tests web applications, and ffuf looks for hidden pages.'],
  ['Where do my results go?', 'Into the MongoDB database you connect it to. CyberGuard has no cloud service of its own. If you set up a mail account, codes and alerts are sent through it.'],
  ['Can I look around before I scan anything?', 'Yes. The project includes sample data with devices, scans and findings. Loading it replaces what is in the database, so do it before your first real scan.'],
  ['Will a scan disturb my network?', 'The quick scan only asks which addresses answer. Deeper scans send far more traffic and can slow down older devices, so you can plan one for a quiet hour.'],
  ['Am I allowed to scan any network?', 'No. Scan only networks and devices you own or have clear permission to test. In many countries anything else is against the law.'],
  ['I signed up but got no code. Where is it?', 'If no mail account is set up, the code is printed in the window where the server runs. Whoever runs your installation can read it there.'],
];

const Landing = () => (
  <PublicFrame title="CyberGuard, see your network and fix what matters first" sections>
    <section className={`${WRAP} pt-16 lg:pt-20`}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-end lg:gap-12">
        <h1 className="heading-1 ink max-w-[680px] pb-1">Know what is on <br />your network and <br />what to fix first</h1>
        <div>
          <p className={`body-3 max-w-[680px] ${MUTED}`}>CyberGuard finds your devices, checks their open ports for known weaknesses and puts the worst one at the top.</p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Link to="/login?new=1" className={PRIMARY}>Create an account</Link>
            <Link to="/login" className={QUIET}>Sign in</Link>
          </div>
        </div>
      </div>
      <div className="rise mt-10 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:mt-12">
        <Shot name="overview" wide eager alt="CyberGuard overview: a risk score of 90, a map of 24 devices on five networks, and details of the most exposed device" />
      </div>
      <p className={`caption-2 mt-4 ${MUTED}`}>The real app with sample data. Scans run on Nmap, Nuclei, OWASP ZAP and ffuf, on your own computer.</p>
    </section>

    <section id="how" className={`${WRAP} scroll-mt-16 py-12 lg:py-16`}>
      <h2 className="heading-2 mb-10 max-w-[680px] text-slate-900 dark:text-white">From a range of addresses to a list of fixes</h2>
      <Steps />
    </section>

    <Tagline />

    <section id="product" className={`${WRAP} scroll-mt-16 py-12 lg:py-16`}>
      <h2 className="heading-2 mb-10 max-w-[680px] text-slate-900 dark:text-white">Look around inside</h2>
      <Tour />
    </section>

    <section className={`${WRAP} py-12 lg:py-16`}>
      <h2 className="heading-2 max-w-[680px] text-slate-900 dark:text-white">What changes for your team</h2>
      <ul className="mt-10 grid gap-x-12 gap-y-10 sm:grid-cols-2">
        {BENEFITS.map(([Icon, title, text]) => (
          <Reveal as="li" key={title} className="flex gap-4">
            <Icon size={24} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
            <div><h3 className="heading-6 text-slate-900 dark:text-white">{title}</h3><p className={`body-3 mt-2 max-w-[440px] ${MUTED}`}>{text}</p></div>
          </Reveal>
        ))}
      </ul>
    </section>

    <section id="questions" className={`${WRAP} grid scroll-mt-16 gap-8 py-12 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-12 lg:py-16`}>
      <h2 className="heading-2 text-slate-900 dark:text-white">Before you start</h2>
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {QUESTIONS.map(([question, answer], index) => (
          <details key={question} open={index === 0} className="group">
            <summary className="title-2 flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 text-slate-900 transition-colors duration-300 hover:text-primary dark:text-white [&::-webkit-details-marker]:hidden"><span>{question}</span><CaretDown size={20} aria-hidden="true" className="shrink-0 transition-transform duration-500 group-open:rotate-180" /></summary>
            <p className={`body-3 max-w-[680px] pb-6 ${MUTED}`}>{answer}</p>
          </details>
        ))}
      </div>
    </section>

    <section className={WRAP}>
      <Reveal className="flex flex-col gap-8 rounded-2xl bg-primary p-6 text-white sm:p-12 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="heading-2 max-w-[680px]">Find out what is on your network</h2>
          <p className="body-3 mt-4 max-w-[480px]">Create an account, enter your range and run a quick scan. You can skip the scanner setup and come back to it later.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/login?new=1" className={`${PRIMARY} !bg-white !text-[#0b5cb4] hover:!bg-slate-100`}>Create an account</Link>
          <Link to="/login" className={`${QUIET} !text-white hover:!bg-white/15`}>Sign in</Link>
        </div>
      </Reveal>
    </section>
  </PublicFrame>
);

export default Landing;
