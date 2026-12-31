// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Port of pynomo/isopleth.py: solves and draws index lines.
//
// Every block becomes one or more "parts" with a few slots. A slot holds a
// value, a point on paper, or nothing. Parts are solved in turn and pass their
// points on through scales that share a tag, until nothing changes.
import { path, rgb, linewidth, linestyle, parseColor, color as pyxColor, cmyk } from './pyx.js';
import { applyX, applyY } from './numeric.js';
import { GridAtom } from './blocks.js';

const isUnknown = (v) => v === null || v === undefined || typeof v === 'string';

function inverse(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
}

/** All crossings of a scale with the line through p and q, in order along the scale. */
export function crossings(atom, p, q) {
  const dx = q.x - p.x, dy = q.y - p.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 1e-9)) return [];
  const side = (x, y) => (dx * (y - p.y) - dy * (x - p.x)) / len;
  const pts = atom.samples();
  const out = [];
  const add = (u) => {
    const x = atom.giveX(u), y = atom.giveY(u);
    const last = out.at(-1);
    if (!last || Math.hypot(last.x - x, last.y - y) > 1e-6) out.push({ x, y, u });
  };
  let prev = side(pts[0].x, pts[0].y);
  let flat = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const s = side(pts[i].x, pts[i].y);
    if (Math.abs(s) < 1e-9 && Math.abs(prev) < 1e-9) { flat += 1; prev = s; continue; }
    if ((prev <= 0 && s >= 0) || (prev >= 0 && s <= 0)) {
      let [a, sa, b, sb] = [pts[i - 1].u, prev, pts[i].u, s];
      let u = a;
      for (let k = 0; k < 6; k += 1) {
        u = sa === sb ? a : a + ((b - a) * sa) / (sa - sb);
        const su = side(atom.giveX(u), atom.giveY(u));
        if (Math.abs(su) < 1e-12) break;
        if (su > 0 === sa > 0) { a = u; sa = su; } else { b = u; sb = su; }
      }
      add(u);
    }
    prev = s;
  }
  if (!out.length && flat < pts.length / 2) {
    // allow for rounding at the very ends of the scale
    for (const e of [pts[0], pts.at(-1)]) if (Math.abs(side(e.x, e.y)) < 1e-6) add(e.u);
  }
  return out;
}

/** Point of the scale closest to (x, y): { u, x, y, d }. */
export function nearest(atom, x, y) {
  const pts = atom.samples();
  let best = { d: Infinity };
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1], b = pts[i];
    const dx = b.x - a.x, dy = b.y - a.y, n = dx * dx + dy * dy;
    const t = n > 0 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / n)) : 0;
    const d = Math.hypot(a.x + t * dx - x, a.y + t * dy - y);
    if (d < best.d) best = { d, u: a.u + t * (b.u - a.u) };
  }
  return { ...best, x: atom.giveX(best.u), y: atom.giveY(best.u) };
}

/** Difference between a tagged scale and the scale it is aligned to, on paper. */
function withoutOffset(atom, p, sign) {
  const { align_x_offset: ox, align_y_offset: oy } = atom.params;
  if (!ox && !oy) return p;
  const m = atom.block.overall, inv = inverse(m);
  const X = applyX(inv, p.x, p.y) - sign * ox, Y = applyY(inv, p.x, p.y) - sign * oy;
  return { x: applyX(m, X, Y), y: applyY(m, X, Y) };
}

/** Unit vector along a scale at u, or null. */
function direction(atom, u) {
  if (typeof u !== 'number' || atom instanceof GridAtom) return null;
  const pts = atom.samples(), h = Math.abs(pts.at(-1).u - pts[0].u) * 1e-6;
  const [lo, hi] = [pts[0].u, pts.at(-1).u].sort((a, b) => a - b), a = Math.max(lo, u - h), b = Math.min(hi, u + h);
  const x = atom.giveX(b) - atom.giveX(a), y = atom.giveY(b) - atom.giveY(a), n = Math.hypot(x, y);
  return n > 0 ? { x: x / n, y: y / n } : null;
}
const parallel = (a, b, tolerance = 1e-4) => !!a && !!b && Math.abs(a.x * b.y - a.y * b.x) < tolerance;

