// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// Sets LaTeX labels as outlines. MathJax draws formulas and words; the code here
// breaks paragraphs into lines, which MathJax does not do. Because the result is
// plain outlines, labels look the same on screen, in PDF and in print.
import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import 'mathjax-full/js/input/tex/base/BaseConfiguration.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import 'mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js';
import 'mathjax-full/js/input/tex/textmacros/TextMacrosConfiguration.js';
import 'mathjax-full/js/input/tex/boldsymbol/BoldsymbolConfiguration.js';
import 'mathjax-full/js/input/tex/unicode/UnicodeConfiguration.js';
import { TEXT_SIZES, mul } from '../engine/pyx.js';

const PT = 2.54 / 72.27; // a TeX point in cm
let doc = null;
let adaptor = null;
function engine() {
  if (!doc) {
    adaptor = liteAdaptor();
    RegisterHTMLHandler(adaptor);
    doc = mathjax.document('', {
      InputJax: new TeX({ packages: ['base', 'ams', 'newcommand', 'textmacros', 'boldsymbol', 'unicode'], textmacros: { packages: ['text-base', 'unicode'] }, formatError: (jax, err) => jax.formatError(err) }),
      OutputJax: new SVG({ fontCache: 'none' }),
    });
  }
  return doc;
}

/* ---------- outlines ---------- */
/** SVG path data as absolute M, L, C and Z items, transformed by m. */
function parseD(d, m, clip, out) {
  const tok = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, qx = 0, qy = 0;
  const T = (px, py) => {
    const [a, b] = clip ? [Math.min(clip[2], Math.max(clip[0], px)), Math.min(clip[3], Math.max(clip[1], py))] : [px, py];
    return [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]];
  };
  const n = () => Number(tok[i++]);
  const quad = (cx, cy, ex, ey) => {
    out.push(['C', ...T(x + (2 / 3) * (cx - x), y + (2 / 3) * (cy - y)), ...T(ex + (2 / 3) * (cx - ex), ey + (2 / 3) * (cy - ey)), ...T(ex, ey)]);
    qx = cx; qy = cy; x = ex; y = ey;
  };
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
    switch (cmd) {
      case 'M': x = n(); y = n(); sx = x; sy = y; out.push(['M', ...T(x, y)]); cmd = 'L'; break;
      case 'L': x = n(); y = n(); out.push(['L', ...T(x, y)]); break;
      case 'H': x = n(); out.push(['L', ...T(x, y)]); break;
      case 'V': y = n(); out.push(['L', ...T(x, y)]); break;
      case 'Q': quad(n(), n(), n(), n()); continue;
      case 'T': quad(2 * x - qx, 2 * y - qy, n(), n()); continue;
      case 'C': { const a = [n(), n(), n(), n(), n(), n()]; out.push(['C', ...T(a[0], a[1]), ...T(a[2], a[3]), ...T(a[4], a[5])]); [, , , , x, y] = a; break; }
      case 'Z': case 'z': out.push(['Z']); x = sx; y = sy; break;
      default: i += 1;
    }
    qx = x; qy = y;
  }
}
function parseTransform(s) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, name, args] of (s ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) {
    const a = args.split(/[\s,]+/).map(Number);
    if (name === 'translate') m = mul(m, [1, 0, 0, 1, a[0], a[1] ?? 0]);
    else if (name === 'scale') m = mul(m, [a[0], 0, 0, a[1] ?? a[0], 0, 0]);
    else if (name === 'matrix') m = mul(m, a);
    else if (name === 'rotate') { const c = Math.cos((a[0] * Math.PI) / 180), q = Math.sin((a[0] * Math.PI) / 180); m = mul(m, [c, q, -q, c, 0, 0]); }
  }
  return m;
}
function walk(node, m0, res, clip) {
  const kind = adaptor.kind(node);
  if (kind === '#text' || kind === '#comment') return;
  const at = (k) => adaptor.getAttribute(node, k);
  const m = at('transform') ? mul(m0, parseTransform(at('transform'))) : m0;
  if (at('data-mjx-error')) res.error = at('data-mjx-error');
  if (kind === 'path') { parseD(at('d') ?? '', m, clip && kindClip(clip, at('transform')), res.items); return; }
  if (kind === 'rect') {
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(at(k) ?? 0));
    if (at('fill') !== 'none' && w && h) parseD(`M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`, m, null, res.items);
    return;
  }
  if (kind === 'text') {
    const p = m;
    res.raw.push({ s: adaptor.textContent(node), m: p, bold: /bold/.test(at('data-variant') ?? ''), italic: /italic/.test(at('data-variant') ?? '') });
    return;
  }
  let inner = m, c = clip;
  if (kind === 'svg' && at('viewBox')) { // a stretched bracket or root sign, cut to its box
    const [vx, vy, vw, vh] = at('viewBox').split(/\s+/).map(Number);
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => parseFloat(at(k) ?? 0));
    inner = mul(m, [w / vw, 0, 0, h / vh, x - (vx * w) / vw, y - (vy * h) / vh]);
    c = [vx, vy, vx + vw, vy + vh];
  }
  for (const k of adaptor.childNodes(node)) walk(k, inner, res, c);
}
/** The clip box in the coordinates of a path that has its own scale. */
function kindClip(clip, transform) {
  const [a, , , d, e, f] = parseTransform(transform);
  const xs = [(clip[0] - e) / a, (clip[2] - e) / a], ys = [(clip[1] - f) / d, (clip[3] - f) / d];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

const boxes = new Map();
export const texErrors = new Map(); // label → message
/** One unbreakable piece, in ems: { items, raw, w, h, d }. */
function box(tex, source) {
  let b = boxes.get(tex);
  if (b) return b;
  if (boxes.size > 6000) boxes.clear();
  const res = { items: [], raw: [], error: null };
  try {
    const node = engine().convert(tex, { display: false, em: 16, ex: 8, containerWidth: 1e7 });
    const svg = adaptor.firstChild(node);
    const [, vy, vw, vh] = adaptor.getAttribute(svg, 'viewBox').split(/\s+/).map(Number);
    for (const k of adaptor.childNodes(svg)) walk(k, [1e-3, 0, 0, -1e-3, 0, 0], res, null); // now y is up again
    b = { ...res, w: vw / 1000, h: -vy / 1000, d: (vh + vy) / 1000 };
  } catch (e) { res.error = e.message; }
  if (res.error || !b) {
    if (tex.startsWith('\\text{\\unicode')) return { items: [], raw: [], w: 0, h: 0, d: 0 };
    texErrors.set(source, res.error);
    b = { items: [], raw: [{ s: source, m: [1e-3, 0, 0, 1e-3, 0, 0] }], w: source.length * 0.5, h: 0.7, d: 0.2 };
  }
  boxes.set(tex, b);
  return b;
}

/* ---------- text mode ---------- */
const ACCENTS = { '\u0300': '`', '\u0301': "'", '\u0302': '^', '\u0303': '~', '\u0308': '"', '\u0304': '=', '\u0307': '.', '\u0306': 'u', '\u030c': 'v', '\u030b': 'H' };
const COMMON = { 'ß': '\\unicode{xDF}', '–': '--', '—': '---', '“': '``', '”': "''", '„': '\\unicode{x201E}', '’': "'", '‘': '`', '°': '$^\\circ$', '×': '$\\times$', '·': '$\\cdot$', '±': '$\\pm$', 'µ': '$\\mu$', 'μ': '$\\mu$', '−': '$-$', '²': '$^2$', '³': '$^3$', '…': '...', '√': '$\\sqrt{}$', '≤': '$\\leq$', '≥': '$\\geq$', '≈': '$\\approx$', '→': '$\\rightarrow$', '∞': '$\\infty$' };
for (const [i, g] of ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'o', 'pi', 'rho', 'varsigma', 'sigma', 'tau', 'upsilon', 'phi', 'chi', 'psi', 'omega'].entries()) COMMON[String.fromCharCode(0x3b1 + i)] ??= g === 'o' ? '$o$' : `$\\${g}$`;
for (const [c, g] of Object.entries({ Γ: 'Gamma', Δ: 'Delta', Θ: 'Theta', Λ: 'Lambda', Ξ: 'Xi', Π: 'Pi', Σ: 'Sigma', Φ: 'Phi', Ψ: 'Psi', Ω: 'Omega' })) COMMON[c] = `$\\${g}$`;
const SIZES = Object.keys(TEXT_SIZES);
const SKIP = { bigskip: 12, medskip: 6, smallskip: 3 };
const SYMBOLS = { copyright: '\\unicode{xA9}', textcopyright: '\\unicode{xA9}', textregistered: '\\unicode{xAE}', textdegree: '$^\\circ$', textmu: '$\\mu$', textohm: '$\\Omega$', ldots: '...', dots: '...', textbackslash: '$\\backslash$', ss: '\\unicode{xDF}', o: '\\unicode{xF8}', O: '\\unicode{xD8}', ae: '\\unicode{xE6}', AE: '\\unicode{xC6}', aa: '\\r{a}', AA: '\\r{A}', S: '\\unicode{xA7}', LaTeX: '$\\LaTeX$', TeX: '$\\TeX$', textendash: '--', textemdash: '---', euro: '\\unicode{x20AC}' };

