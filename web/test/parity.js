// Compares a JavaScript drawing with what the original Python drew.
import fs from 'node:fs';
import { runScript } from '../src/python/script.js';
import { nomographer } from '../src/engine/nomographer.js';

const root = new URL('..', import.meta.url);
export const fixtureNames = fs.readdirSync(new URL('test/fixtures', root)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

// the reference measures curves along their control points
const poly = (p, a) => { let L = 0, q = p; for (let i = 0; i < 6; i += 2) { L += Math.hypot(a[i] - q[0], a[i + 1] - q[1]); q = [a[i], a[i + 1]]; } return L; };
function subpaths(path) {
  const out = [];
  let cur = null, at = [0, 0];
  for (const [op, ...a] of path.items) {
    if (op === 'M') { cur = [...a, ...a, 0]; out.push(cur); at = a; } else if (op === 'Z') { cur[4] += Math.hypot(at[0] - cur[0], at[1] - cur[1]); cur[2] = cur[0]; cur[3] = cur[1]; } else {
      cur[4] += op === 'L' ? Math.hypot(a[0] - at[0], a[1] - at[1]) : poly(at, a);
      at = a.slice(-2); cur[2] = at[0]; cur[3] = at[1];
    }
  }
  return out.filter((s) => s[4] > 1e-9);
}
/** Drawing as simple lists that can be matched whatever the order. */
export function normalise(ops, isRef) {
  const lines = [], circles = [], texts = [];
  for (const o of ops) {
    if (o.op === 'text') {
      const angle = isRef ? o.angle ?? 0 : o.trafo ? (Math.atan2(o.trafo[1], o.trafo[0]) * 180) / Math.PI : 0;
      texts.push({ s: o.s, v: [o.x, o.y, angle], extra: `${o.size ?? ''}|${o.halign ?? ''}|${o.valign ?? ''}|${o.width ? Math.round(o.width * 100) : ''}`, o });
    } else {
      const c = isRef ? o.circle : o.path.circle;
      if (c) circles.push({ v: c, kind: o.op });
      else (isRef ? (o.subs ?? []).filter((s) => s[4] > 1e-9) : subpaths(o.path)).forEach((v) => lines.push({ v, kind: o.op, lw: o.lw }));
    }
  }
  return { lines, circles, texts: texts.filter((t) => t.s.trim()) };
}
const near = (a, b, tol) => a.every((q, i) => Math.abs(q - b[i]) <= tol);
function match(ref, got, same) {
  const left = got.slice(), missing = [];
  for (const r of ref) { const i = left.findIndex((g) => same(r, g)); if (i >= 0) left.splice(i, 1); else missing.push(r); }
  return { missing, extra: left };
}
// drawing the same thing twice changes nothing on paper, so only presence counts
const cover = (ref, got, same) => ({ missing: ref.filter((r) => !got.some((g) => same(r, g))), extra: got.filter((g) => !ref.some((r) => same(r, g))) });
const angleNear = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180) < 1;
export function compare(ref, got, tol = 0.02) {
  const r = normalise(ref, true), g = normalise(got, false);
  const flip = ([a, b, c, d, l]) => [c, d, a, b, l];
  return {
    lines: cover(r.lines, g.lines, (a, b) => a.kind === b.kind && (near(a.v, b.v, Math.max(tol, a.v[4] * 0.002)) || near(flip(a.v), b.v, Math.max(tol, a.v[4] * 0.002)))),
    circles: cover(r.circles, g.circles, (a, b) => a.kind === b.kind && near(a.v, b.v, tol)),
    texts: match(r.texts, g.texts, (a, b) => a.s === b.s && a.extra === b.extra && near(a.v.slice(0, 2), b.v, tol) && angleNear(a.v[2], b.v[2])),
    total: { lines: r.lines.length, circles: r.circles.length, texts: r.texts.length },
  };
}
export const readFixture = (n) => JSON.parse(fs.readFileSync(new URL(`test/fixtures/${n}.json`, root), 'utf8'));
export const readExample = (n) => fs.readFileSync(new URL(n.startsWith('extra_') ? `test/scripts/${n}.py` : `../examples/${n}.py`, root), 'utf8');
export function build(n) {
  const { params } = runScript(readExample(n));
  return nomographer(params.at(-1));
}