class Part {
  constructor(block, atoms, slots) {
    this.block = block;
    this.atoms = atoms;
    this.slots = slots; // index in isopleth_values, or null for a pivot line
    this.lines = [];
  }
  start(rows) {
    this.lines = rows.map((row) => {
      const line = { given: this.slots.map((s) => (s === null || isUnknown(row[s]) ? null : row[s])), pts: this.slots.map(() => null), extra: [], done: false };
      line.pts = line.given.map((v, i) => (v === null ? null : this.locate(i, v)));
      return line;
    });
  }
  locate(i, v) {
    const atom = this.atoms[i];
    if (atom instanceof GridAtom) return Array.isArray(v) ? { x: atom.gridX(...v), y: atom.gridY(...v), u: v, given: true } : null;
    if (typeof v !== 'number') return null;
    return { x: atom.giveX(v), y: atom.giveY(v), u: v, given: true };
  }
  shared(i, p) { return withoutOffset(this.atoms[i], p, 1); }
  receive(i, p) {
    const q = withoutOffset(this.atoms[i], p, -1);
    if (this.atoms[i] instanceof GridAtom) return { ...q, u: null };
    const n = nearest(this.atoms[i], q.x, q.y);
    return { ...q, u: n.d < 0.02 ? n.u : null };
  }
  solve(line) {
    const open = line.pts.flatMap((p, i) => (p ? [] : [i]));
    if (open.length > 1 || line.done) return false;
    line.done = true;
    if (!open.length) return true;
    const i = open[0];
    if (this.atoms[i] instanceof GridAtom) return true;
    const known = line.pts.flatMap((p, k) => (p ? [{ p, dir: direction(this.atoms[k], p.u) }] : []));
    const [{ p, dir }, { p: q, dir: dirQ }] = known;
    // the same point twice on one curve: the index line touches the curve there
    const touches = Math.hypot(p.x - q.x, p.y - q.y) < 1e-6 && parallel(dir, dirQ);
    const near = touches ? 1e-2 : 1e-6;
    // on a curve that serves several scales, a value that is already set is not the answer
    const hits = crossings(this.atoms[i], p, touches ? { x: p.x + dir.x, y: p.y + dir.y } : q)
      .filter((h) => !known.some((k) => Math.hypot(k.p.x - h.x, k.p.y - h.y) < near && parallel(k.dir, direction(this.atoms[i], h.u), touches ? 0.05 : 1e-4)));
    line.pts[i] = hits[0] ?? null;
    line.extra = hits.slice(1);
    line.failed = !hits.length;
    return true;
  }
  draw(pen, line) {
    const pts = [...line.pts, ...line.extra].filter(Boolean);
    if (pts.length < 2) return;
    let pair = [pts[0], pts[1]], far = -1;
    for (const a of pts) for (const b of pts) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > far) { far = d; pair = [a, b]; } }
    pen.line(...pair);
    line.pts.forEach((p, i) => { if (p) this.hop(pen, i, p); });
    pts.forEach((p) => pen.dot(p));
  }
  hop(pen, i, p) {
    const { align_x_offset: ox, align_y_offset: oy } = this.atoms[i].params;
    if (ox || oy) pen.line(p, withoutOffset(this.atoms[i], p, 1));
  }
}

/** Type 8: one scale. */
class SinglePart extends Part {
  solve(line) { const ok = !line.done && !!line.pts[0]; if (ok) line.done = true; return ok; }
  draw(pen, line) {
    const [p] = line.pts;
    if (!p) return;
    this.hop(pen, 0, p);
    pen.dot(p);
  }
}

/** Type 6: the same value on two scales. */
class LadderPart extends Part {
  solve(line) {
    if (line.done || !line.pts.some(Boolean)) return false;
    line.done = true;
    const [a, b] = line.pts;
    if (a && b) return true;
    const u = (a ?? b).u ?? null;
    if (u !== null) line.pts[a ? 1 : 0] = { ...this.locate(a ? 1 : 0, u), given: false };
    line.failed = u === null;
    return true;
  }
  draw(pen, line) {
    const [p, q] = line.pts;
    if (!p || !q) return;
    pen.line(withoutOffset(this.atoms[0], p, 1), withoutOffset(this.atoms[1], q, 1));
    pen.dot(p);
    pen.dot(q);
  }
}

