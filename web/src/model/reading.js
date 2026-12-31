// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// Reads values off a finished nomogram: the last values someone set stay put and
// every other scale is solved with index lines.
import { Isopleths, slotCount, slotAtoms, nearest } from '../engine/isopleth.js';
import { GridAtom } from '../engine/blocks.js';

const middle = (atom) => {
  if (atom instanceof GridAtom) { const p = atom.params; return [(p.u_start + p.u_stop) / 2, (p.v_start + p.v_stop) / 2]; }
  const s = atom.samples(); return s[Math.floor(s.length / 2)].u;
};

/** Every value the nomogram shows; scales laid on top of each other are kept once if untitled. */
export function slots(blocks) {
  const out = [], seen = new Set();
  blocks.forEach((b, bi) => {
    const atoms = slotAtoms(b);
    for (let s = 0; s < slotCount(b); s += 1) {
      const atom = atoms[s], contour = b.type === 'type_5' && s === 1;
      const title = contour ? b.box.params.v_title : atom?.params.title || atom?.params.extra_titles?.[0]?.text || '';
      const tagged = atom && [atom.params.tag, atom.params.dtag].some((t) => t && t !== 'none');
      const keys = tagged ? [atom.params.tag, atom.params.dtag].filter((t) => t && t !== 'none').map((t) => `${t}|${title}`) : [];
      const twin = keys.some((k) => seen.has(k));
      keys.forEach((k) => seen.add(k));
      const blind = atom && !(atom instanceof GridAtom) && !atom.params.tick_levels && !atom.params.tick_text_levels && !/manual/.test(atom.params.scale_type ?? '');
      out.push({ id: `${bi}.${s}`, block: bi, slot: s, atom, contour, title, hidden: (blind && !title) || (!title && tagged) || twin, grid: atom instanceof GridAtom });
    }
  });
  if (out.every((q) => q.hidden)) out.forEach((q) => { q.hidden = false; });
  return out;
}

/** The numbers of the first index line stored in the nomogram, as starting values. */
export function initialKnowns(blocks) {
  const out = [];
  blocks.forEach((b, block) => (b.p.isopleth_values?.[0] ?? []).forEach?.((value, slot) => {
    if (typeof value === 'number' || (Array.isArray(value) && value.every((v) => typeof v === 'number'))) out.push({ block, slot, value });
  }));
  return out;
}

/** Solves one reading. Returns { iso, row, used } where `used` are the values that define it. */
export function solveReading(blocks, knowns) {
  const rows = blocks.map((b) => [new Array(slotCount(b)).fill('x')]);
  const used = [];
  let iso = new Isopleths(blocks, rows), row = iso.row(0);
  const tryValue = (k) => {
    if (row[k.block]?.[k.slot] || slotCount(blocks[k.block] ?? {}) <= k.slot || !blocks[k.block]) return;
    rows[k.block][0][k.slot] = k.value;
    iso = new Isopleths(blocks, rows);
    row = iso.row(0);
    used.push(k);
  };
  knowns.forEach(tryValue);
  if (!iso.complete(0)) {
    blocks.forEach((b, block) => slotAtoms(b).forEach((atom, slot) => {
      if (iso.parts.some((p) => p.lines[0].failed)) return;
      if (atom) tryValue({ block, slot, value: middle(atom) });
      else if (b.type === 'type_5') { const v = b.box.params.v_values; tryValue({ block, slot, value: v[Math.floor(v.length / 2)] }); }
    }));
  }
  return { iso, row, used, rows };
}

/** Closest value of a scale or grid to a point on paper. */
export function valueAt(atom, x, y) {
  if (!(atom instanceof GridAtom)) return nearest(atom, x, y).u;
  const p = atom.params;
  let best = [Infinity, p.u_start, p.v_start];
  let [u0, u1, v0, v1] = [p.u_start, p.u_stop, p.v_start, p.v_stop];
  const [ua, ub] = [Math.min(u0, u1), Math.max(u0, u1)], [va, vb] = [Math.min(v0, v1), Math.max(v0, v1)];
  for (let round = 0; round < 5; round += 1) {
    const n = 16;
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= n; j += 1) {
        const u = Math.min(ub, Math.max(ua, u0 + ((u1 - u0) * i) / n)), v = Math.min(vb, Math.max(va, v0 + ((v1 - v0) * j) / n));
        const d = (atom.gridX(u, v) - x) ** 2 + (atom.gridY(u, v) - y) ** 2;
        if (d < best[0]) best = [d, u, v];
      }
    }
    const du = (u1 - u0) / 6, dv = (v1 - v0) / 6;
    [u0, u1, v0, v1] = [best[1] - du, best[1] + du, best[2] - dv, best[2] + dv];
  }
  return [best[1], best[2]];
}

/** A value with no more digits than someone could read off the scale. */
export function readable(atom, u) {
  if (Array.isArray(u)) return u.map((v) => Number(v.toPrecision(4)));
  if (!atom || atom instanceof GridAtom) return Number(u.toPrecision(4));
  const h = Math.abs(u) * 1e-5 || 1e-6;
  const cm = Math.hypot(atom.giveX(u + h) - atom.giveX(u), atom.giveY(u + h) - atom.giveY(u)) / h; // cm per unit
  if (!(cm > 0) || !Number.isFinite(cm)) return Number(u.toPrecision(4));
  const digits = Math.min(10, Math.max(0, Math.ceil(-Math.log10(0.02 / cm))));
  return Number(u.toFixed(digits)) || (u === 0 ? 0 : Number(u.toPrecision(3)));
}

/** Text of isopleth_values for every block with this reading added at the end. */
export function withReading(source, blocks, reading) {
  const lists = blocks.map((b) => (b.p.isopleth_values ?? []).filter(Array.isArray));
  const n = Math.max(...lists.map((l) => l.length));
  const fixed = new Map(reading.used.map((k) => [`${k.block}.${k.slot}`, k.value]));
  const show = (v) => (Array.isArray(v) ? `[${v.map(show).join(', ')}]` : typeof v === 'string' ? `'${v}'` : String(v));
  let src = source;
  blocks.forEach((b, i) => {
    const blank = new Array(slotCount(b)).fill('x');
    const row = blank.map((_, s) => { const v = fixed.get(`${i}.${s}`); return v === undefined ? 'x' : readable(slotAtoms(b)[s], v); });
    const all = [...lists[i], ...Array.from({ length: n - lists[i].length }, () => blank), row];
    src = src.with(src.set(['block_params', i, 'isopleth_values'], `[${all.map(show).join(', ')}]`));
  });
  return src.src;
}
