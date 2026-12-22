import React from 'react';

/** `wire` is the stretch to the next stop: true for working, false for broken, undefined for the last stop. */
const Stop = ({ icon, name, detail, ok, wire }) => (
  <li className="relative flex gap-3 pb-6 last:pb-0 sm:block sm:flex-1 sm:pb-0 sm:text-center">
    {wire !== undefined && <span aria-hidden="true" className={`absolute bottom-0 left-[21px] top-11 border-l-2 sm:bottom-auto sm:left-[calc(50%+22px)] sm:right-[calc(-50%+22px)] sm:top-[21px] sm:border-l-0 sm:border-t-2 ${wire ? 'border-slate-900 dark:border-white' : 'border-dashed border-slate-400 dark:border-slate-500'}`} />}
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 sm:mx-auto ${ok ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white' : 'border-dashed border-slate-400 text-slate-600 dark:border-slate-500 dark:text-slate-300'}`}><span aria-hidden="true" className="material-symbols-outlined text-[20px]">{icon}</span></span>
    <span className="min-w-0 sm:mt-2 sm:block sm:px-2">
      <span className="block text-sm font-medium text-slate-900 dark:text-white">{name}</span>
      <span className="block break-words text-sm text-slate-600 dark:text-slate-300">{detail}</span>
    </span>
  </li>
);

/** The way an alert travels. A dashed stretch is where it stops today. */
const MailRoute = ({ events, server, serverOk, inbox }) => {
  const sent = events > 0;
  return (
    <ol aria-label="How an email reaches you" className="mb-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:flex">
      <Stop icon="radar" ok={sent} wire={sent} name="A scan ends" detail={sent ? `${events} of 3 events send an email` : 'No event sends an email'} />
      <Stop icon="dns" ok={sent && serverOk} wire={sent && serverOk} name="Mail server" detail={server} />
      <Stop icon="inbox" ok={sent && serverOk} name="Your inbox" detail={inbox || 'No address'} />
    </ol>
  );
};

export default MailRoute;
