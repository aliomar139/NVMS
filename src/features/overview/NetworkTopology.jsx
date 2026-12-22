import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SOLID, OUTLINE, RANK, describe, isOnline } from './networkModel';

export const MAX_SUBNETS = 6;
const MAX_NODES = 8; // per subnet, before the rest folds into "+n"
const RING = { x: 80, y: 56 };
const NODE = { w: 37, h: 33 }; // drawn size plus a hairline of air
const HUB = { w: 92, h: 22 };
const HEIGHT = 460;

/** Places each subnet around the scanner, and its devices around the subnet. */
const place = (subnets, width, limit) => {
  const cx = width / 2;
  const cy = HEIGHT / 2;
  const reach = { x: cx - RING.x - 24, y: cy - RING.y - 24 };
  const start = subnets.length % 2 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / subnets.length;
  return subnets.map(({ subnet, nodes }, index) => {
    const angle = start + (index * 2 * Math.PI) / subnets.length;
    const single = subnets.length === 1;
    const x = cx + (single ? reach.x * 0.6 : Math.cos(angle) * reach.x);
    const y = cy + (single ? 0 : Math.sin(angle) * reach.y);
    // Worst devices keep their place when a subnet is too big to draw in full.
    const shown = nodes.length > limit
      ? [...nodes].sort((a, b) => RANK[b.severity] - RANK[a.severity]).slice(0, limit - 1).sort((a, b) => a.order - b.order)
      : nodes;
    const slots = shown.length + (nodes.length > shown.length ? 1 : 0);
    const outward = Math.atan2(y - cy, x - cx);
    const gap = Math.min((2 * Math.PI) / MAX_NODES, (2 * Math.PI) / Math.max(slots, 1));
    const at = (slot) => {
      const a = outward + (slot - (slots - 1) / 2) * gap;
      return { x: x + Math.cos(a) * RING.x, y: y + Math.sin(a) * RING.y };
    };
    return { subnet, x, y, nodes: shown.map((node, slot) => ({ node, ...at(slot) })), hidden: nodes.length - shown.length, more: at(slots - 1), total: nodes.length };
  });
};

const collides = (hubs) => {
  const boxes = hubs.flatMap((hub) => [
    { x: hub.x, y: hub.y, ...HUB },
    ...hub.nodes.map(({ x, y }) => ({ x, y, ...NODE })),
    ...(hub.hidden ? [{ ...hub.more, ...NODE }] : [])
  ]);
  return boxes.some((a, i) => boxes.slice(i + 1).some((b) =>
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2));
};

/** Folds the biggest subnets step by step until nothing on the map overlaps. */
const layout = (subnets, width) => {
  let hubs = [];
  for (let limit = MAX_NODES; limit >= 3; limit -= 1) {
    hubs = place(subnets, width, limit);
    if (!collides(hubs)) break;
  }
  return hubs;
};

const NetworkTopology = ({ subnets, selectedId, scanning, onSelect, onShowAll }) => {
  const box = useRef(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const element = box.current;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cx = width / 2;
  const cy = HEIGHT / 2;
  const hubs = useMemo(() => (width ? layout(subnets, width) : []), [subnets, width]);
  const spot = (x, y) => ({ left: x, top: y, transform: 'translate(-50%, -50%)' });

  return (
    <div ref={box} className="topology relative w-full overflow-hidden" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} className="absolute inset-0" aria-hidden="true">
          {[0.36, 0.68, 1].map((step) => (
            <ellipse key={step} cx={cx} cy={cy} rx={(cx - 40) * step} ry={(cy - 24) * step} fill="none" className="stroke-slate-200 dark:stroke-slate-800" />
          ))}
          {hubs.map((hub) => (
            <g key={hub.subnet}>
              {hub.nodes.map(({ node, x, y }) => (
                <line key={node.device._id} x1={hub.x} y1={hub.y} x2={x} y2={y} strokeWidth="1.5" strokeDasharray={isOnline(node.device) ? undefined : '3 4'} className="stroke-slate-300 dark:stroke-slate-600" />
              ))}
              <line x1={cx} y1={cy} x2={hub.x} y2={hub.y} strokeWidth="2" className="stroke-slate-300 dark:stroke-slate-600" />
              {scanning && (
                <circle r="4" className="scan-pulse fill-primary">
                  <animateMotion dur="2.4s" repeatCount="indefinite" path={`M${cx} ${cy} L${hub.x} ${hub.y}`} />
                </circle>
              )}
            </g>
          ))}
        </svg>
      )}

      {width > 0 && (
        <div style={spot(cx, cy)} className="absolute flex flex-col items-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">radar</span>
          </span>
          <span className="absolute top-full mt-1.5 whitespace-nowrap rounded bg-white dark:bg-slate-900 px-1.5 text-xs text-slate-600 dark:text-slate-300">{scanning ? 'Scanning' : 'Scanner'}</span>
        </div>
      )}

      {hubs.map((hub) => (
        <div key={hub.subnet} role="group" aria-label={`${hub.subnet}, ${hub.total} ${hub.total === 1 ? 'device' : 'devices'}`}>
          <span style={spot(hub.x, hub.y)} className="absolute whitespace-nowrap rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 font-mono text-xs text-slate-700 dark:text-slate-200">{hub.subnet.replace('.0/24', '.x')}</span>
          {hub.nodes.map(({ node, x, y }) => {
            const selected = String(node.device._id) === selectedId;
            const fill = isOnline(node.device) ? SOLID : OUTLINE;
            return (
              <button
                key={node.device._id}
                type="button"
                style={spot(x, y)}
                aria-label={describe(node)}
                aria-pressed={selected}
                title={`${node.device.hostname || 'Unknown host'}, ${node.device.ip_address}`}
                onClick={() => onSelect(node.device)}
                className={`absolute flex h-8 w-9 items-center justify-center rounded-lg border-2 font-mono text-xs font-medium transition-shadow duration-150 hover:ring-4 hover:ring-slate-900/10 dark:hover:ring-white/15 ${isOnline(node.device) ? '' : 'bg-white dark:bg-slate-900'} ${fill[node.severity]} ${selected ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-slate-900' : ''}`}
              >
                {node.host}
              </button>
            );
          })}
          {hub.hidden > 0 && (
            <button type="button" style={spot(hub.more.x, hub.more.y)} onClick={onShowAll} aria-label={`Show ${hub.hidden} more devices in ${hub.subnet}`} className="absolute flex h-8 min-w-9 items-center justify-center rounded-lg bg-white dark:bg-slate-900 px-1 text-xs font-medium text-primary hover:underline">
              +{hub.hidden}
            </button>
          )}
        </div>
      ))}
    </div>
  );
};

export default NetworkTopology;
