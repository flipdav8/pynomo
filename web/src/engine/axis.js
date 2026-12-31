// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Port of pynomo/nomo_axis.py (class Nomo_Axis): draws one scale.
import { Path, path, rgb, linewidth, linecap, halign, valign, size, rotate, parbox, deco, NomoError } from './pyx.js';
import { sampleCurve } from './numeric.js';
import { pyFormat } from './format.js';
import {
  findLinearTicks, findLogTicks, findLinearTicksSmart, findAnyLogTicksSmart, removeTextIfNotTick,
  determineTurn, directionAt, findTickDirections, makeDistance,
} from './ticks.js';

export const AXIS_DEFAULTS = {
  text_distance_0: 1.0, text_distance_1: 0.25, text_distance_2: 0.25, text_distance_3: 0.25, text_distance_4: 0.25,
  text_distances: [1.0, 0.25, 0.25, 0.25, 0.25],
  grid_length_0: 0.75, grid_length_1: 0.9 / 4, grid_length_2: 0.5 / 4, grid_length_3: 0.3 / 4, grid_length_4: 0.2 / 4,
  tick_lenghts: [0.75, 0.9 / 4, 0.5 / 4, 0.3 / 4, 0.2 / 4],
  text_size_0: size.small, text_size_1: size.scriptsize, text_size_2: size.tiny, text_size_3: size.tiny, text_size_4: size.tiny,
  text_sizes: [size.small, size.scriptsize, size.tiny, size.tiny, size.tiny],
  text_size_log_0: size.small, text_size_log_1: size.tiny, text_size_log_2: size.tiny,
  text_size_manual: size.small,
  title_distance_center: 0.5, title_opposite_tick: true, title_draw_center: false,
  title_relative_offset: [0, 0], title_absolute_offset: [0, 0],
  text_format: '$%4.4g$', text_format_func: null,
  full_angle: false, extra_angle: 0.0, text_horizontal_align_center: false,
  scale_max: null, turn_relative: false, angle_tick_direction: 'outer',
  arrow_size: 0.2, arrow_length: 1.0, arrow_color: rgb.black,
  axis_color: rgb.black, text_color: rgb.black, text_colors: null, title_color: rgb.black, title_extra_angle: 0.0,
  tick_color: rgb.black, tick_colors: null, extra_titles: [], base_start: null, base_stop: null,
  tick_distance_smart: 0.05, text_distance_smart: 0.25,
  linewidth_main: linewidth.normal, linewidth_ticks: linewidth.normal, linewidth_ticks_thin: linewidth.thin,
  tick_linewidths: [linewidth.normal, linewidth.normal, linewidth.normal, linewidth.thin, linewidth.thin],
  text_formatter: null, ticker_func: null, tick_draw_func: null, text_draw_func: null, mainline_func: null,
  make_default_main_line: true, level_text_size: null,
};

export const SCALE_TYPES = ['linear', 'linear smart', 'log', 'log smart', 'manual point', 'manual line', 'manual arrow', 'general'];

/** Calls a user function with Python keyword arguments. */
export const callKw = (fn, kw) => (fn.callKw ? fn.callKw([], kw) : fn(kw));

/** manual_axis_data as [[value, label], ...], from a Map, an array of pairs or a plain object. */
export function manualPairs(data) {
  const list = data instanceof Map ? [...data] : Array.isArray(data) ? data : Object.entries(data ?? {});
  return list.map(([k, v]) => [Number(k), v]);
}

export class Axis {
  /**
   * f, g: position on paper (cm) of value u. appear: the merged axis parameters.
   */
  constructor({
    f, g, start, stop, turn = -1, title = '', canvas, type = 'linear', side = 'left',
    titleXShift = 0, titleYShift = 0.25, tickLevels = 4, textLevels = 3, manual = [], appear = {}, base0 = null, base1 = null,
  }) {
    Object.assign(this, { f, g, start, stop, side, turn, title, canvas, titleXShift, titleYShift, tickLevels, textLevels });
    this.a = { ...AXIS_DEFAULTS };
    for (const k in appear) if (appear[k] !== undefined) this.a[k] = appear[k];
    this.base0 = this.a.base_start ?? base0;
    this.base1 = this.a.base_stop ?? base1;
    this.angleOpts = { fullAngle: this.a.full_angle === true, extraAngle: this.a.extra_angle, relative: this.a.turn_relative === true };
    this.line = new Path();
    this.thin = new Path();
    this.main = new Path();
    this.texts = [];
    this.ticks = [[], [], [], [], []];
    switch (type) {
      case 'linear': case 'linear smart': case 'log': case 'log smart': this.makeNumeric(type); this.draw(); break;
      case 'manual point': this.makePoints(manualPairs(manual)); this.draw(); break;
      case 'manual line': this.makeManualLine(manualPairs(manual)); this.draw(); break;
      case 'manual arrow': this.makeArrows(manualPairs(manual)); this.draw(); break;
      case 'general': this.makeGeneral(); break;
      default: throw new NomoError(`Unknown scale type "${type}". Use one of: ${SCALE_TYPES.join(', ')}.`);
    }
    if (canvas) {
      if (this.a.title_draw_center) this.titleCenter(); else this.titleTop();
      this.extraTitles();
    }
  }

