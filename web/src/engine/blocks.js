// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Port of pynomo/nomo_wrapper.py and nomo_axis_func.py: atoms (scales), the
// ten block types, alignment of blocks and transformation to the paper.
import { Path, path, rgb, linewidth, linestyle, NomoError } from './pyx.js';
import { IDENTITY, matMul, applyX, applyY, fourPointTransform, solveLinear, sampleCurve, finite, fmin } from './numeric.js';
import { Axis, manualPairs } from './axis.js';
import { drawGrid, endLabel, GRID_DEFAULTS } from './grid.js';
import { GridBox } from './gridbox.js';
import { pyFormat } from './format.js';
import { findLinearTicks, findLogTicks, findLinearTicksSmart, findTickDirections, makeDistance } from './ticks.js';

const id = (u) => u;

export const ATOM_DEFAULTS = {
  ID: 'none', tag: 'none', dtag: 'none', u_min: 0.1, u_max: 1, F: id, G: id,
  title: '', title_x_shift: 0, title_y_shift: 0.25, scale_type: 'linear', tick_levels: 4, tick_text_levels: 3,
  tick_side: 'right', reference: false, grid: false, reference_padding: 0.2, manual_axis_data: {},
  title_distance_center: 0.5, title_opposite_tick: true, align_func: id, align_x_offset: 0, align_y_offset: 0,
  base_start: null, base_stop: null, scale_max: null, extra_params: [], tick_distance_smart: 0.05,
  full_angle: false, extra_angle: 0, turn_relative: false,
};
const GRID_ATOM_DEFAULTS = {
  ...GRID_DEFAULTS, ID: 'none', tag: 'none', dtag: 'none', title: '', reference: false, grid: true, extra_params: [],
  align_func: id, align_x_offset: 0, align_y_offset: 0,
  u_values: [0, 0.25, 0.5, 0.75, 1], v_values: [0, 0.25, 0.5, 0.75, 1],
};

const merge = (base, over) => {
  const o = { ...base };
  for (const k in over) if (over[k] !== undefined) o[k] = over[k];
  return o;
};

/** One scale: position functions plus the transformation of its block. */
export class Atom {
  constructor(params, key, block) {
    this.params = merge(ATOM_DEFAULTS, params);
    this.key = key;
    this.block = block;
    this.m = IDENTITY;
    this.f = this.params.F;
    this.g = this.params.G;
    this.giveX = (u) => applyX(this.m, this.f(u), this.g(u));
    this.giveY = (u) => applyY(this.m, this.f(u), this.g(u));
  }
  get isRef() { return this.params.reference === true; }
  get range() { return this.isRef ? this.refRange : [this.params.u_min, this.params.u_max]; }
  setReference(lo, hi) {
    const pad = (hi - lo) * this.params.reference_padding;
    this.g = id;
    this.refRange = [lo - pad, hi + pad];
  }
  outlines() {
    const p = this.params;
    const [a, b] = this.range;
    return [[this.giveX, this.giveY, a, b], ...(this.isRef ? [] : p.extra_params.map((e) => [this.giveX, this.giveY, e.u_min ?? a, e.u_max ?? b]))];
  }
  /** Points used to intersect the scale with an isopleth. */
  samples() {
    this.points ??= sampleCurve(this.giveX, this.giveY, ...this.range, 1000);
    return this.points;
  }
  draw(canvas) {
    const p = this.params;
    const base = { f: this.giveX, g: this.giveY, canvas };
    canvas.tag = { block: this.block.index, axis: this.key };
    if (this.isRef) {
      this.axis = new Axis({
        ...base, start: this.refRange[0], stop: this.refRange[1], title: p.title, type: 'linear', side: p.tick_side,
        tickLevels: 0, textLevels: 0, titleXShift: p.title_x_shift, titleYShift: p.title_y_shift, appear: p,
      });
    } else {
      const one = (q, title, base0, base1, extra) => {
        canvas.tag = { block: this.block.index, axis: this.key, ...(extra === undefined ? {} : { extra }) };
        return new Axis({
          ...base, start: q.u_min, stop: q.u_max, title, type: q.scale_type, side: q.tick_side,
          tickLevels: q.tick_levels, textLevels: q.tick_text_levels, manual: q.manual_axis_data,
          titleXShift: q.title_x_shift, titleYShift: q.title_y_shift, appear: q, base0, base1,
        });
      };
      const base0 = p.base_start ?? p.u_min, base1 = p.base_stop ?? p.u_max;
      this.axis = one(p, p.title, base0, base1);
      p.extra_params.forEach((e, i) => {
        const q = merge(p, e);
        one(q, '', q.base_start ?? base0, q.base_stop ?? base1, i);
      });
    }
    canvas.tag = null;
  }
}