function group(s, i) { // text of {...} that starts at i, or one character
  while (s[i] === ' ') i += 1;
  if (s[i] !== '{') return s[i] === '\\' ? [/^\\([a-zA-Z]+|.)/.exec(s.slice(i))[0], i + /^\\([a-zA-Z]+|.)/.exec(s.slice(i))[0].length] : [s[i] ?? '', i + 1];
  let depth = 0;
  for (let j = i; j < s.length; j += 1) {
    if (s[j] === '\\') { j += 1; continue; }
    if (s[j] === '{') depth += 1;
    if (s[j] === '}' && (depth -= 1) === 0) return [s.slice(i + 1, j), j + 1];
  }
  return [s.slice(i + 1), s.length];
}
const wrapStyle = (t, st) => {
  let r = t;
  if (st.tt) r = `\\texttt{${r}}`;
  if (st.sf) r = `\\textsf{${r}}`;
  if (st.it) r = `\\textit{${r}}`;
  if (st.bf) r = `\\textbf{${r}}`;
  return `\\text{${r}}`;
};

/** Splits a label into boxes, spaces and breaks. Sizes are in points. */
function itemise(source, base) {
  const out = [];
  let word = '';
  const flush = (st) => { if (word) { out.push({ box: box(wrapStyle(word, st), source), size: st.size }); word = ''; } };
  const math = (tex, st) => out.push({ box: box(st.bf ? `\\boldsymbol{${tex}}` : tex, source), size: st.size });
  const run = (s, style) => {
    let st = { ...style };
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) {
        flush(st);
        const m = /^\s+/.exec(s.slice(i))[0];
        out.push(/\n\s*\n/.test(m) ? { par: true } : { space: (st.bf ? 0.383 : 0.333) * st.size });
        i += m.length;
      } else if (c === '~') { flush(st); out.push({ kern: 0.333 * st.size }); i += 1; } else if (c === '$') {
        flush(st);
        const dbl = s[i + 1] === '$';
        let j = i + (dbl ? 2 : 1);
        const from = j;
        while (j < s.length && s[j] !== '$') j += s[j] === '\\' ? 2 : 1;
        const tex = s.slice(from, j);
        if (tex.trim()) math(dbl ? `\\displaystyle ${tex}` : tex, st);
        i = j + (dbl ? 2 : 1);
      } else if (c === '{') { const [g, j] = group(s, i); flush(st); run(g, st); i = j; } else if (c === '}') i += 1;
      else if (c === '%') { while (i < s.length && s[i] !== '\n') i += 1; } else if (c === '\\') {
        const m = /^\\([a-zA-Z]+|[\s\S])/.exec(s.slice(i)) ?? ['\\', ''];
        const name = m[1];
        let j = i + m[0].length;
        if (/[a-zA-Z]/.test(name)) while (s[j] === ' ') j += 1;
        const styled = (extra) => { flush(st); const [g, k] = group(s, j); run(g, { ...st, ...extra }); j = k; };
        if (name === '\\' || name === 'newline' || name === 'linebreak') { flush(st); out.push({ br: true }); } else if (name === 'par') { flush(st); out.push({ par: true }); } else if (name in SKIP) { flush(st); out.push({ par: true, skip: SKIP[name] }); } else if (SIZES.includes(name)) { flush(st); st = { ...st, size: TEXT_SIZES[name] * (base / 10) }; } else if (['bf', 'bfseries'].includes(name)) { flush(st); st = { ...st, bf: true }; } else if (['it', 'itshape', 'em', 'sl', 'slshape'].includes(name)) { flush(st); st = { ...st, it: true }; } else if (['rm', 'rmfamily', 'normalfont', 'mdseries', 'upshape'].includes(name)) { flush(st); st = { size: st.size }; } else if (['tt', 'ttfamily'].includes(name)) { flush(st); st = { ...st, tt: true }; } else if (['sf', 'sffamily'].includes(name)) { flush(st); st = { ...st, sf: true }; } else if (name === 'textbf') styled({ bf: true });
        else if (['textit', 'emph', 'textsl'].includes(name)) styled({ it: true });
        else if (name === 'texttt') styled({ tt: true });
        else if (name === 'textsf') styled({ sf: true });
        else if (['textrm', 'text', 'mbox', 'hbox', 'textnormal'].includes(name)) styled({ bf: false, it: false });
        else if (name === ' ') { flush(st); out.push({ space: 0.333 * st.size }); } else if ([',', ';', ':', '!', 'quad', 'qquad', 'enspace', 'thinspace'].includes(name)) { flush(st); out.push({ kern: { ',': 0.167, thinspace: 0.167, ':': 0.222, ';': 0.278, '!': -0.167, quad: 1, qquad: 2, enspace: 0.5 }[name] * st.size }); } else if (name === '(' || name === '[') {
          flush(st);
          const end = s.indexOf(name === '(' ? '\\)' : '\\]', j);
          math(s.slice(j, end < 0 ? s.length : end), st);
          j = end < 0 ? s.length : end + 2;
        } else if (['noindent', 'indent', 'centering', 'raggedright', 'raggedleft', 'protect', 'null', '/', 'strut', 'vfill', 'hfill', 'sloppy', 'displaystyle', 'selectfont'].includes(name)) { /* no effect here */ } else if (['vspace', 'hspace'].includes(name)) {
          flush(st);
          const [g, k] = group(s, s[j] === '*' ? j + 1 : j);
          const q = /(-?[\d.]+)\s*(cm|mm|pt|em|ex|in)?/.exec(g);
          const v = q ? Number(q[1]) * { cm: 28.45, mm: 2.845, pt: 1, em: st.size, ex: st.size * 0.43, in: 72.27 }[q[2] ?? 'pt'] : 0;
          out.push(name === 'vspace' ? { par: true, skip: v } : { kern: v });
          j = k;
        } else if (name in SYMBOLS) {
          if (SYMBOLS[name].startsWith('$')) { flush(st); math(SYMBOLS[name].slice(1, -1), st); } else word += SYMBOLS[name];
          if (s[j] === '{' && s[j + 1] === '}') j += 2;
        } else if ('#$%&_{}'.includes(name)) word += `\\${name}`;
        else if ('`\'^"~=.'.includes(name) || ['c', 'v', 'u', 'H', 'r', 'k'].includes(name)) { const [g, k] = group(s, j); word += `\\${name}{${g}}`; j = k; } else { flush(st); const more = []; while (s[j] === '{') { const [g, k] = group(s, j); more.push(`{${g}}`); j = k; } math(m[0] + more.join(''), st); }
        i = j;
      } else {
        const ch = String.fromCodePoint(s.codePointAt(i));
        i += ch.length;
        if (ch in COMMON) { if (COMMON[ch].startsWith('$')) { flush(st); math(COMMON[ch].slice(1, -1), st); } else word += COMMON[ch]; } else if (ch > '\x7f') {
          const [b, acc] = ch.normalize('NFD');
          if (acc && ACCENTS[acc] && b < '\x7f') word += `\\${ACCENTS[acc]}{${b}}`;
          else { flush(st); out.push({ box: { items: [], raw: [{ s: ch, m: [1e-3, 0, 0, 1e-3, 0, 0], ...st }], w: /[\u1100-\u{3fffd}]/u.test(ch) ? 1 : 0.55, h: 0.75, d: 0.2 }, size: st.size }); }
        } else if (ch === '^' || ch === '_' || ch === '&' || ch === '#') word += ch === '^' ? '\\unicode{x5E}' : `\\${ch}`;
        else word += ch;
      }
    }
    flush(st);
  };
  run(source, { size: base });
  return out;
}

