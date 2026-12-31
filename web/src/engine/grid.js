// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Port of pynomo/nomo_grid.py: a two-variable grid drawn on the paper.
import { Path, path, rgb, linewidth, halign, valign, size, rotate } from './pyx.js';
import { sampleCurve } from './numeric.js';
import { pyFormat } from './format.js';

export const GRID_DEFAULTS = {
  u_start: 0, u_stop: 1, v_start: 0, v_stop: 1, u_values: [0, 1], v_values: [0, 1],
  v_texts_u_start: false, v_texts_u_stop: true, u_texts_v_start: false, u_texts_v_stop: true,
  u_line_color: rgb.black, v_line_color: rgb.black, u_text_color: rgb.black, v_text_color: rgb.black,
  u_line_width: linewidth.normal, v_line_width: linewidth.normal,
  text_distance: 0.25, circles: false, text_prefix_u: '', text_prefix_v: '',
  text_format_u: '$%4.4g$', text_format_v: '$%4.4g$',
};

/** Attributes that put a label at the end of a line whose inward direction is (dx, dy). */
export function endLabel(dxIn, dyIn) {
  const n = Math.sqrt(dxIn ** 2 + dyIn ** 2);
  const dx = n ? dxIn / n : 0, dy = n ? dyIn / n : 0;
  let angle = dy !== 0 ? (-Math.atan(dx / dy) * 180) / Math.PI : 0;
  if (dyIn >= 0) angle = (angle - 90 <= -90 ? angle + 180 : angle) - 90;
  else angle = (angle + 90 >= 90 ? angle - 180 : angle) + 90;
  return { dx, dy, right: dx > 0, attrs: [valign.middle, dx > 0 ? halign.right : halign.left, size.small, rotate(angle)] };
}

export function drawGrid(f, g, canvas, data) {
  const d = { ...GRID_DEFAULTS };
  for (const k in data) if (data[k] !== undefined) d[k] = data[k];
  const draw = (fn, gn, start, stop, title, col, atStart, atStop, textCol, lw) => {
    const pts = sampleCurve(fn, gn, start, stop);
    const line = new Path();
    pts.forEach((p, i) => (i ? line.L(p.x, p.y) : line.M(p.x, p.y)));
    canvas.stroke(line, [lw, col]);
    const h = Math.abs(stop - start) * 1e-6;
    const label = (u, du) => {
      const e = endLabel(fn(u + du) - fn(u), gn(u + du) - gn(u));
      canvas.text(fn(u) - d.text_distance * e.dx, gn(u) - d.text_distance * e.dy, title, [...e.attrs, textCol]);
    };
    if (atStart) label(start, h);
    if (atStop) label(stop, -h);
    if (d.circles) for (const u of [start, stop]) canvas.fill(path.circle(fn(u), gn(u), 0.03), [col]);
  };
  const text = (prefix, format, v) => pyFormat(`${prefix}${format}`, v);
  // the colour and width of a line belong to the variable that is constant on it
  d.v_values.forEach((v, i) => draw(
    (u) => f(u, v), (u) => g(u, v), d.u_start, d.u_stop, d.v_texts ? d.v_texts[i] : text(d.text_prefix_v, d.text_format_v, v),
    d.v_line_color, d.u_texts_v_start, d.u_texts_v_stop, d.v_text_color, d.v_line_width,
  ));
  d.u_values.forEach((u, i) => draw(
    (v) => f(u, v), (v) => g(u, v), d.v_start, d.v_stop, d.u_texts ? d.u_texts[i] : text(d.text_prefix_u, d.text_format_u, u),
    d.u_line_color, d.v_texts_u_start, d.v_texts_u_stop, d.u_text_color, d.u_line_width,
  ));
}