/** A two-variable grid (type 9 only). */
export class GridAtom extends Atom {
  constructor(params, key, block) {
    const p = merge(GRID_ATOM_DEFAULTS, params);
    super({ ...p, u_min: p.u_start, u_max: p.u_stop }, key, block);
    this.f2 = p.F_grid;
    this.g2 = p.G_grid;
    this.f = (u) => this.f2(u, p.v_start);
    this.g = (u) => this.g2(u, p.v_start);
    this.gridX = (u, v) => applyX(this.m, this.f2(u, v), this.g2(u, v));
    this.gridY = (u, v) => applyY(this.m, this.f2(u, v), this.g2(u, v));
  }
  outlines() { return gridOutline(this.params, this.gridX, this.gridY); }
  draw(canvas) {
    canvas.tag = { block: this.block.index, axis: this.key };
    const { extra_params: extra, ...own } = this.params;
    for (const e of extra) drawGrid(this.gridX, this.gridY, canvas, merge(own, e));
    drawGrid(this.gridX, this.gridY, canvas, own);
    canvas.tag = null;
  }
}
const gridOutline = ({ u_start: u0, u_stop: u1, v_start: v0, v_stop: v1 }, f, g) => [
  [(u) => f(u, v0), (u) => g(u, v0), u0, u1], [(u) => f(u, v1), (u) => g(u, v1), u0, u1],
  [(v) => f(u0, v), (v) => g(u0, v), v0, v1], [(v) => f(u1, v), (v) => g(u1, v), v0, v1],
];

