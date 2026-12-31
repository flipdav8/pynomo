// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.
// Port of pynomo/circ_scale.py: circular scales and slide rules.
import { Canvas, Path, path, linewidth, rgb, gray, deco, rotate, size } from './pyx.js';
import { Axis } from './axis.js';

const tiny = size.tiny, RAD = Math.PI / 180;
const COMMON = {
  function: (u) => u, u_min: 1, u_max: 10, angle_min: 0, angle_max: 180, radius: 12, angle_tick_direction: 'inner', tick_levels: 4, tick_text_levels: 2,
  scale_type: 'linear', grid_length: 0.1, grid_length_0: 0.125, grid_length_1: 0.125, grid_length_2: 0.1, grid_length_3: 0.075, grid_length_4: 0.05,
  text_size: size.scriptsize, text_size_0: tiny, text_size_1: tiny, text_size_2: tiny, text_size_3: tiny, text_size_4: tiny, text_size_log_0: tiny, text_size_log_1: tiny, text_size_log_2: tiny,
  text_size_manual: size.small, text_distance_0: 0.25, text_distance_1: 0.25, text_distance_2: 0.25, text_distance_3: 0.25, text_distance_4: 0.25,
  title_distance_center: 0.7, title_opposite_tick: true, title_draw_center: true, text_format: '$%3.1f$', full_angle: true, extra_angle: 90, text_horizontal_align_center: true,
  manual_axis_data: {}, circ_scaling: null, title: '',
};

function drawAxis(p, f, g, side, canvas) {
  canvas.tag = { axis: p.title };
  const { circ_scaling: _c, angle_min: _a, angle_max: _b, radius: _r, ...appear } = p;
  const axis = new Axis({
    f, g, start: p.u_min, stop: p.u_max, turn: -1, title: p.title, tickLevels: p.tick_levels, textLevels: p.tick_text_levels,
    canvas, type: p.scale_type, manual: p.manual_axis_data, side, appear,
  });
  canvas.tag = null;
  return axis;
}

/** One circular scale. */
export class CircScale {
  constructor(canvas, appear = {}) {
    const p = {
      ...COMMON, grid_length_2: 0.125, grid_length_3: 0.1, grid_length_4: 0.075, text_size_manual: tiny, title_distance_center: 0.5, title_draw_center: false, title: 'circ', ...appear,
    };
    const F = p.function, a = p.circ_scaling ?? ((p.angle_max - p.angle_min) / (F(p.u_max) - F(p.u_min))) * RAD;
    const b = -F(p.u_min) * a + p.angle_min * RAD;
    Object.assign(this, { p, canvas, f: (u) => p.radius * Math.cos(F(u) * a + b), g: (u) => p.radius * Math.sin(F(u) * a + b) });
  }
  draw() { drawAxis(this.p, this.f, this.g, this.p.angle_tick_direction === 'inner' ? 'left' : 'right', this.canvas); }
}

