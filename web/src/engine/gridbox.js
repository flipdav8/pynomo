// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Port of pynomo/nomo_grid_box.py: the contour box of a type 5 block.
import { rgb, NomoError } from './pyx.js';
import { sampleCurve, fminRoot, finite } from './numeric.js';
import { pyFormat } from './format.js';

const id = (x) => x;
const q = Math.PI / 8;
export const GRID_BOX_DEFAULTS = {
  width: 10, height: 10, mirror_x: false, mirror_y: false,
  u_func: id, v_func: (x, v) => x + v,
  w_func: id, w_func_inv: id, line_func: id, wd_func: id, wd_func_inv: id,
  v_min: 0.1, v_max: 1, x_min: 0.1, x_max: 1, manual_x_scale: false,
  u_values: [0, q, 2 * q, 3 * q, 4 * q], v_values: [0, q, 2 * q, 3 * q, 4 * q], wd_values: [], w_values: [],
  u_tag: 'none', w_tag: 'none', wd_tag: 'none', u_dtag: 'none', w_dtag: 'none', wd_dtag: 'none',
  u_reference: false, v_reference: false, w_reference: false, wd_reference: false,
  scale_type_u: 'manual line', scale_type_w: 'linear', scale_type_wd: 'linear', scale_type_v: 'manual line',
  u_title: '', v_title: '', w_title: '', wd_title: '',
  u_tick_side: null, u_tick_levels: 0, u_tick_text_levels: 0,
  v_tick_side: 'right', v_tick_levels: 0, v_tick_text_levels: 0,
  w_tick_side: 'right', w_tick_levels: 0, w_tick_text_levels: 0,
  wd_tick_side: 'left', wd_tick_levels: 0, wd_tick_text_levels: 0,
  horizontal_guide_nr: 51, horizontal_guides: true, vertical_guide_nr: 51, vertical_guides: true,
  u_title_opposite_tick: false, v_title_opposite_tick: false, wd_title_opposite_tick: false, w_title_opposite_tick: false,
  u_title_distance_center: 1.5, v_title_distance_center: 1.5, wd_title_distance_center: 1.5, w_title_distance_center: 1.5,
  u_title_draw_center: true, v_title_draw_center: true, wd_title_draw_center: true, w_title_draw_center: true,
  u_text_format: '$%4.4g$ ', v_text_format: '$%4.4g$ ',
  u_align_func: id, wd_align_func: id, w_align_func: id,
  u_scale_opposite: false, v_manual_axis_data: null, u_manual_axis_data: null, v_text_distance: 0.25,
  u_align_x_offset: 0, wd_align_x_offset: 0, u_align_y_offset: 0, wd_align_y_offset: 0,
  u_axis_color: rgb.black, u_text_color: rgb.black, u_title_color: rgb.black,
  v_axis_color: rgb.black, v_text_color: rgb.black, v_title_color: rgb.black,
  wd_axis_color: rgb.black, wd_text_color: rgb.black, wd_title_color: rgb.black,
  allow_additional_v_scale: false, v_scale_u_value: 1, x_func: (u, v) => u + v,
};