/** Digits are by far the most common labels, so they are put together from single glyphs. */
const NUMERAL = /^\s*\$?\s*(-?)([\d.]+)\s*\$?(\s*)$/;
function lineOf(items) { // one line: positions and extent, in points
  let x = 0, h = 0, d = 0;
  const parts = [];
  for (const t of items) {
    if (t.box) {
      parts.push({ box: t.box, x, size: t.size });
      x += t.box.w * t.size;
      h = Math.max(h, t.box.h * t.size);
      d = Math.max(d, t.box.d * t.size);
    } else x += t.space ?? t.kern ?? 0;
  }
  return { parts, w: x, h, d };
}

function setParagraphs(items, width, flush, base) {
  const lines = [];
  let cur = [], w = 0, skip = 0, sizeMax = 0;
  const strip = (l) => { while (l.length && l.at(-1).space !== undefined) l.pop(); return l; };
  const end = () => {
    const l = lineOf(strip(cur));
    if (cur.length) { lines.push({ ...l, skip, lead: 1.2 * (sizeMax || base) }); skip = 0; }
    cur = []; w = 0; sizeMax = 0;
  };
  // words are the runs between spaces
  for (let i = 0; i < items.length; i += 1) {
    const t = items[i];
    if (t.par || t.br) { end(); if (t.br && items[i - 1]?.br) skip += 1.2 * base; skip += t.skip ?? 0; continue; }
    if (t.space !== undefined) { if (cur.length) { cur.push(t); w += t.space; } continue; }
    const run = [];
    let rw = 0;
    while (i < items.length && (items[i].box || items[i].kern !== undefined)) { run.push(items[i]); rw += items[i].box ? items[i].box.w * items[i].size : items[i].kern; i += 1; }
    i -= 1;
    if (cur.length && w + rw > width + 0.01) end();
    cur.push(...run);
    w += rw;
    sizeMax = Math.max(sizeMax, ...run.map((q) => q.size ?? 0));
  }
  end();
  const parts = [];
  let y = 0;
  lines.forEach((l, i) => {
    if (i) { const p = lines[i - 1]; y -= l.skip + Math.max(l.lead, p.d + l.h + 1); }
    const x0 = (width - l.w) * (flush ?? 0);
    l.parts.forEach((q) => parts.push({ ...q, x: q.x + x0, y }));
  });
  return { parts, w: width, h: lines[0]?.h ?? 0, d: lines.length ? lines.at(-1).d - y : 0 };
}