/** Circular slide rule for F1 + F2 + F3 = 0: a disc with F2 and an arrow turns over F1 and F3. */
export class CircBlock1 {
  constructor(options = {}) {
    this.params = { inner_circle_radius: 2, arror_bar_width: 1, rot_scale_extra_angle: 5 * RAD, ...options };
  }
  setBlock(b) {
    const base = { ...COMMON, angle_offset_u_value: 1, angle_offset_angle_value: 1, turn_relative: true };
    this.f1 = { ...base, radius: 4, angle_tick_direction: 'outer', circ_sign: 1, ...b.f1_params };
    this.f2 = { ...base, radius: 3.9, angle_tick_direction: 'inner', circ_sign: -1, ...b.f2_params };
    this.f3 = { ...base, radius: 3, angle_tick_direction: 'outer', circ_sign: -1, ...b.f3_params };
    const p = this.f1, F = (u) => p.circ_sign * p.function(u);
    const lo = F(p.u_min), hi = F(p.u_max);
    const k = ((p.angle_max - p.angle_min) / Math.abs(hi - lo)) * RAD;
    p.offset = lo < hi ? -lo * k + p.angle_min * RAD : -hi * k + p.angle_max * RAD;
    for (const q of [this.f2, this.f3]) q.offset = -q.circ_sign * q.function(q.angle_offset_u_value) * k + q.angle_offset_angle_value * RAD;
    for (const q of [this.f1, this.f2, this.f3]) {
      q.angle = (u) => q.circ_sign * q.function(u) * k + q.offset;
      q.F = (u) => q.radius * Math.cos(q.angle(u));
      q.G = (u) => q.radius * Math.sin(q.angle(u));
    }
    this.k = k;
    this.arrow = this.f2.offset + this.f3.offset;
    return this;
  }
  scale(p, canvas) {
    const { offset: _o, angle: _a, F: _F, G: _G, circ_sign: sign, function: fn, ...rest } = p;
    const up = sign * fn(p.u_max) - sign * fn(p.u_min) > 0;
    drawAxis({ ...rest }, p.F, p.G, (p.angle_tick_direction === 'inner') === up ? 'left' : 'right', canvas);
  }
  /** Outline of the turning disc: hub, sector behind F2 and bar behind the arrow. */
  rotorPath() {
    const { inner_circle_radius: hub, arror_bar_width: bar, rot_scale_extra_angle: extra } = this.params;
    const ends = [this.f2.angle(this.f2.u_min), this.f2.angle(this.f2.u_max)];
    const lo = Math.min(...ends) - extra, hi = Math.max(...ends) + extra;
    const long = this.f3.radius - 0.05, N = 1440, r = [];
    for (let i = 0; i < N; i += 1) {
      const t = (i / N) * 2 * Math.PI;
      let q = hub;
      const from = ((t - lo) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      if (from <= hi - lo) q = Math.max(q, this.f2.radius);
      const c = Math.cos(t - this.arrow), s = Math.abs(Math.sin(t - this.arrow));
      if (c > 0) q = Math.max(q, Math.min(long / c, s > 0 ? bar / 2 / s : Infinity));
      r.push(q);
    }
    const p = new Path();
    r.forEach((q, i) => { const t = (i / N) * 2 * Math.PI; p.items.push([i ? 'L' : 'M', q * Math.cos(t), q * Math.sin(t)]); });
    p.items.push(['Z']);
    return p;
  }
  rotor(c) {
    const edge = this.rotorPath();
    c.fill(edge, [gray(0.95)]);
    c.stroke(edge, []);
  }
  pointer(c) {
    const r = this.f3.radius, x = Math.cos(this.arrow), y = Math.sin(this.arrow);
    c.stroke(path.line(0.8 * r * x, 0.8 * r * y, 0.99 * r * x, 0.99 * r * y), [linewidth.thick, rgb.black, deco.earrow([deco.stroked([rgb.black]), deco.filled([rgb.black])], { size: 0.3 })]);
  }
  hub(c) {
    c.stroke(path.circle(0, 0, 0.2), [linewidth.thin]);
    c.stroke(path.line(-0.2, 0, 0.2, 0), [linewidth.thin]);
    c.stroke(path.line(0, -0.2, 0, 0.2), [linewidth.thin]);
  }
  edge(c) { c.stroke(path.circle(0, 0, this.f1.radius + 1), [linewidth.thin]); }
  drawSlide(c, angle = 0) {
    const t = new Canvas();
    this.rotor(t);
    this.scale(this.f2, t);
    this.pointer(t);
    this.edge(c);
    c.insert(t, [rotate(angle)]);
    this.hub(c);
  }
  drawBackground(c) {
    this.scale(this.f1, c);
    this.scale(this.f3, c);
    this.edge(c);
    this.hub(c);
  }
  draw(c, angle = 0) {
    const t = new Canvas();
    this.rotor(t);
    this.scale(this.f2, t);
    this.pointer(t);
    this.scale(this.f1, c);
    this.scale(this.f3, c);
    this.edge(c);
    c.insert(t, [rotate(angle)]);
    this.hub(c);
  }
}