  directions(list) {
    return findTickDirections(list, this.f, this.g, this.side, this.start, this.stop, this.angleOpts);
  }

  makeNumeric(type) {
    const { start, stop, a, base0, base1 } = this;
    const log = type.startsWith('log');
    if (log && !type.includes('smart') && Math.min(start, stop) <= 0) {
      throw new NomoError('A log scale needs a range above zero. Use "log smart" or a linear scale.');
    }
    let ticks, texts;
    if (type.includes('smart')) {
      const dist = makeDistance(this.f, this.g);
      const find = (limit) => {
        if (!log) return findLinearTicksSmart(start, stop, dist, { base0, base1, scaleMax: a.scale_max, limit });
        const [lo, hi] = start > stop ? [stop, start] : [start, stop];
        return findAnyLogTicksSmart(lo, hi, dist, { base0, base1, limit }, a.text_distance_smart);
      };
      ticks = find(a.tick_distance_smart);
      texts = find(a.text_distance_smart);
      if (!log) ticks.forEach((t, i) => removeTextIfNotTick(t, texts[i]));
    } else {
      ticks = log ? findLogTicks(start, stop) : findLinearTicks(start, stop, base0, base1, a.scale_max);
      texts = ticks;
    }
    const sizes = type === 'log' ? 'text_size_log_' : 'text_size_';
    for (let i = 0; i < ticks.length; i += 1) {
      if (this.tickLevels > i) {
        const dirs = this.directions(ticks[i]);
        const len = a[`grid_length_${i}`];
        const target = i > 2 ? this.thin : this.line;
        ticks[i].forEach((u, k) => {
          const x = this.f(u), y = this.g(u);
          target.M(x, y).L(x + len * dirs[k].dy, y - len * dirs[k].dx);
        });
      }
      if (this.textLevels > i) this.addTexts(texts[i], a[`text_distance_${i}`], a[`${sizes}${i}`]);
    }
    this.ticks = ticks;
    this.textTicks = texts;
    this.mainLine(start, stop, this.main);
  }

  textAttr(d, textSize) {
    const { a } = this;
    if (a.text_horizontal_align_center === true) return [valign.top, halign.center, textSize, rotate(d.angle)];
    return [valign.middle, a.full_angle !== true && d.dy < 0 ? halign.right : halign.left, textSize, rotate(d.angle)];
  }

  addTexts(list, distance, textSize, manual = null) {
    const dirs = this.directions(list);
    list.forEach((u, i) => {
      const d = dirs[i];
      this.texts.push([manual ? manual[i] : this.label(u), this.f(u) + distance * d.dy, this.g(u) - distance * d.dx, this.textAttr(d, textSize)]);
    });
  }

  label(u) { return pyFormat(this.a.text_format, u); }

  mainLine(start, stop, target, sections = 350) {
    sampleCurve(this.f, this.g, start, stop, sections).forEach((p, i) => (i ? target.L(p.x, p.y) : target.M(p.x, p.y)));
  }

  makePoints(data) {
    const s = this.side === 'left' ? -1 : 1;
    for (const [u, label] of data) {
      const x = this.f(u), y = this.g(u);
      this.texts.push([Array.isArray(label) ? label[0] : label, x + s * 0.25, y, [valign.middle, s < 0 ? halign.right : halign.left, this.a.text_size_manual]]);
      this.canvas?.fill(path.circle(x, y, 0.02));
    }
  }

  makeArrows(dataIn) {
    const { a } = this;
    const data = dataIn.sort((p, q) => p[0] - q[0]);
    const list = data.map((d) => d[0]);
    if (this.tickLevels > 0) {
      this.arrows = this.directions(list).map((d, i) => {
        const x = this.f(list[i]), y = this.g(list[i]);
        return path.line(x + a.arrow_length * d.dy, y - a.arrow_length * d.dx, x + 0.02 * d.dy, y - 0.02 * d.dx);
      });
    }
    if (this.textLevels > 0) this.addTexts(list, a.arrow_length + 0.15, a.text_size_0, data.map((d) => (Array.isArray(d[1]) ? d[1][0] : d[1])));
    this.mainLine(this.start, this.stop, this.line);
  }