function limits(f, start, stop) {
  let lo = Infinity, hi = -Infinity;
  for (const { x } of sampleCurve(f, () => 0, start, stop)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  return [lo, hi];
}

/* ---------- blocks ---------- */
class Block {
  constructor(params, index) {
    this.p = params;
    this.index = index;
    this.type = params.block_type;
    this.where = `block_params[${index}]`;
    this.mx = params.mirror_x === true ? -1 : 1;
    this.my = params.mirror_y === true ? -1 : 1;
    this.width = params.width ?? 10;
    this.height = params.height ?? 10;
    this.atoms = [];
    this.m = IDENTITY;
    this.overall = IDENTITY;
    this.aligned = false;
    if (this.width === 0 || this.height === 0) throw new NomoError('Block width and height cannot be zero.', this.where);
  }
  /** Parameters of a scale with its functions wrapped in checks. */
  axisParams(key, fns = ['function'], label = `${key}_params`) {
    const src = key === null ? null : this.p[label];
    return this.prepare(src, label, fns);
  }
  prepare(src, label, fns) {
    const where = `${this.where}.${label}`;
    if (!src) throw new NomoError(`Block ${this.index + 1} (${this.type}) needs "${label}".`, where);
    const p = { ...src };
    for (const name of fns) {
      const fn = src[name];
      if (typeof fn !== 'function') throw new NomoError(`"${name}" is missing. Give a function such as lambda u: u.`, `${where}.${name}`);
      const at = `${where}.${name}`;
      p[name] = (u, v) => {
        const r = v === undefined ? fn(u) : fn(u, v);
        return typeof r === 'number' && Number.isFinite(r) ? r : finite(r, v === undefined ? u : `(${u}, ${v})`, at);
      };
    }
    if (!p.grid) {
      for (const k of ['u_min', 'u_max']) if (typeof p[k] !== 'number' || !Number.isFinite(p[k])) throw new NomoError(`"${k}" must be a number.`, `${where}.${k}`);
      if (p.u_min === p.u_max) throw new NomoError('The start and end of a scale must differ.', `${where}.u_min`);
    }
    return p;
  }
  add(params, key) {
    const a = params.grid === true ? new GridAtom(params, key, this) : new Atom(params, key, this);
    this.atoms.push(a);
    return a;
  }
  /** Pivot scales take their length from the other scales. */
  setReferences(sources = this.atoms.filter((a) => !(a instanceof GridAtom))) {
    if (!this.atoms.some((a) => a.isRef)) return;
    let lo = Infinity, hi = -Infinity;
    for (const a of sources) {
      const [l, h] = limits(a.g, a.params.u_min, a.params.u_max);
      lo = Math.min(lo, l);
      hi = Math.max(hi, h);
    }
    for (const a of this.atoms) if (a.isRef) a.setReference(lo, hi);
  }
  transform(m) { this.m = matMul(m, this.m); this.apply(); }
  setOverall(m) { this.overall = m; this.apply(); }
  apply() {
    this.total = matMul(this.overall, this.m);
    for (const a of this.atoms) { a.m = this.total; a.points = null; }
  }
  X(x, y) { return applyX(this.total, x, y); }
  Y(x, y) { return applyY(this.total, x, y); }
  draw(canvas) { for (const a of this.atoms) a.draw(canvas); }
}

const spread = (fn, p, where) => {
  const a = fn(p.u_min), b = fn(p.u_max);
  if (a === b) throw new NomoError('The function has the same value at both ends of the scale.', where);
  return { min: Math.min(a, b), max: Math.max(a, b), len: Math.abs(a - b) };
};

/** F1 + F2 + F3 = 0 */
class Type1 extends Block {
  build() {
    const { mx, my, width, height } = this;
    const p = this.p.proportion ?? 1;
    const [P1, P2, P3] = ['f1', 'f2', 'f3'].map((k) => this.axisParams(k));
    const g1 = (u) => P1.function(u) * my, g2 = (u) => -0.5 * P2.function(u) * my, g3 = (u) => P3.function(u) * my;
    const [l1, h1] = limits(g1, P1.u_min, P1.u_max), [l2, h2] = limits(g2, P2.u_min, P2.u_max), [l3, h3] = limits(g3, P3.u_min, P3.u_max);
    // shift the scales so that their middles line up
    const d1 = (h1 + l1) / 2 - (h2 + l2) / 2, d3 = (h3 + l3) / 2 - (h2 + l2) / 2;
    const s1 = -d1 + (d1 + d3) / 2, s3 = -d3 + (d1 + d3) / 2;
    const tops = [p * h1, (p / (1 + p)) * h2, h3];
    const span = Math.max(...tops) - Math.min(...tops);
    const m3 = height / (span || Math.max(h1 - l1, h2 - l2, h3 - l3) || 1), m1 = p * m3;
    const x1 = (p * width) / (1 + p), x3 = width / (1 + p);
    this.add({ ...P1, F: () => -mx * x1, G: (u) => (g1(u) + s1) * m1 }, 'f1');
    this.add({ ...P2, F: () => 0, G: (u) => (g2(u) * 2 * (m1 * m3)) / (m1 + m3) }, 'f2');
    this.add({ ...P3, F: () => mx * x3, G: (u) => (g3(u) + s3) * m3 }, 'f3');
    this.setReferences();
  }
}

/** F1 = F2 * F3 */
class Type2 extends Block {
  build() {
    const { mx, my, width: W, height: H } = this;
    const [P1, P2, P3] = ['f1', 'f2', 'f3'].map((k) => this.axisParams(k));
    const r1 = spread(P1.function, P1, `${this.where}.f1_params.function`), r3 = spread(P3.function, P3, `${this.where}.f3_params.function`);
    const m1 = H / r1.len, m3 = H / r3.len;
    const off = m1 * r1.min - (H - m3 * r3.max);
    const x = (u) => W - (m3 / (m1 * P2.function(u) + m3)) * W;
    this.add({ ...P1, F: () => 0, G: (u) => P1.function(u) * m1 * my }, 'f1');
    this.add({ ...P2, F: (u) => x(u) * mx, G: (u) => (H - (m3 / (m1 * P2.function(u) + m3)) * H + (x(u) / W) * off) * my }, 'f2');
    this.add({ ...P3, F: () => W * mx, G: (u) => (H - P3.function(u) * m3 + off) * my }, 'f3');
    this.setReferences();
  }
}

/** F1 + F2 + ... + FN = 0 */
class Type3 extends Block {
  build() {
    const { mx, my, width } = this;
    const list = this.p.f_params;
    if (!Array.isArray(list) || list.length < 3) throw new NomoError('A type 3 block needs at least three scales in "f_params".', `${this.where}.f_params`);
    const P = list.map((q, i) => this.prepare(q, `f_params[${i}]`, ['function']));
    const N = P.length;
    this.N = N;
    const sign = (i) => (i % 2 ? -1 : 1); // i counts from 0
    const unit = (i) => sign(i) * 0.5 * my;
    // shifts that centre the scales
    const means = P.map((q, i) => ((q.function(q.u_min) + q.function(q.u_max)) / 2) * unit(i) * (i === 0 || i === N - 1 ? 2 : 1));
    const mean = means.reduce((a, b) => a + b, 0) / N;
    const shifts = means.map((m, i) => ((m - mean) / unit(i)) * (i === 0 || i === N - 1 ? 0.5 : 1));
    const corr = shifts.reduce((a, b) => a + b, 0) / (N - 1);
    const shift = shifts.map((s, i) => -(s - corr / (i === 0 || i === N - 1 ? 2 : 1)));
    const xMax = 2 * N - 4;
    const xs = P.map((_, i) => (i === 0 ? 0 : i === 1 ? 1 : i === N - 1 ? xMax : i === N - 2 ? xMax - 1 : 2 * i - 1));
    P.forEach((q, i) => this.add({
      ...q, F: () => xs[i] * mx, G: (u) => (i === 0 || i === N - 1 ? sign(i) : sign(i) * 0.5) * (q.function(u) + shift[i]) * my,
    }, `f[${i}]`));
    this.scales = this.atoms.slice();
    const col = this.p.reference_color ?? rgb.black;
    const titles = this.p.reference_titles ?? [];
    this.refs = [];
    for (let i = 0; i < N - 3; i += 1) {
      const x = 2 * (i + 1);
      this.refs.push(this.add({
        u_min: 0, u_max: 1, reference: true, reference_padding: this.p.reference_padding ?? 0.2,
        F: () => x * mx, G: id, title: titles[i] ?? `R$_${i + 1}$`, title_color: col, text_color: col, axis_color: col,
      }, `ref[${i}]`));
    }
    this.setReferences(this.scales);
    this.transform(fitToPaper(outlinesOf([this]), width, this.height));
  }
}

/** F1 / F2 = F3 / F4 */
class Type4 extends Block {
  build() {
    const { mx, my, width: W, height: H } = this;
    const P = ['f1', 'f2', 'f3', 'f4'].map((k) => this.axisParams(k));
    const pad = this.p.padding ?? 0.9;
    const max = P.map((q, i) => {
      const [, h] = limits(q.function, q.u_min, q.u_max);
      if (!(Math.abs(h) > 0)) throw new NomoError('The largest value of the function cannot be zero in a type 4 block.', `${this.where}.f${i + 1}_params.function`);
      return h;
    });
    let m1 = (H / max[0]) * pad, m2 = (H / max[1]) * pad, m3 = (W / max[2]) * pad, m4 = (W / max[3]) * pad;
    if ((this.p.float_axis ?? 'F1 or F2') === 'F1 or F2') {
      if (m1 / m2 > m3 / m4) m1 = (m3 / m4) * m2;
      if (m1 / m2 <= m3 / m4) m2 = (m4 / m3) * m1;
    } else {
      if (m3 / m4 > m1 / m2) m3 = (m1 / m2) * m4;
      if (m3 / m4 <= m1 / m2) m4 = (m2 / m1) * m3;
    }
    this.add({ ...P[0], F: () => 0, G: (u) => m1 * P[0].function(u) * my }, 'f1');
    this.add({ ...P[1], F: () => W * mx, G: (u) => (H - m2 * P[1].function(u)) * my }, 'f2');
    this.add({ ...P[2], F: (u) => m3 * P[2].function(u) * mx, G: () => 0 }, 'f3');
    this.add({ ...P[3], F: (u) => (W - m4 * P[3].function(u)) * mx, G: () => H * my }, 'f4');
    this.pivot = this.add({
      u_min: 0, u_max: 1, F: (u) => u * W * mx, G: (u) => u * H * my, title: '',
      tick_levels: 0, tick_text_levels: 0, axis_color: this.p.reference_color ?? rgb.black,
    }, 'pivot');
  }
}

/** Contours: v_func(x, v) = u_func(u) */
class Type5 extends Block {
  build() {
    this.box = new GridBox({ horizontal_guides: false, v_tick_side: 'left', ...this.p }, this.where);
    this.u = this.add(this.box.u, 'u');
    this.w = this.add(this.box.w, 'w');
    this.wd = this.add(this.box.wd, 'wd');
    if (this.box.params.allow_additional_v_scale) this.v = this.add(this.box.v, 'v');
    this.setReferences();
  }
  draw(canvas) {
    const { box } = this;
    const p = box.params;
    const T = ([x, y]) => [this.X(x, y), this.Y(x, y)];
    const poly = (lines) => {
      const out = new Path();
      for (const l of lines) l.forEach((q, i) => (i ? out.L(...T(q)) : out.M(...T(q))));
      return out;
    };
    canvas.tag = { block: this.index, axis: 'box' };
    const guides = (n, at, col) => {
      const lines = Array.from({ length: n }, (_, i) => at(n > 1 ? i / (n - 1) : 0));
      canvas.stroke(poly(lines), [linewidth.normal, linestyle.dotted, col]);
    };
    const mix = (a, b, t) => a + (b - a) * t;
    if (p.horizontal_guides) guides(p.horizontal_guide_nr, (t) => { const y = mix(box.top, box.bottom, t); return [[box.left, y], [box.right, y]]; }, p.u_axis_color);
    if (p.vertical_guides) guides(p.vertical_guide_nr, (t) => { const x = mix(box.left, box.right, t); return [[x, box.top], [x, box.bottom]]; }, p.wd_axis_color);
    canvas.stroke(poly([[[box.left, box.top], [box.right, box.top], [box.right, box.bottom], [box.left, box.bottom], [box.left, box.top]]]), []);
    if (this.u.params.tick_side == null) {
      const right = T(box.uLines[0][2])[0] - T(box.uLines[0][0])[0] > 0;
      this.u.params.tick_side = p.u_scale_opposite && right ? 'right' : 'left';
    }
    const manual = p.v_manual_axis_data ? new Map(manualPairs(p.v_manual_axis_data)) : null;
    const middle = Math.max(1, Math.floor(box.vLines.length / 2));
    box.vLines.forEach((line, i) => {
      if (p.allow_additional_v_scale) return;
      const value = p.v_values[i];
      const def = manual ? manual.get(value) ?? '' : pyFormat(p.v_text_format, value);
      const [title, ex] = Array.isArray(def) ? [def[0], def[1] ?? {}] : [def, {}];
      const y0 = line[0][1], y1 = line.at(-1)[1];
      const atStart = (y0 > y1 && this.p.mirror_y !== true) || (y0 < y1 && this.p.mirror_y === true);
      const [x, y] = T(atStart ? line[0] : line.at(-1)), [xn, yn] = T(atStart ? line[2] ?? line[1] : line.at(-2));
      const e = endLabel(xn - x, yn - y);
      const name = i === middle || box.vLines.length === 1 ? p.v_title : '';
      const xt = x - p.v_text_distance * e.dx + (ex.x_corr ?? 0), yt = y - p.v_text_distance * e.dy + (ex.y_corr ?? 0);
      canvas.text(xt, yt, e.right ? `${name} ${title}` : `${title} ${name}`, [...e.attrs, p.v_text_color]);
      if (ex.draw_line) canvas.stroke(path.line(x, y, xt, yt), [linewidth.normal, p.v_axis_color]);
    });
    canvas.stroke(poly(box.uLines), [linewidth.normal, p.u_axis_color]);
    canvas.stroke(poly(box.vLines), [linewidth.normal, p.v_axis_color]);
    super.draw(canvas);
  }
}

/** Ladder between two scales of the same variable. */
class Type6 extends Block {
  build() {
    const { mx, my, width, height, p } = this;
    const P1 = this.axisParams('f1'), P2 = this.axisParams('f2');
    const [l1, h1] = limits(P1.function, P1.u_min, P1.u_max), [l2, h2] = limits(P2.function, P2.u_min, P2.u_max);
    const g1 = (u) => (P1.function(u) - l1) / (h1 - l1 || 1), g2 = (u) => (P2.function(u) - l2) / (h2 - l2 || 1);
    if ((p.type ?? 'parallel') === 'orthogonal') {
      const xe = p.x_empty ?? 0.2, ye = p.y_empty ?? 0.2;
      this.add({ ...P1, F: () => 0, G: (u) => ((g1(u) * height) / (1 + ye) + height * ye) * my }, 'f1');
      // pynomo uses y_empty for both directions, which makes no difference while the two are equal
      this.add({ ...P2, F: (u) => ((g2(u) * width) / (1 + xe) + width * xe) * mx, G: () => 0 }, 'f2');
    } else {
      this.add({ ...P1, F: () => 0, G: (u) => g1(u) * height * my }, 'f1');
      this.add({ ...P2, F: () => width * mx, G: (u) => g2(u) * height * my }, 'f2');
    }
    this.setReferences();
  }
  draw(canvas) {
    super.draw(canvas);
    const [A, B] = this.atoms;
    const p = A.params, q = B.params;
    const type = p.scale_type;
    const { giveX: f1, giveY: g1 } = A, { giveX: f2, giveY: g2 } = B;
    let major, minor = [];
    if (type === 'linear') [major, minor] = findLinearTicks(p.u_min, p.u_max);
    else if (type === 'log') [major, minor] = findLogTicks(p.u_min, p.u_max);
    else if (type === 'linear smart' || type === 'general') {
      [major, minor] = findLinearTicksSmart(p.u_min, p.u_max, makeDistance(f1, g1), { base0: p.base_start, base1: p.base_stop, scaleMax: p.scale_max, limit: p.tick_distance_smart });
    } else if (type === 'log smart') [major, minor] = A.axis.ticks;
    else major = manualPairs(p.manual_axis_data).map((d) => d[0]).sort((a, b) => a - b);
    const opts = (s) => (type.includes('smart') ? { fullAngle: s.full_angle, extraAngle: s.extra_angle, relative: s.turn_relative } : {});
    const curve = this.p.curve_const ?? 0, col = this.p.ladder_color ?? rgb.black;
    canvas.tag = { block: this.index, axis: 'ladder' };
    for (const [list, ls] of [[major, linestyle.solid], [minor, linestyle.dotted]]) {
      const d1 = findTickDirections(list, f1, g1, p.tick_side, p.u_min, p.u_max, opts(p));
      const d2 = findTickDirections(list, f2, g2, q.tick_side, p.u_min, p.u_max, opts(q));
      list.forEach((u, i) => {
        const x1 = f1(u), y1 = g1(u), x4 = f2(u), y4 = g2(u);
        const k = curve * Math.hypot(x1 - x4, y1 - y4);
        canvas.stroke(path.curve(x1, y1, x1 - d1[i].dy * k, y1 + d1[i].dx * k, x4 - d2[i].dy * k, y4 + d2[i].dx * k, x4, y4), [linewidth.normal, ls, col]);
      });
    }
    canvas.tag = null;
  }
}

/** 1/F1 + 1/F2 = 1/F3 */
class Type7 extends Block {
  build() {
    const { mx, my } = this;
    const P = ['f1', 'f2', 'f3'].map((k) => this.axisParams(k));
    const au = ((this.p.angle_u ?? 45) * Math.PI) / 180, av = ((this.p.angle_v ?? 45) * Math.PI) / 180;
    const [lo, hi] = limits(P[0].function, P[0].u_min, P[0].u_max);
    const k1 = (this.p.width_1 ?? 10) / (hi - lo || 1);
    const k2 = (k1 * Math.sin(au)) / Math.sin(av), k3 = (k1 * Math.sin(au + av)) / Math.sin(av);
    if (![k2, k3].every(Number.isFinite)) throw new NomoError('Angle v cannot be 0 or 180 degrees.', `${this.where}.angle_v`);
    const F = (i, k, a) => ({ ...P[i], F: (u) => Math.cos(a) * k * P[i].function(u) * mx, G: (u) => Math.sin(a) * k * P[i].function(u) * my });
    this.add({ ...P[0], F: (u) => k1 * P[0].function(u) * mx, G: () => 0 }, 'f1');
    this.add(F(1, k2, au + av), 'f2');
    this.add(F(2, k3, au), 'f3');
    this.setReferences();
  }
}

/** A single scale. */
class Type8 extends Block {
  build() {
    const src = this.p.f_params;
    if (src && src.function_y === undefined && src.function === undefined) throw new NomoError('"function" is missing. Give a function such as lambda u: u.', `${this.where}.f_params.function`);
    const yName = src?.function_y !== undefined ? 'function_y' : 'function';
    const p = this.axisParams('f', src?.function_x ? [yName, 'function_x'] : [yName]);
    this.add({ ...p, F: (u) => (p.function_x ? p.function_x(u) : 1) * this.mx, G: (u) => p[yName](u) * this.my }, 'f');
    this.setReferences();
  }
}

/** Determinant | f_i  g_i  h_i | = 0, scales or grids */
class Type9 extends Block {
  build() {
    const { mx, my, where } = this;
    const keys = ['f1', 'f2', 'f3'];
    const P = keys.map((k) => {
      const label = `${k}_params`;
      const grid = this.p[label]?.grid === true;
      const q = this.axisParams(k, grid ? ['f_grid', 'g_grid', 'h_grid'] : ['f', 'g', 'h']);
      return grid ? merge({ u_start: 0, u_stop: 1, v_start: 0, v_stop: 1 }, q) : q;
    });
    // x and y both need f, g and h at the same place, so the last value is kept
    const keep = (fn) => { let a = NaN, b, r; return (u, v) => { if (u !== a || v !== b) { r = fn(u, v); a = u; b = v; } return r; }; };
    const fgh = (q) => (q.grid ? [q.f_grid, q.g_grid, q.h_grid].map(keep) : [q.f, q.g, q.h].map((fn) => keep((u) => fn(u))));
    let M = null;
    if (this.p.transform_ini) {
      // the ends of scales 1 and 3 go to the corners of a 10 x 10 square
      const pts = [], h = [];
      for (const i of [0, 2]) {
        const [f, g, hh] = fgh(P[i]);
        const lo = P[i].u_min_trafo ?? P[i].u_min ?? P[i].u_start, hi = P[i].u_max_trafo ?? P[i].u_max ?? P[i].u_stop;
        for (const u of [lo, hi]) { pts.push([f(u, P[i].v_start), g(u, P[i].v_start)]); h.push(hh(u, P[i].v_start)); }
      }
      M = fourPointTransform(pts, [[0, 0], [0, 10], [10, 0], [10, 10]], h);
    }
    const pair = (q, i) => {
      const [f, g, h] = fgh(q);
      const w = `${where}.f${i + 1}_params.${q.grid ? 'h_grid' : 'h'}`;
      if (!M) return [(...a) => finite((f(...a) / h(...a)) * mx, a[0], w), (...a) => finite((g(...a) / h(...a)) * my, a[0], w)];
      const den = (...a) => M[6] * f(...a) + M[7] * g(...a) + M[8] * h(...a);
      return [
        (...a) => finite(((M[0] * f(...a) + M[1] * g(...a) + M[2] * h(...a)) / den(...a)) * mx, a[0], w),
        (...a) => finite(((M[3] * f(...a) + M[4] * g(...a) + M[5] * h(...a)) / den(...a)) * my, a[0], w),
      ];
    };
    const fns = P.map(pair);
    const lines = P.flatMap((q, i) => (q.grid ? gridOutline(q, ...fns[i]) : [[...fns[i], q.u_min, q.u_max]]));
    const b = bounds(lines, IDENTITY, !M); // rounding hides vertical scales from pynomo's check after transform_ini
    const [kx, ky] = this.p.ignore_transforms === true ? [1, 1] : [this.width / (b.right - b.left), this.height / (b.top - b.bottom)];
    P.forEach((q, i) => {
      const [f, g] = fns[i];
      if (q.grid) this.add({ ...q, F_grid: (u, v) => f(u, v) * kx, G_grid: (u, v) => g(u, v) * ky }, keys[i]);
      else this.add({ ...q, F: (u) => f(u) * kx, G: (u) => g(u) * ky }, keys[i]);
    });
    this.setReferences();
  }
}

/** F1(u) + F2(v) * F3(w) + F4(w) = 0 */
class Type10 extends Block {
  build() {
    const { mx, my, width: K, height: H } = this;
    const P1 = this.axisParams('f1'), P2 = this.axisParams('f2'), P3 = this.axisParams('f3', ['function_3', 'function_4']);
    const r1 = spread(P1.function, P1, `${this.where}.f1_params.function`), r2 = spread(P2.function, P2, `${this.where}.f2_params.function`);
    const m1 = H / r1.len, m2 = H / r2.len;
    const off = m2 * r2.min - m1 * r1.min;
    const x = (u) => (K * m1 * P3.function_3(u)) / (m1 * P3.function_3(u) + m2);
    this.add({ ...P1, F: () => 0, G: (u) => P1.function(u) * m1 * my }, 'f1');
    this.add({ ...P2, F: () => K * mx, G: (u) => (P2.function(u) * m2 - off) * my }, 'f2');
    this.add({ ...P3, F: (u) => x(u) * mx, G: (u) => ((-m1 * m2 * P3.function_4(u)) / (m1 * P3.function_3(u) + m2) - (x(u) / K) * off) * my }, 'f3');
    this.setReferences();
  }
}

export const BLOCK_CLASSES = {
  type_1: Type1, type_2: Type2, type_3: Type3, type_4: Type4, type_5: Type5,
  type_6: Type6, type_7: Type7, type_8: Type8, type_9: Type9, type_10: Type10,
};

export function makeBlock(params, index) {
  const C = BLOCK_CLASSES[params?.block_type];
  if (!C) throw new NomoError(`Unknown block type "${params?.block_type}". Use type_1 to type_10.`, `block_params[${index}].block_type`);
  const b = new C(params, index);
  b.build();
  b.apply();
  return b;
}

/* ---------- alignment ---------- */
function affineFrom3(from, to) {
  const A = from.map(([x, y]) => [x, y, 1]);
  return [...solveLinear(A, to.map((p) => p[0]), 'the alignment'), ...solveLinear(A, to.map((p) => p[1]), 'the alignment'), 0, 0, 1];
}

function alignOne(atom1, atom2) {
  const p = atom2.params;
  const lo = Math.min(p.u_min, p.u_max), d = Math.abs(p.u_max - p.u_min);
  const mine = [], target = [];
  for (const u of [lo + 0.3 * d, lo + 0.7 * d]) {
    mine.push([atom2.giveX(u), atom2.giveY(u)]);
    const v = p.align_func(u);
    target.push([atom1.giveX(v) + p.align_x_offset, atom1.giveY(v) + p.align_y_offset]);
  }
  const third = ([[x1, y1], [x2, y2]]) => [x1 + (y2 - y1) * 0.01, y1 - (x2 - x1) * 0.01];
  return affineFrom3([...mine, third(mine)], [...target, third(target)]);
}

function alignTwo(a1, b1, a2, b2) {
  const from = [], to = [];
  for (const [fixed, moved] of [[a1, a2], [b1, b2]]) {
    const p = moved.params, q = fixed.params;
    for (const u of [Math.min(p.u_min, p.u_max), Math.max(p.u_min, p.u_max)]) {
      const v = q.align_func(u);
      from.push([moved.giveX(v) + q.align_x_offset, moved.giveY(v) + q.align_y_offset]);
      to.push([fixed.giveX(u), fixed.giveY(u)]);
    }
  }
  return fourPointTransform(from, to);
}

/** Moves blocks so that scales with the same tag (and dtag) fall on each other. */
export function alignBlocks(blocks) {
  blocks.forEach((b1, i1) => {
    for (let i2 = i1 + 1; i2 < blocks.length; i2 += 1) {
      const b2 = blocks[i2];
      for (const a1 of b1.atoms) {
        for (const a2 of b2.atoms) {
          if (b2.aligned || a1.params.tag === 'none' || a1.params.tag !== a2.params.tag) continue;
          let pair = null;
          for (const d2 of b2.atoms) {
            for (let i3 = 0; i3 <= i1 && !pair; i3 += 1) {
              const hit = blocks[i3].atoms.find((d3) => d3.params.dtag !== 'none' && d3.params.dtag === d2.params.dtag);
              if (hit) pair = [hit, d2];
            }
          }
          b2.transform(pair ? alignTwo(a1, pair[0], a2, pair[1]) : alignOne(a1, a2));
          b2.aligned = true;
        }
      }
    }
  });
}

/* ---------- transformation to the paper ---------- */
const outlinesOf = (blocks) => blocks.flatMap((b) => b.atoms.flatMap((a) => a.outlines()));

const curvesOf = (outlines) => outlines.map(([f, g, a, b]) => sampleCurve(f, g, a, b).map(({ x, y }) => [x, y]));

function boundsOfCurves(curves, m, widen = true) {
  const B = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  for (const c of curves) {
    let l = Infinity, r = -Infinity, d = Infinity, t = -Infinity;
    for (const [x, y] of c) {
      const X = applyX(m, x, y), Y = applyY(m, x, y);
      if (X < l) l = X;
      if (X > r) r = X;
      if (Y < d) d = Y;
      if (Y > t) t = Y;
    }
    // like pynomo, give an exactly vertical or horizontal scale a little width
    if (widen && l === r) l = r - 1e-2 * Math.abs(t - d);
    if (widen && d === t) t = d + 1e-2 * Math.abs(l - r);
    B.left = Math.min(B.left, l);
    B.right = Math.max(B.right, r);
    B.bottom = Math.min(B.bottom, d);
    B.top = Math.max(B.top, t);
  }
  return B;
}
const bounds = (outlines, m, widen) => boundsOfCurves(curvesOf(outlines), m, widen);

function fitMatrix(B, w, h) {
  const kx = w / (B.right - B.left), ky = h / (B.top - B.bottom);
  if (!Number.isFinite(kx) || !Number.isFinite(ky)) throw new NomoError('The nomogram cannot be fitted to the paper because its scales have no size.');
  return [kx, 0, -B.left * kx, 0, ky, -B.bottom * ky, 0, 0, 1];
}
const fitToPaper = (outlines, w, h) => fitMatrix(bounds(outlines, IDENTITY), w, h);

function polygonMatrix(curves, m, w, h) {
  const pts = curves.map((c) => c.map(([x, y]) => [applyX(m, x, y), applyY(m, x, y)]));
  const pick = (better) => {
    let best = null, idx = 0;
    pts.forEach((c, i) => c.forEach((p) => { if (!best || better(p, best)) { best = p; idx = i; } }));
    return [best, idx];
  };
  const [hi, hiIdx] = pick((p, b) => p[1] > b[1]), [lo, loIdx] = pick((p, b) => p[1] < b[1]);
  const slope = (p, r) => { const dx = Math.abs(p[0] - r[0]); return dx > 1e-9 ? Math.abs(p[1] - r[1]) / dx : 1e120; };
  const flattest = (ref, skip) => {
    let best = null, s = 1e120;
    pts.forEach((c, i) => { if (i !== skip) c.forEach((p) => { const q = slope(p, ref); if (q < s) { s = q; best = p; } }); });
    return best;
  };
  let p1 = hi, p2 = lo, p3 = flattest(hi, hiIdx), p4 = flattest(lo, loIdx);
  if (!p3 || !p4) throw new NomoError('The "polygon" transformation needs at least two scales that are not in line.', 'transformations');
  if ((p1[0] - p3[0]) * (p2[0] - p4[0]) < 0) [p1, p3] = [p3, p1];
  if (p3[0] < p1[0]) [p1, p2, p3, p4] = [p3, p4, p1, p2];
  return fourPointTransform([p1, p2, p3, p4], [[p1[0], h], [p2[0], 0], [p3[0], h], [p4[0], 0]]);
}

function optimiseMatrix(curves, m, w, h) {
  const thin = curves.map((c) => c.filter((_, i) => i % 8 === 0 || i === c.length - 1).map(([x, y]) => [applyX(m, x, y), applyY(m, x, y)]));
  const cost = (t) => {
    const B = boundsOfCurves(thin, t);
    const W = B.right - B.left, H = B.top - B.bottom;
    const far = Math.max(...Object.values(B).map(Math.abs));
    if (!(far <= 1000)) return Number.isFinite(far) ? far : 1e10;
    const area = W / H >= w / h ? (W * W) / (w / h) : H * H * (w / h);
    let sum = 0;
    for (const c of thin) {
      let len = 0;
      for (let i = 1; i < c.length; i += 1) len += Math.hypot(applyX(t, ...c[i]) - applyX(t, ...c[i - 1]), applyY(t, ...c[i]) - applyY(t, ...c[i - 1]));
      sum += len * len;
    }
    return area / sum;
  };
  return fmin(cost, IDENTITY.slice(), { maxiter: 2000 });
}

/** Applies the "transformations" list and stores the result in every block. */
export function transformToPaper(blocks, list, w, h) {
  const curves = curvesOf(outlinesOf(blocks));
  let m = IDENTITY;
  for (const t of list) {
    const [name, arg] = Array.isArray(t) ? t : [t];
    let step;
    switch (name) {
      case 'scale paper': step = fitMatrix(boundsOfCurves(curves, m), w, h); break;
      case 'rotate': {
        const a = (Number(arg) / 180) * Math.PI;
        step = [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
        break;
      }
      case 'polygon': {
        step = polygonMatrix(curves, m, w, h);
        step = matMul(fitMatrix(boundsOfCurves(curves, matMul(step, m)), w, h), step);
        break;
      }
      case 'optimize': step = optimiseMatrix(curves, m, w, h); break;
      case 'matrix':
        if (!(Array.isArray(arg) && arg.flat().length === 9)) throw new NomoError('The "matrix" transformation needs a 3 x 3 matrix.', 'transformations');
        step = arg.flat();
        break;
      default: throw new NomoError(`Unknown transformation "${name}". Use rotate, scale paper, polygon, optimize or matrix.`, 'transformations');
    }
    m = matMul(step, m);
  }
  if (!m.every(Number.isFinite)) throw new NomoError('The transformations give no usable result.', 'transformations');
  blocks.forEach((b) => b.setOverall(m));
  return m;
}
