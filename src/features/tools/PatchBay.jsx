import React, { useLayoutEffect, useRef, useState } from 'react';

// What each tool makes possible, matching what the server runs for each scan.
const CAPABILITIES = [
  { id: 'app', name: 'Run CyberGuard', detail: 'The website and its server', needs: ['node'] },
  { id: 'discover', name: 'Find devices', detail: 'Every discovery scan', needs: ['nmap'] },
  { id: 'ports', name: 'Read open ports and systems', detail: 'Port scans and full scans', needs: ['nmap'] },
  { id: 'vulns', name: 'Check for known vulnerabilities', detail: 'All targeted vulnerability scans', needs: ['nuclei'] },
  { id: 'paths', name: 'Find hidden web paths', detail: 'Content discovery', needs: ['ffuf'] },
  { id: 'web', name: 'Crawl and test websites', detail: 'Passive and active web scans', needs: ['zap'] },
  { id: 'fullweb', name: 'Full web assessment', detail: 'Paths first, then crawl and test', needs: ['ffuf', 'zap'] },
  { id: 'labs', name: 'Practise on safe targets', detail: 'DVWA and Juice Shop', needs: ['docker'] },
];
const ORDER = ['node', 'nmap', 'nuclei', 'ffuf', 'zap', 'docker'];

const shortVersion = (tool) => (tool.version || '').match(/\d+(\.\d+)+/)?.[0] || (tool.installed ? 'installed' : 'not installed');

