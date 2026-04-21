import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

// ─── Constants ────────────────────────────────────────────────────────────────
const RISK_CONFIG = {
  Critical: { color: '#ef4444', glow: 'rgba(239,68,68,0.4)', label: 'Critical' },
  High:     { color: '#f97316', glow: 'rgba(249,115,22,0.4)', label: 'High' },
  Medium:   { color: '#eab308', glow: 'rgba(234,179,8,0.4)',  label: 'Medium' },
  Low:      { color: '#22c55e', glow: 'rgba(34,197,94,0.4)',  label: 'Low' },
  Unknown:  { color: '#64748b', glow: 'rgba(100,116,139,0.4)', label: 'Unknown' },
};

const DEVICE_ICON = {
  Laptop:  '💻',
  Server:  '🖥️',
  Phone:   '📱',
  Desktop: '🖥️',
};

const W = 1400;
const H = 900;
const SIM_ITERATIONS = 120;

// ─── Force Simulation ─────────────────────────────────────────────────────────
function runForce(nodes, edges) {
  const nodeMap = Object.fromEntries(nodes.map(n => [n.id, n]));

  for (let iter = 0; iter < SIM_ITERATIONS; iter++) {
    const alpha = 1 - iter / SIM_ITERATIONS;

    // Repulsion between all node pairs
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const dx = b.x - a.x || 0.01;
        const dy = b.y - a.y || 0.01;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = (15000 / (dist * dist)) * alpha; // Increased from 6000 for more repulsion
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        a.x -= fx; a.y -= fy;
        b.x += fx; b.y += fy;
      }
    }

    // Spring attraction along edges
    for (const edge of edges) {
      const a = nodeMap[edge.source];
      const b = nodeMap[edge.target];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const rest = edge.rest || 180;
      const spring = ((dist - rest) / dist) * 0.3 * alpha;
      const fx = dx * spring;
      const fy = dy * spring;
      if (!a.fixed) { a.x += fx; a.y += fy; }
      if (!b.fixed) { b.x -= fx; b.y -= fy; }
    }

    // Keep nodes inside canvas bounds (padding 60px)
    for (const n of nodes) {
      n.x = Math.max(60, Math.min(W - 60, n.x));
      n.y = Math.max(60, Math.min(H - 60, n.y));
    }
  }

  return nodes;
}

