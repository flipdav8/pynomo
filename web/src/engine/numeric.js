// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Small numeric helpers: matrices, line sampling and Nelder-Mead minimisation.
import { NomoError } from './pyx.js';

export const pow10 = (n) => (Number.isInteger(n) ? Number(`1e${n}`) : 10 ** n);
export const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** 3x3 matrices in row order: [alpha1, beta1, gamma1, alpha2, ... gamma3]. */
export function matMul(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6];
  }
  return o;
}
export const applyX = (m, x, y) => (m[0] * x + m[1] * y + m[2]) / (m[6] * x + m[7] * y + m[8]);
export const applyY = (m, x, y) => (m[3] * x + m[4] * y + m[5]) / (m[6] * x + m[7] * y + m[8]);

/** Solves A x = b by Gaussian elimination with partial pivoting. */
export function solveLinear(A, b, what = 'the transformation') {
  const n = b.length;
  const m = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c += 1) {
    let p = c;
    for (let r = c + 1; r < n; r += 1) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (!(Math.abs(m[p][c]) > 1e-300)) throw new NomoError(`Cannot compute ${what}: the points that define it are degenerate.`);
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r += 1) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      if (f) for (let k = c; k <= n; k += 1) m[r][k] -= f * m[c][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/**
 * Projective transformation that takes four points to four points.
 * `from` and `to` are [[x, y], ...]. Rows are written as in Allcock, eq. 37a.
 */
export function fourPointTransform(from, to, h = [1, 1, 1, 1]) {
  const A = [], b = [];
  from.forEach(([x, y], i) => {
    const [X, Y] = to[i];
    A.push([x, y, h[i], 0, 0, 0, -X * x, -X * y], [0, 0, 0, x, y, h[i], -Y * x, -Y * y]);
    b.push(X * h[i], Y * h[i]);
  });
  // gamma3 = 1 fails only when the origin maps to infinity; shift the origin if so
  try {
    const s = solveLinear(A, b);
    if (s.every(Number.isFinite) && Math.max(...s.map(Math.abs)) < 1e12) return [...s, 1];
  } catch { /* try again with a shifted origin */ }
  if (h.some((q) => q !== 1)) return homogeneousFit(from, to, h);
  const [cx, cy] = [0, 1].map((k) => from.reduce((t, p) => t + p[k], 0) / 4);
  const s = fourPointTransformAt(from, to, cx, cy);
  return matMul(s, [1, 0, -cx, 0, 1, -cy, 0, 0, 1]);
}
function fourPointTransformAt(from, to, cx, cy) {
  const A = [], b = [];
  from.forEach(([x0, y0], i) => {
    const x = x0 - cx, y = y0 - cy, [X, Y] = to[i];
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y], [0, 0, 0, x, y, 1, -Y * x, -Y * y]);
    b.push(X, Y);
  });
  return [...solveLinear(A, b), 1];
}
function homogeneousFit(from, to, h) {
  // alpha1 = -1 fixed, as in the original
  const A = [], b = [];
  from.forEach(([f, g], i) => {
    const [X, Y] = to[i], q = h[i];
    A.push([g, q, 0, 0, 0, -X * f, -X * g, -X * q], [0, 0, f, g, q, -Y * f, -Y * g, -Y * q]);
    b.push(f, 0);
  });
  return [-1, ...solveLinear(A, b)];
}

/** Checks a value coming from a user function. */
export function finite(v, u, where) {
  const n = typeof v === 'boolean' ? Number(v) : v;
  if (typeof n !== 'number') throw new NomoError(`The function returned ${n === null || n === undefined ? 'nothing' : 'something that is not a number'} at ${u}.`, where);
  if (!Number.isFinite(n)) {
    throw new NomoError(`The function has no finite value at ${Number(u).toPrecision(6).replace(/\.?0+$/, '')}. Check the scale's range.`, where);
  }
  return n;
}

// fixed pseudo-random pairs, so that the same input always gives the same picture
const PAIRS = [];
{
  let s = 12345;
  const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 100; i += 1) PAIRS.push([next(), next()]);
}

