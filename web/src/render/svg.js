// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
import { toRgb } from '../engine/pyx.js';
import { merged, pageFor } from './scene.js';

const n = (v, p = 1e3) => { const r = Math.round(v * p) / p; return Object.is(r, -0) ? '0' : String(r); };
export const dOf = (items, p) => items.map((it) => it[0] + it.slice(1).map((v) => n(v, p)).join(' ')).join('');
export const css = (c) => { const h = toRgb(c).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); return `#${h}`; };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const textD = new WeakMap(); // labels are cached, so their path data can be too
export const labelPath = (s) => { let d = textD.get(s.items); if (d === undefined) { d = dOf(s.items, 1e4); textD.set(s.items, d); } return d; };

/** One shape as an SVG element (in cm, y up). */
export function element(s) {
  const op = s.opacity < 1 ? ` opacity="${n(s.opacity)}"` : '';
  const col = css(s.color);
  if (s.kind === 'fill') return `<path d="${dOf(s.items)}" fill="${col}"${op}/>`;
  if (s.kind === 'text') {
    const raw = s.raw.map((r) => `<text transform="translate(${n(r.x)} ${n(r.y)}) scale(1 -1)" font-size="${n(r.size)}" font-family="serif"${r.bold || r.bf ? ' font-weight="bold"' : ''}${r.italic || r.it ? ' font-style="italic"' : ''}>${esc(r.s)}</text>`).join('');
    const p = s.items.length ? `<path d="${labelPath(s)}"/>` : '';
    return `<g transform="matrix(${s.m.map((v) => n(v, 1e5)).join(' ')})" fill="${col}"${op}>${p}${raw}</g>`;
  }
  const dash = s.dash.length ? ` stroke-dasharray="${s.dash.map((v) => n(v, 1e4)).join(' ')}"` : '';
  const cap = s.cap !== 'butt' ? ` stroke-linecap="${s.cap}"` : '', join = s.join !== 'miter' ? ` stroke-linejoin="${s.join}"` : '';
  return `<path d="${dOf(s.items)}" fill="none" stroke="${col}" stroke-width="${n(s.lw, 1e5)}"${dash}${cap}${join}${op}/>`;
}

/** A complete SVG file at true size. */
export function toSvg(sc, { title = '', background = null, ...paper } = {}) {
  const pg = pageFor(sc.box, paper);
  const body = merged(sc.shapes).map(element).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${n(pg.w)}cm" height="${n(pg.h)}cm" viewBox="0 0 ${n(pg.w)} ${n(pg.h)}">
${title ? `<title>${esc(title)}</title>\n` : ''}${background ? `<rect width="100%" height="100%" fill="${background}"/>\n` : ''}<g transform="translate(0 ${n(pg.h)}) scale(1 -1) matrix(${pg.m.map((v) => n(v, 1e5)).join(' ')})">
${body}
</g>
</svg>
`;
}
