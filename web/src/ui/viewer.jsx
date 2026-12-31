import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { element, dOf } from '../render/svg.js';
import { GridAtom } from '../engine/blocks.js';
import { valueAt, readable } from '../model/reading.js';

const MOVABLE = new Set(['mainTitle', 'text', 'title', 'extraTitle']);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function distance(s, x, y) {
  if (s.kind === 'text') {
    const [a, b, , d] = s.corners;
    const ux = [b[0] - a[0], b[1] - a[1]], uy = [d[0] - a[0], d[1] - a[1]];
    const lu = Math.hypot(...ux) || 1, lv = Math.hypot(...uy) || 1;
    const p = ((x - a[0]) * ux[0] + (y - a[1]) * ux[1]) / lu, q = ((x - a[0]) * uy[0] + (y - a[1]) * uy[1]) / lv;
    return Math.hypot(Math.max(0, -p, p - lu), Math.max(0, -q, q - lv));
  }
  const [x0, y0, x1, y1] = s.box;
  const far = Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, y0 - y, y - y1));
  if (far > 1) return far;
  let best = Infinity, prev = null;
  for (const it of s.items) {
    if (it[0] === 'Z') continue;
    const [px, py] = it.slice(-2);
    if (it[0] !== 'M' && prev) {
      const dx = px - prev[0], dy = py - prev[1], n = dx * dx + dy * dy;
      const t = n ? clamp(((x - prev[0]) * dx + (y - prev[1]) * dy) / n, 0, 1) : 0;
      best = Math.min(best, Math.hypot(prev[0] + t * dx - x, prev[1] + t * dy - y));
    }
    prev = [px, py];
  }
  return best;
}