/**
 * Samples the curve (f(u), g(u)) in about `sections` steps of equal length.
 * Returns [{x, y, u}], including both ends.
 */
export function sampleCurve(f, g, start, stop, sections = 350, sectionLength = null) {
  let [a, b] = start <= stop ? [start, stop] : [stop, start];
  const range = b - a;
  const at = (u) => ({ x: f(u), y: g(u), u });
  const first = at(a), last = at(b);
  if (!(range > 0)) return [first, last];
  let step = sectionLength;
  if (step == null) {
    let len = Math.hypot(first.x - last.x, first.y - last.y);
    for (const [p, q] of PAIRS) {
      const A = a + p * range, B = a + q * range;
      len = Math.max(len, Math.hypot(f(A) - f(B), g(A) - g(B)));
    }
    step = len / sections;
  }
  const out = [first];
  const maxDu = range / 60, minDu = range / 40000, h = range * 1e-7;
  let cur = first;
  while (cur.u < b) {
    const e = cur.u + h <= b ? h : -h;
    const dl = Math.hypot(f(cur.u + e) - cur.x, g(cur.u + e) - cur.y);
    let du = dl > 0 ? (h * step) / dl : maxDu;
    if (!Number.isFinite(du) || du > maxDu) du = maxDu;
    let next;
    for (;;) {
      du = Math.max(du, minDu);
      if (cur.u + du >= b - minDu * 0.01) { du = b - cur.u; }
      next = du === b - cur.u ? last : at(cur.u + du);
      if (du <= minDu || step <= 0 || Math.hypot(next.x - cur.x, next.y - cur.y) <= 2 * step) break;
      du /= 2;
    }
    out.push(next);
    cur = next;
  }
  return out;
}

/** Nelder-Mead with the same start simplex and stopping rule as scipy.optimize.fmin. */
export function fmin(func, x0, { xtol = 1e-4, ftol = 1e-4, maxiter = 200 * x0.length } = {}) {
  const n = x0.length;
  const F = (x) => { const v = func(x); return Number.isNaN(v) ? 1e10 : v; };
  let sim = [x0.slice()];
  for (let k = 0; k < n; k += 1) {
    const y = x0.slice();
    y[k] = y[k] !== 0 ? 1.05 * y[k] : 0.00025;
    sim.push(y);
  }
  let s = sim.map((x) => ({ x, v: F(x) }));
  const sort = () => s.sort((p, q) => p.v - q.v);
  sort();
  for (let it = 1; it < maxiter; it += 1) {
    const dx = Math.max(...s.slice(1).flatMap((p) => p.x.map((q, i) => Math.abs(q - s[0].x[i]))));
    const dv = Math.max(...s.slice(1).map((p) => Math.abs(p.v - s[0].v)));
    if (dx <= xtol && dv <= ftol) break;
    const bar = s[0].x.map((_, i) => s.slice(0, -1).reduce((t, p) => t + p.x[i], 0) / n);
    const worst = s[n];
    const point = (c) => { const x = bar.map((q, i) => (1 + c) * q - c * worst.x[i]); return { x, v: F(x) }; };
    const r = point(1);
    let shrink = false;
    if (r.v < s[0].v) {
      const e = point(2);
      s[n] = e.v < r.v ? e : r;
    } else if (r.v < s[n - 1].v) s[n] = r;
    else if (r.v < worst.v) {
      const c = point(0.5);
      if (c.v <= r.v) s[n] = c; else shrink = true;
    } else {
      const c = point(-0.5);
      if (c.v < worst.v) s[n] = c; else shrink = true;
    }
    if (shrink) {
      const best = s[0];
      s = s.map((p, i) => { if (!i) return p; const x = p.x.map((q, k) => best.x[k] + 0.5 * (q - best.x[k])); return { x, v: F(x) }; });
    }
    sort();
  }
  return s[0].x;
}

/** Root-find-by-minimising used for contour ends: exact when the target is reached. */
export function fminRoot(func, x0) {
  const [x] = fmin(([q]) => { const d = func(q); return d * d; }, [x0], { xtol: 1e-10, ftol: 1e-18, maxiter: 400 });
  return x;
}
