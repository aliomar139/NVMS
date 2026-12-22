import React from 'react';

export const Section = ({ id, title, text, children }) => (
  <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 border-t border-slate-200 py-8 first:border-0 first:pt-0 dark:border-slate-800">
    <h2 id={`${id}-title`} className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
    {text && <p className="mt-1 max-w-prose text-sm text-slate-600 dark:text-slate-300">{text}</p>}
    <div className="mt-5">{children}</div>
  </section>
);

/** One setting: what it is on the left, its control on the right. A bar marks it until it is saved. */
export const Setting = ({ label, hint, htmlFor, changed = false, problem, children }) => {
  const inline = children?.type === Switch; // small enough to stay beside its name on a phone
  const Name = htmlFor ? 'label' : 'p';
  return (
    <div className={`-ml-4 grid items-center gap-x-8 gap-y-2 border-l-2 py-3 pl-4 transition-colors sm:grid-cols-[minmax(0,1fr)_18rem] ${inline ? 'grid-cols-[minmax(0,1fr)_auto]' : ''} ${changed ? 'border-primary' : 'border-transparent'}`}>
      <div>
        <Name htmlFor={htmlFor} className="block text-sm font-medium text-slate-900 dark:text-white">{label}{changed && <span className="sr-only"> (not saved yet)</span>}</Name>
        {hint && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{hint}</p>}
        {problem && <p role="alert" className="mt-0.5 text-sm text-red-700 dark:text-red-400">{problem}</p>}
      </div>
      <div className="min-w-0 sm:justify-self-end sm:text-right [&>*]:text-left">{children}</div>
    </div>
  );
};

export const Switch = ({ checked, onChange, label, disabled = false }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className="flex h-10 w-12 items-center disabled:cursor-not-allowed disabled:opacity-40">
    <span className={`flex h-7 w-12 items-center rounded-full px-1 transition-colors ${checked ? 'bg-primary' : 'bg-slate-400 dark:bg-slate-600'}`}>
      <span className={`h-5 w-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </span>
  </button>
);
