// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// Small PDF and EPS writers. Both keep CMYK and grey colours as they were given.
import { mul, toRgb } from '../engine/pyx.js';
import { merged, pageFor } from './scene.js';

const PT = 72 / 2.54;
const n = (v) => { const r = Math.round(v * 1e3) / 1e3; return Object.is(r, -0) ? '0' : String(r); };
const cut = (m, q) => (v, i) => { const r = Math.round(v * q) / q; return Math.abs(r) < 1e-6 ? '0' : r.toFixed(6).replace(/\.?0+$/, ''); };
const mat = (m) => m.map(cut(m, 1e6)).join(' ');
const CAP = { butt: 0, round: 1, square: 2 }, JOIN = { miter: 0, round: 1, bevel: 2 };

function pathOps(items, k, names) {
  return items.map((it) => (it[0] === 'Z' ? names.Z : `${it.slice(1).map((v) => { const r = Math.round(v * k * 1e3) / 1e3; return Object.is(r, -0) ? 0 : r; }).join(' ')} ${names[it[0]]}`)).join('\n');
}
/** Letters that MathJax has no outline for; standard PDF fonts cannot show them either. */
export const missingLetters = (sc) => [...new Set(sc.shapes.flatMap((s) => (s.raw ?? []).flatMap((r) => [...r.s])))].filter((c) => c.trim());

function pdfBody(shapes, base, alphas) {
  const names = { M: 'm', L: 'l', C: 'c', Z: 'h' };
  const out = [];
  const set = (c, stroke) => `${c.v.map(n).join(' ')} ${{ rgb: 'rg', gray: 'g', cmyk: 'k' }[c.space][stroke ? 'toUpperCase' : 'toLowerCase']()}`;
  for (const s of shapes) {
    out.push('q');
    if (s.opacity < 1) { const a = n(s.opacity); alphas.add(a); out.push(`/A${a.replace('.', '_')} gs`); }
    out.push(set(s.color, s.kind === 'stroke'));
    if (s.kind === 'text') out.push(`${mat(mul(base, s.m))} cm`, pathOps(s.items, 1000, names).replace(/^/, '0.001 0 0 0.001 0 0 cm\n'), 'f');
    else {
      out.push(`${mat(base)} cm`);
      if (s.kind === 'stroke') {
        out.push(`${cut(0, 1e6)(s.lw)} w ${CAP[s.cap]} J ${JOIN[s.join]} j`);
        if (s.dash.length) out.push(`[${s.dash.map(cut(0, 1e6)).join(' ')}] 0 d`);
      }
      out.push(pathOps(s.items, 1, names), s.kind === 'fill' ? 'f' : 'S');
    }
    out.push('Q');
  }
  return out.join('\n');
}

const bytes = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i += 1) b[i] = s.charCodeAt(i) & 255; return b; };
async function deflate(b) {
  if (typeof CompressionStream === 'undefined') return null;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}
const utf16 = (s) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;

/** One page per entry of `scenes`. Returns the file as bytes. */
export async function toPdf(scenes, { title = '', ...paper } = {}) {
  const list = [].concat(scenes);
  const objs = [null, null]; // catalogue and page tree come first
  const kids = [];
  for (const sc of list) {
    const pg = pageFor(sc.box, paper);
    const alphas = new Set();
    const text = bytes(pdfBody(merged(sc.shapes), mul([PT, 0, 0, PT, 0, 0], pg.m), alphas));
    const z = await deflate(text);
    objs.push({ head: `<< /Length ${(z ?? text).length}${z ? ' /Filter /FlateDecode' : ''} >>`, data: z ?? text });
    const gs = [...alphas].map((a) => `/A${a.replace('.', '_')} << /ca ${a} /CA ${a} >>`).join(' ');
    objs.push({ head: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pg.w * PT)} ${n(pg.h * PT)}] /Contents ${objs.length} 0 R /Resources << /ExtGState << ${gs} >> >> >>` });
    kids.push(`${objs.length} 0 R`);
  }
  objs[0] = { head: '<< /Type /Catalog /Pages 2 0 R >>' };
  objs[1] = { head: `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>` };
  objs.push({ head: `<< /Title ${utf16(title)} /Producer (pynomo web) >>` });
  const parts = [bytes('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')];
  let at = parts[0].length;
  const offs = [];
  const add = (b) => { parts.push(b); at += b.length; };
  objs.forEach((o, i) => {
    offs.push(at);
    add(bytes(`${i + 1} 0 obj\n${o.head}\n`));
    if (o.data) { add(bytes('stream\n')); add(o.data); add(bytes('\nendstream\n')); }
    add(bytes('endobj\n'));
  });
  const xref = at;
  add(bytes(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  const out = new Uint8Array(at);
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

/** Encapsulated PostScript. EPS has no transparency, so see-through colours are mixed with white. */
export function toEps(sc, { title = '', ...paper } = {}) {
  const pg = pageFor(sc.box, paper);
  const names = { M: 'm', L: 'l', C: 'c', Z: 'h' };
  const base = mul([PT, 0, 0, PT, 0, 0], pg.m);
  const paint = (s) => {
    const c = s.opacity < 1 ? { space: 'rgb', v: toRgb(s.color).map((v) => v * s.opacity + 1 - s.opacity) } : s.color;
    return `${c.v.map(n).join(' ')} ${{ rgb: 'setrgbcolor', gray: 'setgray', cmyk: 'setcmykcolor' }[c.space]}`;
  };
  const out = [`%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 ${Math.ceil(pg.w * PT)} ${Math.ceil(pg.h * PT)}
%%HiResBoundingBox: 0 0 ${n(pg.w * PT)} ${n(pg.h * PT)}
%%Creator: pynomo web
%%Title: ${title.replace(/[^\x20-\x7e]/g, '?') || 'nomogram'}
%%LanguageLevel: 2
%%EndComments
/m {moveto} bind def /l {lineto} bind def /c {curveto} bind def /h {closepath} bind def`];
  for (const s of merged(sc.shapes)) {
    out.push('gsave', paint(s));
    if (s.kind === 'text') out.push(`[${mat(mul(base, s.m))}] concat 0.001 0.001 scale`, 'newpath', pathOps(s.items, 1000, names), 'fill');
    else {
      out.push(`[${mat(base)}] concat`, 'newpath', pathOps(s.items, 1, names));
      if (s.kind === 'fill') out.push('fill');
      else out.push(`${cut(0, 1e6)(s.lw)} setlinewidth ${CAP[s.cap]} setlinecap ${JOIN[s.join]} setlinejoin [${s.dash.map(cut(0, 1e6)).join(' ')}] 0 setdash stroke`);
    }
    out.push('grestore');
  }
  out.push('showpage', '%%EOF', '');
  return out.join('\n');
}
