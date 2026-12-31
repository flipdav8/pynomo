// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// Turns the drawing record into outlines that every output format can draw.
import { setText, textMatrix } from './tex.js';

const BLACK = { space: 'gray', v: [0] };
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** One drawing operation as { kind, items, matrix, color, lw, dash, cap, ... } with its bounding box in cm. */
export function shape(op) {
  const color = op.color ?? BLACK, opacity = op.opacity ?? 1;
  if (op.op === 'text') {
    if (!op.s.trim()) return null;
    const t = setText(op), m = textMatrix(op);
    const [x0, y0, x1, y1] = t.box;
    const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => apply(m, ...p));
    return { kind: 'text', items: t.items, raw: t.raw, m, color, opacity, tag: op.tag, corners: c, box: extent(c), label: op.s };
  }
  const { items } = op.path;
  const pts = [];
  for (const it of items) for (let i = 1; i < it.length; i += 2) pts.push([it[i], it[i + 1]]);
  if (!pts.length) return null;
  const box = extent(pts);
  if (op.op === 'fill') return { kind: 'fill', items, color, opacity, tag: op.tag, box };
  const lw = op.lw ?? 0.02, h = lw / 2;
  return {
    kind: 'stroke', items, color, opacity, tag: op.tag, lw, dash: (op.dash ?? []).map((d) => (d * 2.54 * lw) / 72 / 0.02), cap: op.cap ?? 'butt', join: op.join ?? 'miter',
    box: [box[0] - h, box[1] - h, box[2] + h, box[3] + h],
  };
}
function extent(pts) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pts) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
  return b;
}
export const union = (boxes) => boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity]);

export function scene(ops) {
  const shapes = ops.map(shape).filter((s) => s && s.box.every(Number.isFinite));
  return { shapes, box: shapes.length ? union(shapes.map((s) => s.box)) : [0, 0, 1, 1] };
}

/** Consecutive strokes that look the same share one path, which keeps files small. */
export function merged(shapes) {
  const out = [];
  let prev = null, key = null;
  for (const s of shapes) {
    const k = s.kind === 'stroke' && s.opacity === 1 && !s.dash.length ? `${s.color.space}${s.color.v}|${s.lw}|${s.cap}|${s.join}` : null;
    if (k && k === key) { prev.items = prev.items.concat(s.items); continue; }
    prev = k ? { ...s } : s;
    key = k;
    out.push(prev);
  }
  return out;
}

export const PAPERS = { A5: [14.8, 21], A4: [21, 29.7], A3: [29.7, 42], A2: [42, 59.4], Letter: [21.59, 27.94], Legal: [21.59, 35.56], Tabloid: [27.94, 43.18] };
/**
 * Page size and placement: { w, h, m, scale } in cm. `paper` is "drawing" (page
 * fits the drawing) or a key of PAPERS; the longer side follows the drawing.
 */
export function pageFor(box, { paper = 'drawing', margin = 0.2, fit = false } = {}) {
  const w = box[2] - box[0], h = box[3] - box[1];
  if (!PAPERS[paper]) return { w: w + 2 * margin, h: h + 2 * margin, m: [1, 0, 0, 1, margin - box[0], margin - box[1]], scale: 1, fits: true };
  const [a, b] = PAPERS[paper];
  const [pw, ph] = w > h ? [b, a] : [a, b];
  const edge = 0.7;
  const most = Math.min((pw - 2 * edge) / w, (ph - 2 * edge) / h);
  const k = fit ? most : 1;
  return { w: pw, h: ph, m: [k, 0, 0, k, (pw - k * (box[0] + box[2])) / 2, (ph - k * (box[1] + box[3])) / 2], scale: k, fits: w <= pw && h <= ph };
}