  makeManualLine(data) {
    const { f, g, a } = this;
    const [min, max] = this.start < this.stop ? [this.start, this.stop] : [this.stop, this.start];
    const du = Math.abs(this.start - this.stop) * 1e-6;
    let turn0 = determineTurn(f, g, this.start, this.stop, this.side);
    if (this.start < this.stop) turn0 *= -1;
    const len = a.grid_length_1, dist = a.text_distance_1, textSize = a.text_size_manual;
    for (const [u, def] of data) {
      const [label, ex] = Array.isArray(def) ? [def[0], def[1] ?? {}] : [def, {}];
      const xc = ex.x_corr ?? 0, yc = ex.y_corr ?? 0;
      const turn = ex.change_side ? -turn0 : turn0;
      const x = f(u), y = g(u);
      let d = directionAt(f, g, u, du, turn, this.angleOpts.fullAngle, a.extra_angle);
      let attrs;
      if (ex.manual_text_align) attrs = [rotate(d.angle), ...ex.manual_text_align];
      else if (a.text_horizontal_align_center === true) attrs = [valign.middle, halign.center, textSize, rotate(d.angle)];
      else attrs = [valign.middle, d.dy <= 0 ? halign.left : halign.right, textSize, rotate(d.angle)];
      if (ex.range_end === undefined) {
        const rel = ex.manual_relative_text_pos;
        if (rel) this.texts.push([label, x - rel[1] * d.dy + rel[0] * d.dx + xc, y + rel[1] * d.dx + rel[0] * d.dy + yc, attrs]);
        else this.texts.push([label, x - dist * d.dy + xc, y + dist * d.dx + yc, attrs]);
        this.line.M(x, y);
        if (ex.manual_relative_line) {
          for (const [px, py] of ex.manual_relative_line) this.line.L(x + px * d.dx - py * d.dy, y + py * d.dx + px * d.dy);
        } else this.line.L(x - len * d.dy, y + len * d.dx);
      } else {
        const end = ex.range_end, side = ex.change_side ? 1 : -1;
        const [p, q] = findTickDirections([u, end], f, g, this.side, u, end, this.angleOpts)
          .map((v) => ({ dx: side * v.dx, dy: side * v.dy }));
        const xe = f(end), ye = g(end);
        this.line.M(x, y).L(x - len * p.dy, y + len * p.dx).M(xe, ye).L(xe - len * q.dy, ye + len * q.dx);
        d = { dx: (p.dx + q.dx) / 2, dy: (p.dy + q.dy) / 2 };
        this.texts.push([label, (x + xe) / 2 - dist * d.dy + xc, (y + ye) / 2 + dist * d.dx + yc, attrs]);
        this.mainLine(u, end, this.main, 35);
      }
      if (ex.draw_line) this.line.L(x - len * d.dy + xc, y + len * d.dx + yc);
    }
    this.mainLine(min, max, this.main);
  }

  /** Scale type "general": every step can be replaced by a user function. */
  makeGeneral() {
    const { f, g, a, start, stop, canvas: c } = this;
    let ticks, texts;
    if (a.ticker_func) {
      [ticks, texts] = callKw(a.ticker_func, {
        start, stop, f, g, tick_levels: this.tickLevels, text_levels: this.textLevels,
        distance_limit_tick: a.tick_distance_smart, distance_limit_text: a.text_distance_smart, tick_info: a,
      });
    } else {
      const dist = makeDistance(f, g);
      const find = (limit) => findLinearTicksSmart(start, stop, dist, { base0: a.base_start, base1: a.base_stop, scaleMax: a.scale_max, limit });
      ticks = find(a.tick_distance_smart).slice(0, this.tickLevels);
      texts = find(a.text_distance_smart).slice(0, this.textLevels);
      texts.forEach((t, i) => { if (ticks.length > i) removeTextIfNotTick(ticks[i], t); });
    }
    this.ticks = ticks;
    this.textTicks = texts;
    const split = (d) => ({ dx_units: d.map((q) => q.dx), dy_units: d.map((q) => q.dy), angles: d.map((q) => q.angle) });
    const tickDirs = ticks.map((t) => this.directions(t)), textDirs = texts.map((t) => this.directions(t));
    if (!c) return;
    ticks.forEach((list, i) => {
      const length = a.tick_lenghts[i];
      if (a.tick_draw_func) {
        callKw(a.tick_draw_func, { ticks: list, texts: texts[i] ?? [], level: i, f, g, ...split(tickDirs[i]), tick_length: length, text_distance: 0, text_attr: [], c, tick_info: a });
        return;
      }
      const col = a.tick_colors ? a.tick_colors[i] : a.tick_color;
      const lw = a.tick_linewidths ? a.tick_linewidths[i] : i > 3 ? a.linewidth_ticks_thin : a.linewidth_ticks;
      list.forEach((u, k) => {
        const x = f(u), y = g(u), d = tickDirs[i][k];
        c.stroke(path.line(x, y, x + length * d.dy, y - length * d.dx), [lw, col, linecap.butt]);
      });
    });
    texts.forEach((list, i) => {
      const distance = a.text_distances[i] ?? 0.25;
      const attrs = textDirs[i].map((d) => this.textAttr(d, a.text_sizes[i]));
      if (a.text_draw_func) {
        callKw(a.text_draw_func, { ticks: ticks[i] ?? [], texts: list, level: i, f, g, ...split(textDirs[i]), tick_lenght: 0, text_distance: distance, text_attrs: attrs, c, tick_info: a });
        return;
      }
      const col = a.text_colors ? a.text_colors[i] : a.text_color;
      list.forEach((u, k) => {
        const d = textDirs[i][k];
        const s = a.text_format_func ? a.text_format_func(u) : this.label(u);
        c.text(f(u) + distance * d.dy, g(u) - distance * d.dx, s, [...attrs[k], col, a.text_sizes[i]]);
      });
    });
    if (a.make_default_main_line !== true) return;
    if (a.mainline_func) {
      callKw(a.mainline_func, {
        main_line_coords: sampleCurve(f, g, start, stop).map((p) => [p.x, p.y]), func_f: f, func_g: g,
        ticks, tick_directions: tickDirs.map((d) => Object.values(split(d))), texts, text_directions: textDirs.map((d) => Object.values(split(d))), c, tick_info: a,
      });
    } else {
      this.mainLine(start, stop, this.main);
      c.stroke(this.main, [a.linewidth_main, a.axis_color, linecap.square]);
    }
  }

