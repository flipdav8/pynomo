// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Port of pynomo/nomographer.py: turns a parameter dictionary into a drawing.
import { Canvas, path, rgb, cmyk, linewidth, linestyle, halign, parbox, NomoError } from './pyx.js';
import { makeBlock, alignBlocks, transformToPaper } from './blocks.js';
import { Isopleths } from './isopleth.js';
import { Axis } from './axis.js';
import { findLinearTicks } from './ticks.js';

export { NomoError };

const LINE_DEFAULTS = {
  line_style: [cmyk.Black, linewidth.thick, linestyle.dashed], circle_size: 0.0005, circle_color: cmyk.Black, coords: [],
};

function drawHelperGrid(c, w, h) {
  const o = 3, brown = cmyk.Brown;
  const eps = 1e-5;
  const axis = (f, g, stop, side) => new Axis({
    f, g, start: -o, stop, turn: -1, title: '', tickLevels: 3, textLevels: 2, canvas: c, type: 'linear', side,
    appear: { turn_relative: true, axis_color: brown, text_color: brown },
  });
  axis((u) => u, (u) => -o + u * eps, w + o, 'right');
  axis((u) => u, (u) => h + o + u * eps, w + o, 'left');
  axis((u) => -o + u * eps, (u) => u, h + o, 'left');
  axis((u) => w + o + u * eps, (u) => u, h + o, 'right');
  const styles = [[brown, linewidth.THin], [cmyk.Gray, linewidth.THIN], [cmyk.Tan, linewidth.THIN]];
  const v = findLinearTicks(-o, h + o), u = findLinearTicks(-o, w + o);
  styles.forEach((s, i) => v[i].forEach((t) => c.stroke(path.line(-o, t, w + o, t), s)));
  styles.forEach((s, i) => u[i].forEach((t) => c.stroke(path.line(t, -o, t, h + o), s)));
}

function drawManualLines(c, list) {
  for (const def of list) {
    const d = { ...LINE_DEFAULTS, ...def };
    for (const [x1, y1, x2, y2] of d.coords) {
      c.stroke(path.line(x1, y1, x2, y2), d.line_style);
      c.fill(path.circle(x1, y1, d.circle_size), [d.circle_color]);
      c.fill(path.circle(x2, y2, d.circle_size), [d.circle_color]);
    }
  }
}

/** Rows of the isopleth_values of every block. */
export const isoplethRows = (blocks) => blocks.map((b) => (b.p.isopleth_values ?? []).filter(Array.isArray));

/**
 * Builds the nomogram. Returns the drawing (`canvas.ops`), the blocks and the
 * solved isopleths, plus `warnings` as plain sentences.
 */
export function nomographer(params, { drawIsopleths = params.draw_isopleths ?? true } = {}) {
  const w = params.paper_width ?? 20, h = params.paper_height ?? 20;
  if (!(w > 0 && h > 0)) throw new NomoError('Paper width and height must be above zero.', 'paper_width');
  if (!Array.isArray(params.block_params) || !params.block_params.length) throw new NomoError('The nomogram has no blocks yet.', 'block_params');
  const warnings = [];
  const blocks = params.block_params.map((p, i) => makeBlock(p, i));
  alignBlocks(blocks);
  transformToPaper(blocks, params.transformations ?? [['rotate', 0.01], ['scale paper']], w, h);

  const c = new Canvas();
  if (params.make_grid) drawHelperGrid(c, w, h);
  if (params.pre_func) params.pre_func(c);
  if (params.draw_lines) drawManualLines(c, params.line_params ?? []);
  const isopleths = new Isopleths(blocks, isoplethRows(blocks));
  if (drawIsopleths) {
    isopleths.draw(c, params.isopleth_params ?? [{ color: 'Black', linestyle: 'Dashed', circle_size: 0.05 }]);
    const bad = isopleths.unsolved();
    if (bad.length) warnings.push(`Isopleth ${bad.map((n) => n + 1).join(', ')} is incomplete: it leaves a scale or needs more values.`);
  }
  for (const b of blocks) b.draw(c);

  c.tag = { role: 'mainTitle' };
  c.text(params.title_x ?? w / 2, params.title_y ?? h, params.title_str ?? '', [
    parbox(params.title_box_width ?? w / 2.2), halign.boxcenter, halign.flushcenter, params.title_color ?? rgb.black,
  ]);
  (params.extra_texts ?? []).forEach((t, i) => {
    c.tag = { role: 'text', index: i };
    c.text(t.x ?? 0, t.y ?? 0, t.text ?? 'no text defined...', [parbox(t.width ?? 5), ...(t.pyx_extra_defs ?? [])]);
  });
  c.tag = null;
  if (params.post_func) params.post_func(c);
  return { canvas: c, blocks, isopleths, warnings, width: w, height: h };
}