// ─── Build Graph ──────────────────────────────────────────────────────────────
function buildGraph(devices) {
  const nodes = [];
  const edges = [];

  // Gateway node
  nodes.push({ id: 'gateway', type: 'gateway', label: 'WAN Gateway', sub: '192.168.x.1', x: W / 2, y: 100, fixed: true });

  // Group devices by subnet
  const subnets = {};
  for (const dev of devices) {
    if (!dev.ip_address || dev.ip_address === 'Unknown') continue;
    const parts = dev.ip_address.split('.');
    const subnet = parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.0/24` : 'Unknown';
    if (!subnets[subnet]) subnets[subnet] = [];
    subnets[subnet].push(dev);
  }

  const subnetKeys = Object.keys(subnets);
  const angleStep = subnetKeys.length > 1 ? Math.PI / (subnetKeys.length - 1) : 0;

  subnetKeys.forEach((subnet, sIdx) => {
    const angle = subnetKeys.length === 1 ? Math.PI / 2 : angleStep * sIdx;
    const sx = W / 2 + Math.cos(Math.PI + angle) * 260;
    const sy = 100 + Math.sin(angle) * 220 + 80;

    nodes.push({ id: `subnet_${subnet}`, type: 'subnet', label: subnet, x: sx, y: sy });
    edges.push({ source: 'gateway', target: `subnet_${subnet}`, rest: 320 }); // Increased from 220

    subnets[subnet].forEach((dev, dIdx) => {
      const dAngle = (dIdx / subnets[subnet].length) * Math.PI * 2;
      const dx = sx + Math.cos(dAngle) * 220; // Increased radius
      const dy = sy + Math.sin(dAngle) * 220;
      nodes.push({
        id: dev._id,
        type: 'device',
        label: dev.hostname && dev.hostname !== 'Unknown' ? dev.hostname : (dev.mac_address || 'Unknown'),
        ip: dev.ip_address,
        os: dev.operating_system || 'Unknown',
        openPorts: Array.isArray(dev.open_ports) ? dev.open_ports.length : 0,
        risk: dev.risk || 'Unknown',
        deviceType: dev.device_type || 'Desktop',
        lastSeen: dev.last_seen,
        raw: dev,
        x: dx,
        y: dy,
      });
      edges.push({ source: `subnet_${subnet}`, target: dev._id, rest: 220 }); // Increased rest length
    });
  });

  runForce(nodes, edges);
  return { nodes, edges };
}

// ─── Main Component ───────────────────────────────────────────────────────────
const NetworkMap = () => {
  const navigate = useNavigate();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('All');
  const [tooltip, setTooltip] = useState(null); // { node, x, y }
  const [dragging, setDragging] = useState(null); // nodeId
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, scale: 1 });
  const [panStart, setPanStart] = useState(null);
  const svgRef = useRef(null);
  const nodesRef = useRef([]);

  // ─── Fetch ──────────────────────────────────────────────────────────────────
  const fetchDevices = useCallback((isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    fetch('http://localhost:5000/api/data/devices')
      .then(r => r.json())
      .then(data => {
        setDevices(data);
        const g = buildGraph(data);
        nodesRef.current = g.nodes.map(n => ({ ...n }));
        setGraph({ nodes: [...nodesRef.current], edges: g.edges });
      })
      .catch(err => console.warn(err))
      .finally(() => { setLoading(false); setRefreshing(false); });
  }, []);

  useEffect(() => { fetchDevices(); }, [fetchDevices]);

  // ─── Derived: filtered node IDs ──────────────────────────────────────────
  const activeDeviceIds = new Set(
    graph.nodes
      .filter(n => {
        if (n.type !== 'device') return true;
        const matchSearch = !search || n.label.toLowerCase().includes(search.toLowerCase()) || (n.ip && n.ip.includes(search));
        const matchRisk = riskFilter === 'All' || n.risk === riskFilter;
        return matchSearch && matchRisk;
      })
      .map(n => n.id)
  );

  // ─── SVG coordinate helpers ───────────────────────────────────────────────
  const svgPoint = useCallback((clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / viewBox.scale + viewBox.x,
      y: (clientY - rect.top) / viewBox.scale + viewBox.y,
    };
  }, [viewBox]);

  // ─── Drag ────────────────────────────────────────────────────────────────
  const onNodeMouseDown = useCallback((e, nodeId) => {
    e.stopPropagation();
    setDragging(nodeId);
    setTooltip(null);
  }, []);

  const onSvgMouseMove = useCallback((e) => {
    if (dragging) {
      const pt = svgPoint(e.clientX, e.clientY);
      nodesRef.current = nodesRef.current.map(n =>
        n.id === dragging ? { ...n, x: pt.x, y: pt.y } : n
      );
      setGraph(g => ({ ...g, nodes: [...nodesRef.current] }));
      return;
    }
    if (panStart) {
      const dx = (e.clientX - panStart.clientX) / viewBox.scale;
      const dy = (e.clientY - panStart.clientY) / viewBox.scale;
      setViewBox(v => ({ ...v, x: panStart.vx - dx, y: panStart.vy - dy }));
    }
  }, [dragging, panStart, svgPoint, viewBox.scale]);

  const onSvgMouseUp = useCallback(() => {
    setDragging(null);
    setPanStart(null);
  }, []);

  const onBgMouseDown = useCallback((e) => {
    setPanStart({ clientX: e.clientX, clientY: e.clientY, vx: viewBox.x, vy: viewBox.y });
  }, [viewBox]);

  // ─── Zoom ────────────────────────────────────────────────────────────────
  const onWheel = useCallback((e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setViewBox(v => {
      const newScale = Math.max(0.3, Math.min(3, v.scale * factor));
      return { ...v, scale: newScale };
    });
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [onWheel]);

  // ─── Export PNG ──────────────────────────────────────────────────────────
  const exportPNG = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true);
    clone.setAttribute('width', W);
    clone.setAttribute('height', H);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const blob = new Blob([clone.outerHTML], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(img, 0, 0);
      const a = document.createElement('a');
      a.download = `network-map-${Date.now()}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, []);

  // ─── Render helpers ──────────────────────────────────────────────────────
  const nodeMap = Object.fromEntries(graph.nodes.map(n => [n.id, n]));
  const vb = `${viewBox.x} ${viewBox.y} ${W / viewBox.scale} ${H / viewBox.scale}`;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <span className="material-symbols-outlined animate-spin text-5xl text-primary">autorenew</span>
        <p className="text-slate-500 dark:text-slate-400">Loading network topology…</p>
      </div>
    );
  }

  if (!loading && devices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 text-center">
        <span className="material-symbols-outlined text-6xl text-slate-400">hub</span>
        <h2 className="text-2xl font-bold text-slate-700 dark:text-slate-300">No Devices Found</h2>
        <p className="text-slate-500 dark:text-slate-400 max-w-md">
          The network map is empty. Run a network scan first to discover devices on your network.
        </p>
        <button
          onClick={() => navigate('/discovery')}
          className="px-6 py-3 bg-primary text-white rounded-xl font-semibold shadow-lg hover:brightness-110 active:scale-95 transition-all"
        >
          Go to Device Discovery
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 animate-in fade-in duration-500" style={{ minHeight: '85vh' }}>

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-slate-900 dark:text-white text-3xl font-extrabold flex items-center gap-3">
            <span className="material-symbols-outlined text-4xl text-primary">hub</span>
            Network Topology
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Interactive force-graph of all discovered endpoints — drag, zoom, and explore.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Search */}
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg">search</span>
            <input
              type="text"
              placeholder="Search hostname or IP…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/40 w-52"
            />
          </div>
          {/* Risk Filter */}
          <select
            value={riskFilter}
            onChange={e => setRiskFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <option value="All">All Risks</option>
            {Object.keys(RISK_CONFIG).map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          {/* Refresh */}
          <button
            onClick={() => fetchDevices(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all disabled:opacity-60"
          >
            <span className={`material-symbols-outlined text-lg text-primary ${refreshing ? 'animate-spin' : ''}`}>refresh</span>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          {/* Export */}
          <button
            onClick={exportPNG}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:brightness-110 active:scale-95 transition-all shadow-md shadow-primary/30"
          >
            <span className="material-symbols-outlined text-lg">download</span>
            Export PNG
          </button>
        </div>
      </div>

      {/* ── Stats bar ── */}
      <div className="flex gap-3 flex-wrap">
        {Object.entries(RISK_CONFIG).map(([risk, cfg]) => {
          const count = graph.nodes.filter(n => n.type === 'device' && n.risk === risk).length;
          if (count === 0) return null;
          return (
            <div key={risk} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cfg.color }} />
              <span className="text-slate-700 dark:text-slate-300">{risk}</span>
              <span className="text-slate-400">×{count}</span>
            </div>
          );
        })}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500">
          <span className="material-symbols-outlined text-sm">devices</span>
          {graph.nodes.filter(n => n.type === 'device').length} devices total
        </div>
      </div>

      {/* ── SVG Canvas ── */}
      <div
        className="relative flex-1 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-inner"
        style={{ minHeight: 580, background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)' }}
      >
        {/* Grid background pattern */}
        <svg
          ref={svgRef}
          width="100%"
          height="100%"
          viewBox={vb}
          style={{ cursor: dragging ? 'grabbing' : panStart ? 'grabbing' : 'grab', display: 'block', minHeight: 580 }}
          onMouseMove={onSvgMouseMove}
          onMouseUp={onSvgMouseUp}
          onMouseLeave={onSvgMouseUp}
        >
          <defs>
            {/* Grid pattern */}
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(99,102,241,0.07)" strokeWidth="1" />
            </pattern>
            {/* Glow filters */}
            {Object.entries(RISK_CONFIG).map(([risk, cfg]) => (
              <filter key={risk} id={`glow-${risk}`} x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            ))}
            <filter id="glow-gateway" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* Background rect for pan */}
          <rect
            x={viewBox.x} y={viewBox.y}
            width={W / viewBox.scale} height={H / viewBox.scale}
            fill="url(#grid)"
            onMouseDown={onBgMouseDown}
            style={{ cursor: 'grab' }}
          />

          {/* Edges */}
          {graph.edges.map((edge, i) => {
            const src = nodeMap[edge.source];
            const tgt = nodeMap[edge.target];
            if (!src || !tgt) return null;
            const isActive = activeDeviceIds.has(edge.source) && activeDeviceIds.has(edge.target);
            return (
              <line
                key={i}
                x1={src.x} y1={src.y}
                x2={tgt.x} y2={tgt.y}
                stroke={isActive ? 'rgba(99,102,241,0.45)' : 'rgba(99,102,241,0.08)'}
                strokeWidth={src.type === 'gateway' ? 2 : 1.5}
                strokeDasharray={tgt.type === 'device' ? '6 4' : undefined}
              />
            );
          })}

          {/* Nodes */}
          {graph.nodes.map(node => {
            const isActive = activeDeviceIds.has(node.id);
            const opacity = isActive ? 1 : 0.15;

            if (node.type === 'gateway') {
              return (
                <g key={node.id} transform={`translate(${node.x},${node.y})`} style={{ opacity }}>
                  <circle r={48} fill="url(#gwGrad)" filter="url(#glow-gateway)" />
                  <defs>
                    <radialGradient id="gwGrad" cx="50%" cy="30%">
                      <stop offset="0%" stopColor="#818cf8" />
                      <stop offset="100%" stopColor="#4f46e5" />
                    </radialGradient>
                  </defs>
                  <text textAnchor="middle" dominantBaseline="central" fontSize="28" style={{ userSelect: 'none' }}>🌐</text>
                  <text y={64} textAnchor="middle" fill="white" fontSize="11" fontWeight="700" fontFamily="monospace" style={{ userSelect: 'none' }}>
                    WAN Gateway
                  </text>
                </g>
              );
            }

            if (node.type === 'subnet') {
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x},${node.y})`}
                  style={{ opacity, cursor: 'grab' }}
                  onMouseDown={e => onNodeMouseDown(e, node.id)}
                >
                  <rect x={-70} y={-18} width={140} height={36} rx={8} fill="#1e293b" stroke="#6366f1" strokeWidth={1.5} />
                  <text textAnchor="middle" dominantBaseline="central" fill="#a5b4fc" fontSize="10" fontFamily="monospace" fontWeight="700" style={{ userSelect: 'none' }}>
                    🔀 {node.label}
                  </text>
                </g>
              );
            }

            // Device node
            const rc = RISK_CONFIG[node.risk] || RISK_CONFIG.Unknown;
            const icon = DEVICE_ICON[node.deviceType] || '🖥️';
            const shortLabel = node.label.length > 14 ? node.label.slice(0, 13) + '…' : node.label;

            return (
              <g
                key={node.id}
                transform={`translate(${node.x},${node.y})`}
                style={{ opacity, cursor: 'grab' }}
                onMouseDown={e => onNodeMouseDown(e, node.id)}
                onMouseEnter={e => {
                  const rect = svgRef.current.getBoundingClientRect();
                  setTooltip({ node, x: e.clientX - rect.left + 16, y: e.clientY - rect.top + 16 });
                }}
                onMouseLeave={() => setTooltip(null)}
                onClick={() => { if (!dragging) navigate(`/discovery/${node.id}`); }}
              >
                {/* Card */}
                <rect x={-44} y={-54} width={88} height={80} rx={10}
                  fill="#1e293b" stroke={rc.color} strokeWidth={1.5}
                  filter={`url(#glow-${node.risk})`}
                />
                {/* Icon */}
                <text textAnchor="middle" y={-24} fontSize="22" style={{ userSelect: 'none' }}>{icon}</text>
                {/* Risk dot */}
                <circle cx={32} cy={-46} r={6} fill={rc.color} />
                {/* Hostname */}
                <text textAnchor="middle" y={4} fill="white" fontSize="9" fontWeight="600" fontFamily="system-ui" style={{ userSelect: 'none' }}>
                  {shortLabel}
                </text>
                {/* IP */}
                <text textAnchor="middle" y={17} fill="#94a3b8" fontSize="8" fontFamily="monospace" style={{ userSelect: 'none' }}>
                  {node.ip}
                </text>
              </g>
            );
          })}
        </svg>

        {/* ── Tooltip ── */}
        {tooltip && (
          <div
            className="absolute z-50 pointer-events-none bg-slate-900/95 backdrop-blur-sm border border-slate-700 rounded-xl shadow-2xl p-3 min-w-[200px]"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            <div className="flex items-center gap-2 mb-2">
              <span className="text-lg">{DEVICE_ICON[tooltip.node.deviceType] || '🖥️'}</span>
              <span className="text-white font-bold text-sm truncate">{tooltip.node.label}</span>
              <span className="ml-auto px-1.5 py-0.5 rounded text-[10px] font-bold text-white" style={{ backgroundColor: (RISK_CONFIG[tooltip.node.risk] || RISK_CONFIG.Unknown).color }}>
                {tooltip.node.risk}
              </span>
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">IP</span>
                <span className="text-slate-200 font-mono">{tooltip.node.ip}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">OS</span>
                <span className="text-slate-200 truncate max-w-[120px]">{tooltip.node.os}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Open Ports</span>
                <span className="text-slate-200">{tooltip.node.openPorts}</span>
              </div>
              {tooltip.node.lastSeen && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Last Seen</span>
                  <span className="text-slate-200">{new Date(tooltip.node.lastSeen).toLocaleDateString()}</span>
                </div>
              )}
            </div>
            <div className="mt-2 pt-2 border-t border-slate-700 text-[10px] text-slate-500 text-center">
              Click to view device details
            </div>
          </div>
        )}

        {/* ── Legend ── */}
        <div className="absolute bottom-4 left-4 bg-slate-900/80 backdrop-blur-sm border border-slate-700 rounded-xl px-3 py-2 flex flex-col gap-1">
          <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1">Risk Level</span>
          {Object.entries(RISK_CONFIG).map(([risk, cfg]) => (
            <div key={risk} className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: cfg.color }} />
              <span className="text-[11px] text-slate-300">{cfg.label}</span>
            </div>
          ))}
        </div>

        {/* ── Zoom hint ── */}
        <div className="absolute bottom-4 right-4 bg-slate-900/60 backdrop-blur-sm border border-slate-700/50 rounded-xl px-3 py-1.5 flex items-center gap-3 text-[10px] text-slate-500">
          <span>🖱️ Scroll to zoom</span>
          <span>✋ Drag to pan</span>
          <span>📌 Drag nodes</span>
        </div>
      </div>
    </div>
  );
};

export default NetworkMap;