const PatchBay = ({ tools, onCopy }) => {
  const box = useRef(null);
  const ports = useRef({});
  const [wires, setWires] = useState([]);
  const [picked, setPicked] = useState(null);
  const [hovered, setHovered] = useState(null);
  const active = hovered || picked;
  const sorted = [...tools].sort((a, b) => ((ORDER.indexOf(a.key) + 99) % 99) - ((ORDER.indexOf(b.key) + 99) % 99));
  const byKey = Object.fromEntries(tools.map((tool) => [tool.key, tool]));
  const caps = CAPABILITIES.map((cap) => ({ ...cap, ready: cap.needs.every((key) => byKey[key]?.installed) }));

  const signature = tools.map((tool) => tool.key + tool.installed + tool.version).join();
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current) return;
      const origin = box.current.getBoundingClientRect();
      const at = (id, side) => {
        const rect = ports.current[id]?.getBoundingClientRect();
        return rect && rect.width ? { x: rect[side] - origin.left, y: rect.top + rect.height / 2 - origin.top } : null;
      };
      setWires(CAPABILITIES.flatMap((cap) => cap.needs.map((key) => {
        const from = at(`tool-${key}`, 'right');
        const to = at(`cap-${cap.id}`, 'left');
        return from && to ? { cap: cap.id, tool: key, from, to } : null;
      })).filter(Boolean));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [signature]);

  const lit = (tool, cap) => !active || active === `tool-${tool}` || active === `cap-${cap}`;
  const related = (id) => !active || active === id || CAPABILITIES.some((cap) => cap.needs.some((key) => (
    (active === `cap-${cap.id}` && id === `tool-${key}`) || (active === `tool-${key}` && id === `cap-${cap.id}`))));
  const events = (id) => ({
    onMouseEnter: () => setHovered(id),
    onMouseLeave: () => setHovered(null),
    onFocus: () => setHovered(id),
    onBlur: () => setHovered(null),
  });

  return (
    <div ref={box} className="relative grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-x-[14%] lg:gap-x-[20%]">
      <svg className="pointer-events-none absolute inset-0 hidden h-full w-full md:block" aria-hidden="true">
        {wires.map(({ cap, tool, from, to }) => {
          const ok = byKey[tool]?.installed;
          const bend = (to.x - from.x) * 0.55;
          return (
            <g key={cap + tool} className="transition-opacity duration-200" opacity={lit(tool, cap) ? 1 : 0.12}>
              <path
                d={`M${from.x} ${from.y} C${from.x + bend} ${from.y}, ${to.x - bend} ${to.y}, ${to.x} ${to.y}`}
                fill="none"
                strokeWidth={ok ? 3 : 2}
                strokeDasharray={ok ? undefined : '2 7'}
                strokeLinecap="round"
                className={ok ? 'stroke-emerald-600 dark:stroke-emerald-500' : 'stroke-slate-400 dark:stroke-slate-500'}
              />
            </g>
          );
        })}
      </svg>

      <div className="flex flex-col gap-2.5">
        <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">Tools on this computer</h3>
        <ul className="flex flex-1 flex-col justify-between gap-2.5">
          {sorted.map((tool) => {
            const id = `tool-${tool.key}`;
            const open = picked === id;
            return (
              <li key={tool.key} className={`relative rounded-lg border bg-white dark:bg-slate-900 transition-opacity duration-200 ${tool.installed ? 'border-slate-300 dark:border-slate-600' : 'border-dashed border-slate-300 dark:border-slate-600'} ${related(id) ? '' : 'opacity-40'}`}>
                <button type="button" aria-expanded={open} onClick={() => setPicked(open ? null : id)} {...events(id)} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-4 py-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-900 dark:text-white">{tool.name}</span>
                    <span className="block truncate font-mono text-xs text-slate-500 dark:text-slate-400">{shortVersion(tool)}</span>
                  </span>
                  <span className={`text-xs ${tool.installed ? 'text-emerald-700 dark:text-emerald-400' : 'font-medium text-slate-900 dark:text-white'}`}>{tool.installed ? 'Ready' : 'Missing'}</span>
                  <span className="material-symbols-outlined text-[18px] text-slate-500 dark:text-slate-400">{open ? 'expand_less' : 'expand_more'}</span>
                </button>
                <span ref={(node) => { ports.current[id] = node; }} aria-hidden="true" className={`absolute -right-[7px] top-[21px] hidden h-3.5 w-3.5 rounded-full border-2 md:block ${tool.installed ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-600 dark:bg-emerald-500' : 'border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-900'}`} />
                {open && (
                  <div className="space-y-3 border-t border-slate-200 dark:border-slate-700 px-4 py-3 text-sm">
                    <p className="text-slate-600 dark:text-slate-300">{tool.purpose}</p>
                    {tool.version && <p className="break-words font-mono text-xs text-slate-500 dark:text-slate-400">{tool.version}</p>}
                    {!tool.installed && tool.installCommand && (
                      <div className="flex items-center gap-2 rounded-md bg-slate-100 dark:bg-slate-800 py-1 pl-3 pr-1">
                        <code className="min-w-0 flex-1 break-all font-mono text-xs text-slate-900 dark:text-white">{tool.installCommand}</code>
                        <button type="button" onClick={() => onCopy(tool.installCommand, `Install command for ${tool.name} copied.`)} aria-label={`Copy install command for ${tool.name}`} title="Copy" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"><span className="material-symbols-outlined text-[18px]">content_copy</span></button>
                      </div>
                    )}
                    <a href={tool.downloadUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">Download page<span className="material-symbols-outlined text-[16px]">open_in_new</span></a>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-col gap-2.5">
        <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">What they let you do</h3>
        <ul className="flex flex-1 flex-col justify-between gap-2.5">
          {caps.map((cap) => {
            const id = `cap-${cap.id}`;
            const missing = cap.needs.filter((key) => !byKey[key]?.installed).map((key) => byKey[key]?.name || key);
            return (
              <li key={cap.id} onMouseEnter={() => setHovered(id)} onMouseLeave={() => setHovered(null)} className={`relative flex min-h-12 items-center gap-3 rounded-lg py-1.5 pl-5 transition-opacity duration-200 ${related(id) ? '' : 'opacity-40'}`}>
                <span ref={(node) => { ports.current[id] = node; }} aria-hidden="true" className={`absolute left-0 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 ${cap.ready ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-600 dark:bg-emerald-500' : 'border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-900'}`} />
                <span className="min-w-0">
                  <span className={`block text-sm font-medium ${cap.ready ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>{cap.name}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{cap.ready ? cap.detail : `Needs ${missing.join(' and ')}`}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export const readyCapabilities = (tools) => {
  const installed = new Set(tools.filter((tool) => tool.installed).map((tool) => tool.key));
  return [CAPABILITIES.filter((cap) => cap.needs.every((key) => installed.has(key))).length, CAPABILITIES.length];
};

export default PatchBay;