/** Type 5: horizontal line from u to the contour v, then vertical line to wd. */
class ContourPart extends Part {
  constructor(block) { super(block, [block.u, null, block.wd], [0, 1, 2]); }
  toBox(p) { const inv = inverse(this.block.total); return [applyX(inv, p.x, p.y), applyY(inv, p.x, p.y)]; }
  onPaper(x, y) { return { x: this.block.X(x, y), y: this.block.Y(x, y) }; }
  locate(i, v) {
    if (typeof v !== 'number') return null;
    return i === 1 ? { u: v, given: true, pending: true } : super.locate(i, v);
  }
  shared(i, p) { return p; }
  receive(i, p) {
    // the line runs straight on into the box, so an alignment offset does not move it
    const { box } = this.block;
    const [x, y] = this.toBox(p);
    const q = i === 0 ? this.onPaper(box.u.F(0), y) : this.onPaper(x, box.bottom);
    const n = nearest(this.atoms[i], q.x, q.y);
    return { ...q, u: n.d < 0.02 ? n.u : null };
  }
  solve(line) {
    if (line.done || line.pts.filter(Boolean).length < 2) return false;
    line.done = true;
    const { box } = this.block;
    const [u, v, wd] = line.pts;
    let x, y;
    if (u) [, y] = this.toBox(u);
    if (wd) [x] = this.toBox(wd);
    if (v?.pending) {
      if (wd) y = box.vFunc(x, v.u);
      else {
        x = findRoot((q) => box.vFunc(q, v.u) - y, Math.min(box.left, box.right), Math.max(box.left, box.right));
        if (x === null) { line.failed = true; return true; }
      }
    }
    const point = this.onPaper(x, y);
    line.pts[1] = { ...point, u: v ? v.u : this.contourValue(x, y), given: !!v };
    if (!u) { line.pts[0] = this.receive(0, point); }
    if (!wd) { line.pts[2] = this.receive(2, point); }
    return true;
  }
  contourValue(x, y) {
    const vs = this.block.box.params.v_values;
    return findRoot((v) => this.block.box.vFunc(x, v) - y, Math.min(...vs), Math.max(...vs));
  }
  draw(pen, line) {
    const [u, v, wd] = line.pts;
    if (!u || !wd || !v || v.pending) return;
    pen.line(u, v);
    pen.line(v, wd);
    [u, v, wd].forEach((p) => pen.dot(p));
  }
}

function findRoot(fn, lo, hi) {
  const n = 200;
  let best = null, bestD = Infinity, a = null;
  const scale = [];
  for (let i = 0; i <= n; i += 1) {
    const x = lo + ((hi - lo) * i) / n, y = fn(x);
    if (!Number.isFinite(y)) { a = null; continue; }
    scale.push(Math.abs(y));
    if (Math.abs(y) < bestD) { bestD = Math.abs(y); best = x; }
    if (a && a.y * y <= 0) {
      let [l, yl, r] = [a.x, a.y, x];
      for (let k = 0; k < 60; k += 1) {
        const m = (l + r) / 2, ym = fn(m);
        if (ym > 0 === yl > 0 && ym !== 0) { l = m; yl = ym; } else r = m;
      }
      return (l + r) / 2;
    }
    a = { x, y };
  }
  // accept an end point that misses only by rounding
  return best !== null && bestD <= 1e-6 * Math.max(1e-12, ...scale) ? best : null;
}

function partsOf(block) {
  const a = block.atoms;
  switch (block.type) {
    case 'type_3': {
      const s = block.scales, r = block.refs, N = s.length;
      if (N === 3) return [new Part(block, s, [0, 1, 2])];
      const parts = [new Part(block, [s[0], s[1], r[0]], [0, 1, null])];
      for (let i = 2; i < N - 2; i += 1) parts.push(new Part(block, [r[i - 2], s[i], r[i - 1]], [null, i, null]));
      parts.push(new Part(block, [r.at(-1), s[N - 2], s[N - 1]], [null, N - 2, N - 1]));
      return parts;
    }
    case 'type_4': return [new Part(block, [a[0], a[1], a[4]], [0, 1, null]), new Part(block, [a[2], a[3], a[4]], [2, 3, null])];
    case 'type_5': return [new ContourPart(block)];
    case 'type_6': return [new LadderPart(block, [a[0], a[1]], [0, 1])];
    case 'type_8': return [new SinglePart(block, [a[0]], [0])];
    default: return [new Part(block, [a[0], a[1], a[2]], [0, 1, 2])];
  }
}

