import React from 'react';

/** Line height of the ruled body. The writing field and the printed text share it. */
export const RULED = 'text-[15px] leading-8 [background-image:linear-gradient(to_bottom,transparent_calc(100%-1px),rgb(148_163_184/0.35)_0)] [background-size:100%_2rem] [background-attachment:local]';

/** A page of the shift log: heading block on top, a margin line, and ruled lines to write on. */
const Sheet = ({ as: Tag = 'article', heading, children, footer, ...rest }) => (
  <Tag {...rest} className="relative rounded-sm border border-slate-300 bg-white shadow-md dark:border-slate-700 dark:bg-slate-900">
    <span aria-hidden="true" className="absolute inset-y-0 left-8 hidden w-px bg-red-300 dark:bg-red-500/40 sm:block lg:left-12" />
    <span aria-hidden="true" className="absolute inset-y-0 left-3 hidden flex-col justify-around sm:flex lg:left-5">
      {[0, 1, 2].map((hole) => <span key={hole} className="h-3 w-3 rounded-full border border-slate-300 bg-slate-100 shadow-inner dark:border-slate-700 dark:bg-slate-950" />)}
    </span>
    <div className="px-5 pb-6 pt-7 sm:pl-14 sm:pr-8 lg:pl-20 lg:pr-12 lg:pt-10">
      <header className="border-b-2 border-slate-900 pb-5 dark:border-slate-200">{heading}</header>
      <div className="pt-6">{children}</div>
      {footer && <footer className="mt-8 border-t border-slate-200 pt-5 dark:border-slate-800">{footer}</footer>}
    </div>
  </Tag>
);

export default Sheet;