  draw() {
    const { canvas: c, a } = this;
    if (!c) return;
    c.stroke(this.line, [a.linewidth_ticks, a.axis_color, linecap.butt]);
    c.stroke(this.thin, [a.linewidth_ticks_thin, a.axis_color, linecap.butt]);
    c.stroke(this.main, [a.linewidth_main, a.axis_color, linecap.square]);
    for (const arrow of this.arrows ?? []) {
      c.stroke(arrow, [linewidth.thick, a.arrow_color, deco.earrow([deco.stroked([a.arrow_color]), deco.filled([a.arrow_color])], { size: a.arrow_size })]);
    }
    for (const [s, x, y, attrs] of this.texts) c.text(x, y, s, [...attrs, a.text_color]);
  }

  /** Value whose point is highest on paper. */
  highest() {
    const { f, g, start, stop } = this;
    let best = start, y = g(start);
    const test = (u) => { const v = g(u); if (v > y + 1e-9) { y = v; best = u; } };
    test(stop);
    for (let i = 1; i < 500; i += 1) test(start + ((stop - start) * i) / 500);
    return [f(best), g(best)];
  }

  tagged(role, extra, draw) {
    const { canvas: c } = this;
    const prev = c.tag;
    c.tag = prev ? { ...prev, role, ...extra } : null;
    draw();
    c.tag = prev;
  }

  titleTop() {
    const [x, y] = this.highest();
    this.tagged('title', {}, () => this.canvas.text(x + this.titleXShift, y + this.titleYShift, this.title, [halign.center, this.a.title_color]));
  }

  titleCenter() {
    const { f, g, a } = this;
    const pts = sampleCurve(f, g, this.start, this.stop);
    let total = 0;
    for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    let u = pts[0].u;
    for (let i = 1, s = 0; i < pts.length; i += 1) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (s + d >= total / 2) { u = pts[i - 1].u + (pts[i].u - pts[i - 1].u) * (d ? (total / 2 - s) / d : 0); break; }
      s += d;
    }
    const turn = a.title_opposite_tick ? this.turn : -this.turn;
    const { dx, dy } = directionAt(f, g, u, Math.abs(this.start - this.stop) * 1e-6, turn, false, 0);
    const [ax, ay] = a.title_absolute_offset, [rx, ry] = a.title_relative_offset;
    let angle = dy !== 0 ? (-Math.atan(dx / dy) * 180) / Math.PI + 90 : -90;
    if (a.full_angle === false) angle = ((((angle + 90) % 180) + 180) % 180) - 90;
    else angle += 180;
    angle += a.title_extra_angle;
    const d = a.title_distance_center;
    this.tagged('titleCenter', { n: [-dy, dx] }, () => this.canvas.text(
      f(u) - d * dy + ax - ry * dy + rx * dx,
      g(u) + d * dx + ay + ry * dx + rx * dy,
      this.title, [halign.center, rotate(angle), a.title_color],
    ));
  }

  extraTitles() {
    const list = this.a.extra_titles ?? [];
    if (!list.length) return;
    const [x, y] = this.highest();
    list.forEach((t, i) => this.tagged('extraTitle', { index: i }, () => this.canvas.text(
      x + (t.dx ?? 0), y + (t.dy ?? 0), t.text ?? 'no text defined...', [parbox(t.width ?? 5), ...(t.pyx_extra_defs ?? [])],
    )));
  }
}