/** Number of values an isopleth row of this block has. */
export const slotCount = (b) => ({ type_3: b.scales?.length, type_4: 4, type_6: 2, type_8: 1 }[b.type] ?? 3);
/** The scale behind each value: an Atom, or null for the contours of type 5. */
export function slotAtoms(b) {
  if (b.type === 'type_3') return b.scales;
  if (b.type === 'type_5') return [b.u, null, b.wd];
  return b.atoms.slice(0, slotCount(b));
}

const tagsOf = (atom) => (atom ? [...new Set([atom.params.tag, atom.params.dtag])].filter((t) => t && t !== 'none') : []);

export class Isopleths {
  /** rows: for every block an array of rows, each row one value per scale. */
  constructor(blocks, rows) {
    this.blocks = blocks;
    this.parts = [];
    blocks.forEach((b, i) => {
      for (const p of partsOf(b)) {
        p.start(rows[i] ?? []);
        p.keys = p.atoms.map((a) => (a && (b.refs?.includes(a) || a === b.pivot) ? [`#${i}.${a.key}`] : tagsOf(a)));
        this.parts.push(p);
      }
    });
    this.count = Math.max(0, ...this.parts.map((p) => p.lines.length));
    for (let n = 0; n < this.count; n += 1) this.solve(n);
  }
  solve(n) {
    const known = {};
    const parts = this.parts.filter((p) => p.lines[n]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const p of parts) {
        const line = p.lines[n];
        if (p.solve(line)) changed = true;
        line.pts.forEach((pt, i) => {
          if (pt && !pt.pending) for (const k of p.keys[i]) if (!known[k]) { known[k] = p.shared(i, pt); changed = true; }
          if (!pt && !line.failed) {
            const k = p.keys[i].find((q) => known[q]);
            if (k) { line.pts[i] = p.receive(i, known[k]); changed = true; }
          }
        });
      }
    }
  }
  /** Row n as solved points: result[block][slot] = {x, y, u} or null. */
  row(n) {
    const out = this.blocks.map((b) => new Array(slotCount(b)).fill(null));
    for (const p of this.parts) {
      const line = p.lines[n];
      if (line) p.slots.forEach((s, i) => { if (s !== null && line.pts[i] && !line.pts[i].pending) out[p.block.index][s] = line.pts[i]; });
    }
    return out;
  }
  complete(n) { return this.parts.every((p) => !p.lines[n] || p.lines[n].pts.every((q) => q && !q.pending)); }
  unsolved() {
    const bad = [];
    for (let n = 0; n < this.count; n += 1) if (!this.complete(n)) bad.push(n);
    return bad;
  }
  draw(canvas, styles, only = null) {
    for (const p of this.parts) {
      p.lines.forEach((line, n) => {
        if (only !== null && n !== only) return;
        canvas.tag = { isopleth: n };
        p.draw(makePen(canvas, styles[Math.min(n, styles.length - 1)] ?? {}), line);
      });
    }
    canvas.tag = null;
  }
}

const LINE_STYLES = [['dashdotted', linestyle.dashdotted], ['solid', linestyle.solid], ['dashed', linestyle.dashed], ['dotted', linestyle.dotted]];
function makePen(canvas, s) {
  let col = parseColor(s.color ?? 'black');
  if (s.color_rgb) col = rgb(...s.color_rgb);
  if (s.color_cmyk) col = cmyk(...s.color_cmyk);
  const name = String(s.linestyle ?? 'dashed').toLowerCase();
  const ls = LINE_STYLES.find(([k]) => name.includes(k))?.[1] ?? linestyle.dashed;
  const attrs = [col, ls, linewidth[s.linewidth] ?? (typeof s.linewidth === 'number' ? linewidth(s.linewidth) : linewidth.thick)];
  if (s.transparency !== undefined) attrs.push(pyxColor.transparency(s.transparency));
  const r = s.circle_size ?? 0.05;
  return {
    line: (a, b) => canvas.stroke(path.line(a.x, a.y, b.x, b.y), attrs),
    dot: (p) => {
      if (!(r > 0)) return;
      canvas.fill(path.circle(p.x, p.y, r), [rgb.white]);
      canvas.stroke(path.circle(p.x, p.y, r), [col]);
    },
  };
}
