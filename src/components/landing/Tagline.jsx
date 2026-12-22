import React, { useEffect, useRef } from 'react';
import { WRAP } from './parts';

const LINES = ['You cannot protect a device', 'you do not know is there.', 'See what answers on your network,', 'then start with what is most at risk.'];

/** Words light up one at a time as they cross the middle of the screen. */
const Tagline = () => {
  const text = useRef(null);
  useEffect(() => {
    const words = [...text.current.querySelectorAll('.word')];
    let frame = 0;
    const scroller = text.current.closest('.landing');
    const update = () => {
      frame = 0;
      const box = text.current.getBoundingClientRect();
      const from = window.innerHeight * 0.85;
      const travel = window.innerHeight * 0.35 + box.height;
      const lit = Math.ceil(((from - box.top) / travel) * words.length);
      words.forEach((word, index) => word.classList.toggle('lit', index < lit));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => { scroller.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, []);
  return (
    <section className={`${WRAP} py-16 lg:py-24`}>
      <p ref={text} className="tagline max-w-[1000px] text-slate-900 dark:text-white">
        {LINES.map((line) => <span key={line} className="lg:block">{line.split(' ').map((word, index) => <React.Fragment key={index}><span className="word">{word}</span>{' '}</React.Fragment>)}</span>)}
      </p>
    </section>
  );
};

export default Tagline;