const cache = new Map();
/**
 * Sets a label. Returns { items, raw, w, h, d } in cm with the reference point at
 * the origin and y pointing up; `items` are outlines to fill.
 */
export function setText(op) {
  const width = op.width ?? null;
  const key = `${op.size ?? ''}|${op.halign ?? ''}|${op.flush ?? ''}|${op.valign === undefined ? '' : op.valign}|${op.vshift ?? ''}|${width ?? ''}|${op.mathmode ? 'm' : ''}|${op.s}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 6000) cache.clear();
  const base = TEXT_SIZES[op.size ?? 'normalsize'];
  let set;
  const num = !op.mathmode && NUMERAL.exec(op.s);
  if (num && (op.s.includes('$') || !num[1]) && width === null) {
    const items = [...(num[1] ? [{ box: box('-', '-'), size: base }] : []), ...[...num[2]].map((c) => ({ box: box(c === '.' ? '.' : c, c), size: base })), ...(num[3] ? [{ space: 0.333 * base }] : [])];
    set = lineOf(items);
  } else {
    const src = op.mathmode ? `$${op.s}$` : op.s;
    const items = itemise(src, base);
    if (width === null) {
      while (items.length && items[0].space !== undefined) items.shift();
      set = lineOf(items.map((t) => (t.par || t.br ? { space: 0 } : t)));
    } else set = setParagraphs(items, width / PT, op.flush ?? 0, base);
  }
  const w = set.w * PT, h = set.h * PT, d = set.d * PT;
  let dy = 0;
  if (op.valign != null) dy = -((1 - op.valign) * h - op.valign * d);
  if (op.vshift != null) dy = -op.vshift * base * PT;
  const dx = -(op.halign ?? 0) * w;
  const out = { items: [], raw: [], w, h, d, box: [dx, dy - d, dx + w, dy + h] };
  for (const p of set.parts) {
    const k = p.size * PT, x = p.x * PT + dx, y = (p.y ?? 0) * PT + dy;
    for (const it of p.box.items) {
      const q = [it[0]];
      for (let i = 1; i < it.length; i += 2) q.push(it[i] * k + x, it[i + 1] * k + y);
      out.items.push(q);
    }
    for (const r of p.box.raw) out.raw.push({ ...r, x: r.m[4] * k + x, y: r.m[5] * k + y, size: k * Math.hypot(r.m[0], r.m[1]) * 1000 });
  }
  cache.set(key, out);
  return out;
}
export const textMatrix = (op) => (op.trafo ? [op.trafo[0], op.trafo[1], op.trafo[2], op.trafo[3], op.trafo[4] + op.x, op.trafo[5] + op.y] : [1, 0, 0, 1, op.x, op.y]);