export function Viewer({ result, mode, selected, onSelect, onMove, reading, onRead, stale, view, setView, showPaper }) {
  const box = useRef(null), svg = useRef(null), drag = useRef(null);
  const pointers = useRef(new Map());
  const [size, setSize] = useState([800, 600]);
  const [shift, setShift] = useState(null);
  const { scene: sc, nomo } = result;

  useLayoutEffect(() => {
    const el = box.current;
    const measure = () => setSize([el.clientWidth || 1, el.clientHeight || 1]);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // pixels per cm and the point of the drawing in the middle of the view
  const fit = useMemo(() => {
    const [x0, y0, x1, y1] = sc.box;
    const m = 0.6;
    return { k: Math.min(size[0] / (x1 - x0 + 2 * m), size[1] / (y1 - y0 + 2 * m)), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }, [sc, size]);
  const v = view ?? fit;
  const at = (e) => { const r = svg.current.getBoundingClientRect(); return [v.cx + (e.clientX - r.left - size[0] / 2) / v.k, v.cy - (e.clientY - r.top - size[1] / 2) / v.k]; };
  const zoomAt = (x, y, f) => setView((old) => { const o = old ?? fit; const k = clamp(o.k * f, fit.k / 4, fit.k * 60), q = 1 - o.k / k; return { k, cx: o.cx + (x - o.cx) * q, cy: o.cy + (y - o.cy) * q }; });

  useEffect(() => {
    const el = svg.current;
    const wheel = (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) { const [x, y] = at(e); zoomAt(x, y, Math.exp(-clamp(e.deltaY, -100, 100) * (e.ctrlKey ? 0.01 : 0.002))); } else setView({ ...v, cx: v.cx + e.deltaX / v.k });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  const html = useMemo(() => sc.shapes.map((s, i) => {
    const e = element(s);
    return s.tag?.role && MOVABLE.has(s.tag.role) ? `<g data-i="${i}">${e}</g>` : e;
  }).join(''), [sc]);

  const dots = useMemo(() => {
    if (mode !== 'read' || !reading || !nomo) return [];
    const out = [];
    reading.slots.forEach((q) => {
      const p = reading.row[q.block]?.[q.slot];
      if (!p) return;
      const same = out.find((d) => Math.hypot(d.x - p.x, d.y - p.y) < 0.02);
      const fixed = reading.used.some((k) => k.block === q.block && k.slot === q.slot);
      if (same) { same.fixed ||= fixed; if (q.atom && !q.hidden && same.q.hidden) same.q = q; return; }
      out.push({ x: p.x, y: p.y, q, fixed });
    });
    return out;
  }, [reading, mode, nomo]);
  const lines = useMemo(() => {
    if (mode !== 'read' || !reading) return [];
    const out = [];
    const pen = { stroke: (p) => out.push(dOf(p.items)), fill() {}, set tag(_t) { /* not needed here */ } };
    reading.iso.draw(pen, [{ circle_size: 0 }]);
    return out;
  }, [reading, mode]);

  const pick = (x, y) => {
    const reach = 14 / v.k;
    let best = null, bestD = reach;
    sc.shapes.forEach((s) => {
      const t = s.tag;
      if (!t || (t.block === undefined && !t.role)) return;
      const d = distance(s, x, y) - (s.kind === 'text' ? 0.001 : 0);
      if (d < bestD) { bestD = d; best = s; }
    });
    return best;
  };

  const down = (e) => {
    if (e.button > 0) return;
    svg.current.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]) };
      setShift(null);
      return;
    }
    const [x, y] = at(e);
    if (mode === 'read') {
      const near = dots.map((d) => [Math.hypot(d.x - x, d.y - y), d]).filter(([d, q]) => d < 24 / v.k && q.q.atom).sort((a, b) => a[0] - b[0])[0];
      if (near) { drag.current = { type: 'read', q: near[1].q }; return; }
      // a press on a scale moves its point there
      let hit = null, hitD = 14 / v.k;
      for (const q of reading?.slots ?? []) {
        if (!q.atom || q.hidden || q.atom instanceof GridAtom) continue;
        const u = valueAt(q.atom, x, y), d = Math.hypot(q.atom.giveX(u) - x, q.atom.giveY(u) - y);
        if (d < hitD) { hitD = d; hit = q; }
      }
      if (hit) { drag.current = { type: 'read', q: hit }; onRead(hit, readable(hit.atom, valueAt(hit.atom, x, y))); return; }
    }
    const s = mode === 'read' ? null : pick(x, y);
    const movable = s && MOVABLE.has(s.tag?.role) && distance(s, x, y) < 6 / v.k;
    drag.current = { type: movable ? 'move' : 'pan', s, x, y, px: e.clientX, py: e.clientY, view: v, moved: false };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const old = pointers.current.get(e.pointerId);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (d.type === 'pinch') {
      const [a, b] = [...pointers.current.values()];
      if (!b || !old) return;
      const n = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const [x, y] = at({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 });
      zoomAt(x, y, n / (d.d || n));
      d.d = n;
      return;
    }
    const [x, y] = at(e);
    if (d.type === 'read') { onRead(d.q, readable(d.q.atom, valueAt(d.q.atom, x, y))); return; }
    if (!d.moved && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 4) return;
    d.moved = true;
    if (d.type === 'move') { d.dx = x - d.x; d.dy = y - d.y; setShift({ i: sc.shapes.indexOf(d.s), dx: d.dx, dy: d.dy }); } else setView({ ...d.view, cx: d.view.cx - (e.clientX - d.px) / d.view.k, cy: d.view.cy + (e.clientY - d.py) / d.view.k });
  };
  const up = (e) => {
    const d = drag.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size) return;
    drag.current = null;
    if (!d) return;
    if (d.type === 'move' && d.moved) onMove(d.s.tag, d.dx, d.dy);
    else if ((d.type === 'pan' || d.type === 'move') && !d.moved && mode !== 'read') onSelect(d.s?.tag ?? null);
    setShift(null);
  };

  useLayoutEffect(() => {
    svg.current.querySelectorAll('[data-i][transform]').forEach((g) => g.removeAttribute('transform'));
    if (shift) svg.current.querySelector(`[data-i="${shift.i}"]`)?.setAttribute('transform', `translate(${shift.dx} ${shift.dy})`);
  }, [shift, html]);

  const glow = useMemo(() => {
    if (!selected || !nomo || mode === 'read') return null;
    const atom = nomo.blocks[selected.block]?.atoms.find((a) => a.key === selected.axis);
    if (!atom || atom instanceof GridAtom) return null;
    try { return atom.samples().filter((_, i, l) => i % 8 === 0 || i === l.length - 1).map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' '); } catch { return null; }
  }, [selected, nomo, mode]);

  const r = 5 / v.k;
  const w = size[0] / v.k, h = size[1] / v.k;
  const step = (f) => zoomAt(v.cx, v.cy, f);
  return (
    <div class={`viewer${stale ? ' stale' : ''}`} ref={box}>
      <svg ref={svg} class={mode === 'read' ? 'reading' : ''} role="img" aria-label="The nomogram" viewBox={`${v.cx - w / 2} ${-v.cy - h / 2} ${w} ${h}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDblClick={() => setView(null)}>
        <g transform="scale(1 -1)">
          <rect class="sheet" x={sc.box[0] - 0.4} y={sc.box[1] - 0.4} width={sc.box[2] - sc.box[0] + 0.8} height={sc.box[3] - sc.box[1] + 0.8} />
          {showPaper && nomo && <rect class="paper-edge" x="0" y="0" width={nomo.width} height={nomo.height} stroke-width={1 / v.k} stroke-dasharray={`${4 / v.k}`} />}
          {glow && <polyline class="glow" points={glow} stroke-width={9 / v.k} />}
          <g dangerouslySetInnerHTML={{ __html: html }} />
          {lines.map((d) => <path class="index-line" d={d} stroke-width={1.8 / v.k} />)}
          {dots.map((d) => <circle class={`dot${d.fixed ? ' fixed' : ''}`} cx={d.x} cy={d.y} r={r} stroke-width={2 / v.k} />)}
        </g>
      </svg>
      <div class="zoom">
        <button type="button" onClick={() => step(1.4)} aria-label="Zoom in">+</button>
        <button type="button" onClick={() => step(1 / 1.4)} aria-label="Zoom out">−</button>
        <button type="button" onClick={() => setView(null)}>Fit</button>
      </div>
    </div>
  );
}
