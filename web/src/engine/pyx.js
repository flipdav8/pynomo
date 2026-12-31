// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// A stand-in for the parts of PyX that pynomo uses. A Canvas records drawing
// operations; src/render turns the record into SVG, PDF, EPS or PNG.
// All coordinates are in centimetres with y pointing up, as in PyX.

export class NomoError extends Error {
  constructor(message, where) {
    super(message);
    this.name = 'NomoError';
    this.where = where;
  }
}

class Attr {
  constructor(kind, value, name) {
    this.kind = kind;
    this.value = value;
    if (name) this.$name = name;
  }
}
const attr = (kind, value, name) => new Attr(kind, value, name);
export const isAttr = (a) => a instanceof Attr;

/* ---------- colours ---------- */
const clamp = (v) => Math.min(1, Math.max(0, Number(v)));
const colour = (space, args, name) => attr('color', { space, v: args.map(clamp) }, name);

export const rgb = Object.assign((r, g, b) => colour('rgb', [r, g, b]), {
  red: colour('rgb', [1, 0, 0], 'rgb.red'),
  green: colour('rgb', [0, 1, 0], 'rgb.green'),
  blue: colour('rgb', [0, 0, 1], 'rgb.blue'),
  white: colour('rgb', [1, 1, 1], 'rgb.white'),
  black: colour('rgb', [0, 0, 0], 'rgb.black'),
});
export const gray = Object.assign((g) => colour('gray', [g]), {
  black: colour('gray', [0], 'gray.black'),
  white: colour('gray', [1], 'gray.white'),
});
const hsb = (h, s, b) => {
  const f = (n) => {
    const k = (n + h * 6) % 6;
    return b - b * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return colour('rgb', [f(5), f(3), f(1)]);
};

export const CMYK_NAMES = {
  GreenYellow: [0.15, 0, 0.69, 0], Yellow: [0, 0, 1, 0], Goldenrod: [0, 0.1, 0.84, 0],
  Dandelion: [0, 0.29, 0.84, 0], Apricot: [0, 0.32, 0.52, 0], Peach: [0, 0.5, 0.7, 0],
  Melon: [0, 0.46, 0.5, 0], YellowOrange: [0, 0.42, 1, 0], Orange: [0, 0.61, 0.87, 0],
  BurntOrange: [0, 0.51, 1, 0], Bittersweet: [0, 0.75, 1, 0.24], RedOrange: [0, 0.77, 0.87, 0],
  Mahogany: [0, 0.85, 0.87, 0.35], Maroon: [0, 0.87, 0.68, 0.32], BrickRed: [0, 0.89, 0.94, 0.28],
  Red: [0, 1, 1, 0], OrangeRed: [0, 1, 0.5, 0], RubineRed: [0, 1, 0.13, 0],
  WildStrawberry: [0, 0.96, 0.39, 0], Salmon: [0, 0.53, 0.38, 0], CarnationPink: [0, 0.63, 0, 0],
  Magenta: [0, 1, 0, 0], VioletRed: [0, 0.81, 0, 0], Rhodamine: [0, 0.82, 0, 0],
  Mulberry: [0.34, 0.9, 0, 0.02], RedViolet: [0.07, 0.9, 0, 0.34], Fuchsia: [0.47, 0.91, 0, 0.08],
  Lavender: [0, 0.48, 0, 0], Thistle: [0.12, 0.59, 0, 0], Orchid: [0.32, 0.64, 0, 0],
  DarkOrchid: [0.4, 0.8, 0.2, 0], Purple: [0.45, 0.86, 0, 0], Plum: [0.5, 1, 0, 0],
  Violet: [0.79, 0.88, 0, 0], RoyalPurple: [0.75, 0.9, 0, 0], BlueViolet: [0.86, 0.91, 0, 0.04],
  Periwinkle: [0.57, 0.55, 0, 0], CadetBlue: [0.62, 0.57, 0.23, 0], CornflowerBlue: [0.65, 0.13, 0, 0],
  MidnightBlue: [0.98, 0.13, 0, 0.43], NavyBlue: [0.94, 0.54, 0, 0], RoyalBlue: [1, 0.5, 0, 0],
  Blue: [1, 1, 0, 0], Cerulean: [0.94, 0.11, 0, 0], Cyan: [1, 0, 0, 0], ProcessBlue: [0.96, 0, 0, 0],
  SkyBlue: [0.62, 0, 0.12, 0], Turquoise: [0.85, 0, 0.2, 0], TealBlue: [0.86, 0, 0.34, 0.02],
  Aquamarine: [0.82, 0, 0.3, 0], BlueGreen: [0.85, 0, 0.33, 0], Emerald: [1, 0, 0.5, 0],
  JungleGreen: [0.99, 0, 0.52, 0], SeaGreen: [0.69, 0, 0.5, 0], Green: [1, 0, 1, 0],
  ForestGreen: [0.91, 0, 0.88, 0.12], PineGreen: [0.92, 0, 0.59, 0.25], LimeGreen: [0.5, 0, 1, 0],
  YellowGreen: [0.44, 0, 0.74, 0], SpringGreen: [0.26, 0, 0.76, 0], OliveGreen: [0.64, 0, 0.95, 0.4],
  RawSienna: [0, 0.72, 1, 0.45], Sepia: [0, 0.83, 1, 0.7], Brown: [0, 0.81, 1, 0.6],
  Tan: [0.14, 0.42, 0.56, 0], Gray: [0, 0, 0, 0.5], Black: [0, 0, 0, 1], White: [0, 0, 0, 0],
};
export const cmyk = (c, m, y, k) => colour('cmyk', [c, m, y, k]);
for (const [n, v] of Object.entries(CMYK_NAMES)) cmyk[n] = colour('cmyk', v, `cmyk.${n}`);
Object.assign(cmyk, { Grey: cmyk.Gray, black: cmyk.Black, white: cmyk.White });

/** Colour name lookup used by isopleth_params (case does not matter). */
export function parseColor(name) {
  const key = String(name).toLowerCase();
  const hit = Object.keys(CMYK_NAMES).find((n) => n.toLowerCase() === key);
  return hit ? cmyk[hit] : cmyk.Black;
}

/** Colour value as [r, g, b] in 0..1, with the conversion PyX uses. */
export function toRgb({ space, v }) {
  if (space === 'rgb') return v;
  if (space === 'gray') return [v[0], v[0], v[0]];
  const [c, m, y, k] = v;
  return [c, m, y].map((q) => 1 - Math.min(1, q + k));
}
export const toCss = (c) => `rgb(${toRgb(c).map((q) => Math.round(q * 255)).join(',')})`;

/* ---------- strokes ---------- */
const LW = 0.02;
export const linewidth = (w) => attr('lw', Number(w));
Object.entries({
  THIN: 1 / 32, THIn: 1 / 16, THin: 1 / 8, Thin: 1 / 4, thin: 1 / 2, normal: 1,
  thick: 2, Thick: 4, THick: 8, THIck: 16, THICk: 32, THICK: 64,
}).forEach(([n, f]) => { linewidth[n] = attr('lw', LW * Math.sqrt(f), `linewidth.${n}`); });

const ls = (pattern, cap, name) => attr('dash', { pattern, cap }, `linestyle.${name}`);
export const linestyle = Object.assign((cap, dash) => attr('dash', { pattern: dash?.value?.pattern ?? [], cap: cap?.value ?? 'butt' }), {
  solid: ls([], 'butt', 'solid'),
  dashed: ls([2], 'butt', 'dashed'),
  dotted: ls([0, 2], 'round', 'dotted'),
  dashdotted: ls([0, 2, 2, 2], 'round', 'dashdotted'),
});
const enumOf = (kind, names, prefix) => Object.fromEntries(names.map((n) => [n, attr(kind, n, `${prefix}.${n}`)]));
export const linecap = enumOf('cap', ['butt', 'round', 'square'], 'linecap');
const linejoin = enumOf('join', ['miter', 'round', 'bevel'], 'linejoin');
const style = {
  linewidth, linestyle, linecap, linejoin,
  dash: (pattern = [], _offset = 0) => attr('dash', { pattern: [...pattern], cap: null }),
};

/* ---------- text ---------- */
export const TEXT_SIZES = {
  tiny: 5, scriptsize: 7, footnotesize: 8, small: 9, normalsize: 10,
  large: 12, Large: 14.4, LARGE: 17.28, huge: 20.74, Huge: 24.88,
};
const sizeList = ['normalsize', 'large', 'Large', 'LARGE', 'huge', 'Huge'];
const smallList = ['small', 'footnotesize', 'scriptsize', 'tiny'];
export const size = (s) => {
  if (typeof s === 'string') return size[s] ?? size.normalsize;
  const i = Math.trunc(s);
  return i < 0 ? size[smallList[Math.min(3, -i - 1)]] : size[sizeList[Math.min(5, i)]];
};
Object.keys(TEXT_SIZES).forEach((n) => { size[n] = attr('size', n, `size.${n}`); });
size.normal = size.normalsize;

const ha = (box, flush, name) => attr('halign', { box, flush }, `halign.${name}`);
export const halign = {
  left: ha(0, 0, 'left'), center: ha(0.5, 0.5, 'center'), right: ha(1, 1, 'right'),
  boxleft: ha(0, null, 'boxleft'), boxcenter: ha(0.5, null, 'boxcenter'), boxright: ha(1, null, 'boxright'),
  flushleft: ha(null, 0, 'flushleft'), flushcenter: ha(null, 0.5, 'flushcenter'), flushright: ha(null, 1, 'flushright'),
  raggedright: ha(null, 0, 'raggedright'), raggedcenter: ha(null, 0.5, 'raggedcenter'), raggedleft: ha(null, 1, 'raggedleft'),
};
export const valign = {
  top: attr('valign', 0, 'valign.top'), middle: attr('valign', 0.5, 'valign.middle'),
  bottom: attr('valign', 1, 'valign.bottom'), baseline: attr('valign', null, 'valign.baseline'),
};
export const parbox = (w) => attr('width', Number(w));
const vshift = {
  mathaxis: attr('vshift', 0.25, 'vshift.mathaxis'), topzero: attr('vshift', 0.644, 'vshift.topzero'),
  middlezero: attr('vshift', 0.322, 'vshift.middlezero'), bottomzero: attr('vshift', 0, 'vshift.bottomzero'),
};
const text = {
  size, halign, valign, parbox, vshift,
  mathmode: attr('mathmode', true, 'mathmode'),
  LatexRunner: 'LatexRunner', TexRunner: 'TexRunner',
  set: () => null, preamble: () => null, reset: () => null,
};

/* ---------- transformations: [a, b, c, d, e, f], x' = a x + c y + e ---------- */
export const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const rad = Math.PI / 180;
const about = (m, x, y) => (x || y ? mul(mul([1, 0, 0, 1, x, y], m), [1, 0, 0, 1, -x, -y]) : m);
export const rotate = (deg, x = 0, y = 0) => {
  const c = Math.cos(deg * rad), s = Math.sin(deg * rad);
  return attr('trafo', about([c, s, -s, c, 0, 0], x, y));
};
const trafo = {
  rotate,
  scale: (sx, sy = sx, x = 0, y = 0) => attr('trafo', about([sx, 0, 0, sy ?? sx, 0, 0], x, y)),
  translate: (x, y) => attr('trafo', [1, 0, 0, 1, x, y]),
  mirror: (deg = 0) => {
    const c = Math.cos(2 * deg * rad), s = Math.sin(2 * deg * rad);
    return attr('trafo', [c, s, s, -c, 0, 0]);
  },
};

/* ---------- paths ---------- */
const K = 0.5522847498307936;
export class Path {
  constructor(items = []) { this.items = items; }
  append(p) { this.items.push(...(p instanceof Path ? p.items : p)); return this; }
  M(x, y) { this.items.push(['M', x, y]); return this; }
  L(x, y) { this.items.push(['L', x, y]); return this; }
  transformed(m) {
    const t = m.kind ? m.value : m;
    return new Path(this.items.map(([op, ...a]) => {
      const out = [op];
      for (let i = 0; i < a.length; i += 2) {
        out.push(t[0] * a[i] + t[2] * a[i + 1] + t[4], t[1] * a[i] + t[3] * a[i + 1] + t[5]);
      }
      return out;
    }));
  }
}
const item = (...a) => new Path([a]);
const arcItems = (cx, cy, r, a1, a2, first) => {
  const out = [];
  const n = Math.max(1, Math.ceil(Math.abs(a2 - a1) / 45 - 1e-9));
  const d = ((a2 - a1) / n) * rad;
  const k = (4 / 3) * Math.tan(d / 4) * r;
  let t = a1 * rad;
  out.push([first ? 'M' : 'L', cx + r * Math.cos(t), cy + r * Math.sin(t)]);
  for (let i = 0; i < n; i += 1, t += d) {
    const u = t + d;
    out.push(['C', cx + r * Math.cos(t) - k * Math.sin(t), cy + r * Math.sin(t) + k * Math.cos(t),
      cx + r * Math.cos(u) + k * Math.sin(u), cy + r * Math.sin(u) - k * Math.cos(u),
      cx + r * Math.cos(u), cy + r * Math.sin(u)]);
  }
  return out;
};
export const path = {
  path: (...items) => new Path(items.flatMap((p) => p.items)),
  moveto: (x, y) => item('M', x, y),
  lineto: (x, y) => item('L', x, y),
  rlineto: (x, y) => item('l', x, y),
  curveto: (...a) => item('C', ...a),
  closepath: () => item('Z'),
  line: (x1, y1, x2, y2) => new Path([['M', x1, y1], ['L', x2, y2]]),
  curve: (x0, y0, ...a) => new Path([['M', x0, y0], ['C', ...a]]),
  rect: (x, y, w, h) => new Path([['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]),
  circle: (x, y, r) => {
    const k = K * r;
    const p = new Path([['M', x + r, y], ['C', x + r, y + k, x + k, y + r, x, y + r],
      ['C', x - k, y + r, x - r, y + k, x - r, y], ['C', x - r, y - k, x - k, y - r, x, y - r],
      ['C', x + k, y - r, x + r, y - k, x + r, y], ['Z']]);
    p.circle = [x, y, r];
    return p;
  },
  arc: (x, y, r, a1, a2) => new Path(arcItems(x, y, r, a1, a2 < a1 ? a2 + 360 * Math.ceil((a1 - a2) / 360) : a2, true)),
  arcn: (x, y, r, a1, a2) => new Path(arcItems(x, y, r, a1, a2 > a1 ? a2 - 360 * Math.ceil((a2 - a1) / 360) : a2, true)),
};

/* ---------- decorators ---------- */
const mkArrow = (reversed, base) => {
  const f = (attrs = [], opts = {}) => attr('arrow', { attrs: attrs ?? [], size: 0.15, angle: 45, constriction: 0.8, reversed, ...base, ...opts });
  f.$kwargs = ['attrs'];
  return f;
};
const arrowFamily = (reversed) => {
  const f = mkArrow(reversed, {});
  const b = (6 / 72) * 2.54;
  Object.entries({ SMALL: 1 / 64, SMALl: 1 / 32, SMAll: 1 / 16, SMall: 1 / 8, Small: 1 / 4, small: 1 / 2, normal: 1, large: 2, Large: 4, LArge: 8, LARge: 16, LARGe: 32, LARGE: 64 })
    .forEach(([n, q]) => { f[n] = attr('arrow', { attrs: [], size: b * Math.sqrt(q), angle: 45, constriction: 0.8, reversed }, `${reversed ? 'b' : 'e'}arrow.${n}`); });
  return f;
};
const wrap = (kind) => {
  const f = (attrs = []) => attr(kind, attrs ?? []);
  Object.assign(f, { kind, value: [] });
  return f;
};
export const deco = { earrow: arrowFamily(false), barrow: arrowFamily(true), stroked: wrap('stroked'), filled: wrap('filled') };

/** Collects a PyX attribute list into one plain object. */
export function collect(attrs) {
  const o = {};
  for (const a of attrs ?? []) {
    if (!a) continue;
    switch (a.kind) {
      case 'color': o.color = a.value; break;
      case 'lw': o.lw = a.value; break;
      case 'dash': o.dash = a.value.pattern; if (a.value.cap) o.cap = a.value.cap; break;
      case 'cap': o.cap = a.value; break;
      case 'join': o.join = a.value; break;
      case 'size': o.size = a.value; break;
      case 'halign':
        if (a.value.box != null) o.halign = a.value.box;
        if (a.value.flush != null) o.flush = a.value.flush;
        break;
      case 'valign': o.valign = a.value; break;
      case 'vshift': o.vshift = a.value; break;
      case 'width': o.width = a.value; break;
      case 'mathmode': o.mathmode = true; break;
      case 'opacity': o.opacity = 1 - a.value; break;
      case 'trafo': o.trafo = o.trafo ? mul(a.value, o.trafo) : a.value; break;
      case 'arrow': (o.arrows ??= []).push(a.value); break;
      case 'filled': o.fill = collect(a.value).color ?? 'same'; break;
      case 'stroked': o.stroked = collect(a.value); break;
      default: break;
    }
  }
  return o;
}

/** Splits a stroked line with arrows into the shortened line and the arrow heads. */
function arrowHead(p, spec, o, out) {
  const pts = p.items.filter((i) => i[0] !== 'Z').map((i) => i.slice(-2));
  if (pts.length < 2) return p;
  const [tip, from] = spec.reversed ? [pts[0], pts[1]] : [pts.at(-1), pts.at(-2)];
  const len = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1;
  const ux = (from[0] - tip[0]) / len, uy = (from[1] - tip[1]) / len;
  const half = (spec.angle / 2) * rad;
  const c = spec.size * (spec.constriction ?? 1) * Math.cos(half);
  const wing = (s) => {
    const ca = Math.cos(s * half), sa = Math.sin(s * half);
    return [tip[0] + spec.size * (ux * ca - uy * sa), tip[1] + spec.size * (ux * sa + uy * ca)];
  };
  const back = [tip[0] + c * ux, tip[1] + c * uy];
  const head = new Path([['M', ...wing(1)], ['L', ...tip], ['L', ...wing(-1)], ['L', ...back], ['Z']]);
  const h = collect(spec.attrs);
  out.push({ op: 'fill', path: head, color: h.fill && h.fill !== 'same' ? h.fill : h.color ?? o.color });
  const items = p.items.map((i) => i.slice());
  const cut = spec.reversed ? items[0] : items.at(-1);
  cut.splice(-2, 2, ...back);
  return new Path(items);
}

/* ---------- canvas ---------- */
export class Canvas {
  constructor() {
    this.ops = [];
    this.tag = null; // set by the engine so the editor knows what was drawn
  }
  push(op) {
    if (this.tag) op.tag = this.tag;
    this.ops.push(op);
  }
  stroke(p, attrs = []) {
    const o = collect(attrs);
    const heads = [];
    let line = p;
    for (const a of o.arrows ?? []) line = arrowHead(line, a, o, heads);
    if (o.fill) this.push({ op: 'fill', path: p, color: o.fill === 'same' ? o.color : o.fill, opacity: o.opacity });
    if (o.trafo) line = line.transformed(o.trafo);
    const { arrows, fill, stroked, trafo: _t, ...rest } = o;
    this.push({ op: 'stroke', path: line, ...rest, arrow: arrows?.[0].size });
    heads.forEach((h) => this.push(h));
  }
  fill(p, attrs = []) {
    const o = collect(attrs);
    this.push({ op: 'fill', path: o.trafo ? p.transformed(o.trafo) : p, color: o.color, opacity: o.opacity });
  }
  draw(p, attrs = []) {
    const o = collect(attrs);
    if (o.stroked) this.stroke(p, attrs);
    else if (o.fill) this.fill(p, [...attrs]);
    else this.stroke(p, attrs);
  }
  text(x, y, str, attrs = []) {
    const { trafo: t, ...o } = collect(attrs);
    this.push({ op: 'text', x, y, s: String(str ?? ''), ...o, ...(t ? { trafo: t } : {}) });
  }
  insert(canvas, attrs = []) {
    const { trafo: t } = collect(attrs);
    for (const op of canvas.ops) {
      if (!t) { this.push({ ...op }); continue; }
      if (op.path) this.push({ ...op, path: op.path.transformed(t) });
      else {
        const lin = [t[0], t[1], t[2], t[3], 0, 0];
        this.push({
          ...op, x: t[0] * op.x + t[2] * op.y + t[4], y: t[1] * op.x + t[3] * op.y + t[5],
          trafo: op.trafo ? mul(lin, op.trafo) : lin,
        });
      }
    }
  }
}

export const color = {
  rgb, cmyk, gray, grey: gray, hsb,
  transparency: (t) => attr('opacity', Number(t)),
};
const unit = { set: () => null, t_pt: 2.54 / 72, w_pt: 2.54 / 72, t_cm: 1, u_cm: 1, v_cm: 1, w_cm: 1, x_pt: 2.54 / 72, u_pt: 2.54 / 72, v_pt: 2.54 / 72 };
export const pyx = {
  color, style, text, trafo, path, deco, unit,
  canvas: { canvas: () => new Canvas() },
};