export class GridBox {
  constructor(params, where) {
    const p = { ...GRID_BOX_DEFAULTS };
    for (const k in params) if (params[k] !== undefined) p[k] = params[k];
    this.params = p;
    if (!(p.u_values.length && p.v_values.length)) throw new NomoError('A contour block needs values for u and v.', where);
    const uf = (u) => finite(p.u_func(u), u, `${where}.u_func`);
    const us = p.u_values.map(uf);
    const max = Math.max(...us), min = Math.min(...us);
    this.where = where;

    // contours, in the coordinates of the functions
    const vLines = p.v_values.map((v) => this.contour(v, min, max));
    let left = Infinity, right = -Infinity, bottom = min, top = max;
    for (const l of vLines) {
      for (const [x, y] of l) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
      }
    }
    if (p.manual_x_scale === true) { left = p.x_min; right = p.x_max; }
    if (!(Math.abs(right - left) > 0) || !(top > bottom)) {
      throw new NomoError('The contour block has no area. Set at least two different u values, or set the x range by hand.', where);
    }
    const mx = p.mirror_x === true ? -1 : 1, my = p.mirror_y === true ? -1 : 1;
    const xf = (mx * p.width) / Math.abs(left - right), yf = (my * p.height) / (top - bottom);
    this.xFactor = xf;
    this.uLines = us.map((y) => [[left * xf, y * yf], [left * xf, y * yf], [right * xf, y * yf]]);
    this.vLines = vLines.map((l) => l.map(([x, y]) => [x * xf, y * yf]));
    this.uFunc = (u) => p.u_func(u) * yf;
    this.vFunc = (x, v) => p.v_func(x / xf, v) * yf;
    this.xFunc = (u, v) => p.x_func(u, v) * xf;
    this.left = left * xf;
    this.right = right * xf;
    this.bottom = bottom * yf;
    this.top = top * yf;
    this.scaleParams(left, right, my);
  }

  contour(v, min, max) {
    const p = this.params;
    const fn = (x) => { const y = p.v_func(x, v); return typeof y === 'number' ? y : NaN; };
    const guess = p.manual_x_scale === true ? (p.x_min + p.x_max) / 2 : 1;
    let ends = [max, min].map((t) => fminRoot((x) => fn(x) - t, guess));
    if (p.manual_x_scale === true) {
      const lo = Math.min(p.x_min, p.x_max), hi = Math.max(p.x_min, p.x_max);
      ends = ends.map((x) => Math.min(hi, Math.max(lo, x)));
    }
    const g = (x) => finite(fn(x), x, `${this.where}.v_func`);
    const pts = sampleCurve(id, g, Math.min(...ends), Math.max(...ends), 200, (max - min) / 200).map((s) => [s.x, s.y]);
    return [pts[0], ...pts]; // the first point is doubled, as in the original
  }

  scaleParams(left, right, my) {
    const p = this.params;
    const box = this;
    const common = (s) => ({
      title: p[`${s}_title`], scale_type: p[`scale_type_${s}`], tick_side: p[`${s}_tick_side`],
      tag: p[`${s}_tag`] ?? 'none', dtag: p[`${s}_dtag`] ?? 'none', reference: p[`${s}_reference`],
      tick_levels: p[`${s}_tick_levels`], tick_text_levels: p[`${s}_tick_text_levels`],
      title_opposite_tick: p[`${s}_title_opposite_tick`], title_distance_center: p[`${s}_title_distance_center`],
      title_draw_center: p[`${s}_title_draw_center`], align_func: p[`${s}_align_func`],
      axis_color: p[`${s}_axis_color`], text_color: p[`${s}_text_color`], title_color: p[`${s}_title_color`],
      // not in pynomo: number format for the numeric scales of the box
      ...(s !== 'v' && s !== 'u' && p[`${s}_text_format`] ? { text_format: p[`${s}_text_format`] } : {}),
    });
    const ux = p.u_scale_opposite ? this.right : this.left;
    this.u = {
      ...common('u'), u_min: Math.min(...p.u_values), u_max: Math.max(...p.u_values), F: () => ux, G: this.uFunc,
      manual_axis_data: p.u_manual_axis_data ?? p.u_values.map((u) => [u, pyFormat(p.u_text_format, u)]),
      align_x_offset: p.u_align_x_offset, align_y_offset: p.u_align_y_offset,
    };
    this.v = {
      ...common('v'), tag: 'none', dtag: 'none', align_func: id, text_format: p.v_text_format, u_min: p.v_min, u_max: p.v_max,
      F: (v) => this.xFunc(p.v_scale_u_value, v), G: () => this.uFunc(p.v_scale_u_value), manual_axis_data: [],
    };
    const f1 = p.wd_func, f1i = p.wd_func_inv, f2 = p.w_func, f2i = p.w_func_inv, f3 = p.line_func;
    const manual = (s) => (p[`scale_type_${s}`] === 'manual line' ? p[`${s}_manual_axis_data`] ?? p[`${s}_values`].map((v) => [v, pyFormat('%f', v)]) : []);
    const w0 = finite(f2i(f3(left)), left, `${this.where}.w_func_inv`), w1 = finite(f2i(f3(right)), right, `${this.where}.w_func_inv`);
    this.w = {
      ...common('w'), u_min: w0, u_max: w1, F: () => box.right,
      G: (w) => box.bottom + ((f2(w) - f2(w0)) / (f2(w1) - f2(w0))) * p.height * my, manual_axis_data: manual('w'),
    };
    this.wd = {
      ...common('wd'), u_min: finite(f1i(left), left, `${this.where}.wd_func_inv`), u_max: finite(f1i(right), right, `${this.where}.wd_func_inv`),
      F: (u) => f1(u) * box.xFactor, G: () => box.bottom, manual_axis_data: manual('wd'),
      align_x_offset: p.wd_align_x_offset, align_y_offset: p.wd_align_y_offset,
    };
  }
}
