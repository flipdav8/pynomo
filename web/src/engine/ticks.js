// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Port of pynomo/nomo_axis.py (tick placement).
import { pow10 } from './numeric.js';

const byNumber = (a, b) => a - b;
const removeFirst = (list, v) => { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); };

export function closestTick(number, divisor) {
  const n = Math.floor(number / divisor);
  let tick = n * divisor;
  let error = Math.abs(tick - number);
  for (const k of [n + 1, n - 1]) {
    if (Math.abs(k * divisor - number) < error) {
      tick = k * divisor;
      error = Math.abs(tick - number);
    }
  }
  return tick;
}

const autoScaleMax = (start, stop, base0, base1, scaleMax) => {
  if (scaleMax != null) return scaleMax;
  const d = base0 != null && base1 != null ? base0 - base1 : start - stop;
  return pow10(Math.ceil(Math.log10(Math.abs(d)) - 0.5));
};

/** Five lists of tick values, from major to minor. */
export function findLinearTicks(start, stop, base0 = null, base1 = null, scaleMax = null) {
  if (start > stop) [start, stop] = [stop, start];
  const lists = [[], [], [], [], []];
  if (start === stop) return lists;
  const max = autoScaleMax(start, stop, base0, base1, scaleMax);
  const tick0 = max / 10, tick4 = max / 1000;
  const startMajor = closestTick(start, tick0) - tick0;
  const steps = Math.min(400000, Math.trunc((stop - startMajor) / tick4 + 2));
  for (let step = 0; step < steps; step += 1) {
    const number = startMajor + step * tick4;
    if (number >= start && number <= stop * (1 + 1e-6)) {
      lists[step % 100 === 0 ? 0 : step % 50 === 0 ? 1 : step % 10 === 0 ? 2 : step % 5 === 0 ? 3 : 4].push(number);
    }
  }
  return lists;
}

/** Three lists of tick values for a plain log scale. */
export function findLogTicks(start, stop) {
  const [min, max] = start < stop ? [start, stop] : [stop, start];
  const lists = [[], [], []];
  const d1 = Math.ceil(Math.log10(max)), d0 = Math.floor(Math.log10(min));
  if (!Number.isFinite(d0) || !Number.isFinite(d1)) return lists;
  for (let d = d0; d <= d1; d += 1) {
    for (const n of [1, 1.2, 1.4, 1.6, 1.8, 2, 2.5, 3, 4, 5, 6, 7, 8, 9]) {
      const u = n * pow10(d);
      if (u >= min && u <= max) lists[n === 1 ? 0 : Number.isInteger(n) ? 1 : 2].push(u);
    }
  }
  return lists;
}

/** Distance between two scale values; positions are cached because they repeat a lot. */
export function makeDistance(f, g) {
  const cache = new Map();
  const at = (u) => {
    let p = cache.get(u);
    if (!p) { p = [f(u), g(u)]; cache.set(u, p); }
    return p;
  };
  return (a, b) => {
    const p = at(a), q = at(b);
    return Math.sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2);
  };
}

function removeInFour(work, upperIn, dist, limit) {
  const upper = upperIn.sort(byNumber);
  let out = work.slice();
  if (!upper.length) return out;
  const lo = upper[0], hi = upper[upper.length - 1];
  for (const [numbers, edge] of [[work.filter((x) => x < lo), lo], [work.filter((x) => x > hi), hi]]) {
    const near = [...numbers, edge].some((y) => numbers.some((x) => x !== y && dist(x, y) < limit));
    if (near) numbers.forEach((n) => removeFirst(out, n));
  }
  const w = out.slice();
  let ui = 0, wi = 0;
  while (w.length > wi + 1) {
    while (w[wi] < lo) wi += 1;
    const d = [];
    if (w.length > wi && upper.length > ui) d.push(dist(upper[ui], w[wi]));
    if (w.length > wi + 1) d.push(dist(w[wi], w[wi + 1]));
    if (w.length > wi + 2) d.push(dist(w[wi + 1], w[wi + 2]));
    if (w.length > wi + 3) d.push(dist(w[wi + 2], w[wi + 3]));
    if (w.length > wi + 3 && upper.length > ui + 1) d.push(dist(w[wi + 3], upper[ui + 1]));
    if (d.length && Math.min(...d) < limit) for (let i = wi; i < wi + 4; i += 1) if (w.length > i) removeFirst(out, w[i]);
    ui += 1;
    wi += 4;
  }
  return out;
}

function removeHalf(work, upperIn, dist, limit) {
  const upper = upperIn.sort(byNumber);
  const out = work.slice();
  if (!work.length || !upper.length) return out;
  const w0 = Math.min(...work);
  const other = w0 < upper[0] ? 1 : w0 > upper[0] ? -1 : 0;
  if (!other) return out;
  work.forEach((v, i) => {
    const d = [];
    for (const k of [i, i + other]) if (k >= 0 && k < upper.length) d.push(dist(upper[k], v));
    if (d.length && Math.min(...d) < limit) removeFirst(out, v);
  });
  return out;
}

/** Linear ticks with those that would come closer than `limit` removed. */
export function findLinearTicksSmart(start, stop, dist, { base0 = null, base1 = null, scaleMax = null, limit = 0.5 } = {}) {
  if (start > stop) [start, stop] = [stop, start];
  const all = findLinearTicks(start, stop, base0, base1, scaleMax);
  const t0 = all[0].slice();
  // drop major ticks, the most crowded first
  for (;;) {
    let best = -1, bestValue = 0;
    for (let i = 1; i < t0.length - 1; i += 1) {
      const d1 = dist(t0[i], t0[i - 1]), d2 = dist(t0[i], t0[i + 1]);
      const d1a = dist(t0[i], t0[i - 1] + 0.01 * (t0[i] - t0[i - 1]));
      const d2a = dist(t0[i], t0[i + 1] + 0.01 * (t0[i] - t0[i + 1]));
      let v1 = d1 > d1a ? d1 : 0, v2 = d2 > d2a ? d2 : 0;
      if (v1 === 0) v1 = v2;
      if (v2 === 0) v2 = v1;
      if ((v1 < limit || v2 < limit) && (v1 > 0 || v2 > 0) && (best < 0 || bestValue > v1 + v2)) {
        best = i;
        bestValue = v1 + v2;
      }
    }
    if (best < 0) break;
    t0.splice(best, 1);
  }
  // put back the ones that fit after all
  const kept = new Set(t0);
  const possible = all[0].filter((v) => !kept.has(v));
  if (t0.length) {
    let min;
    for (;;) {
      let value = null, far = -Infinity;
      t0.sort(byNumber);
      for (const v of possible) {
        let none = true;
        for (const t of t0) {
          const d = dist(v, t), diff = (v - t) * 1e-3;
          if (dist(v - diff, t + diff) < dist(v + diff, t - diff)) {
            if (none || d < min) min = d;
            none = false;
          }
        }
        if (min > limit && min >= far) { far = min; value = v; }
      }
      if (value === null) break;
      t0.push(value);
      removeFirst(possible, value);
    }
  }
  t0.sort(byNumber);
  const [a0, a1, a2, a3, a4] = all;
  return [
    t0,
    removeHalf(a1, a0.slice(), dist, limit),
    removeInFour(a2, [...a0, ...a1], dist, limit),
    removeHalf(a3, [...a0, ...a1, ...a2], dist, limit),
    removeInFour(a4, [...a0, ...a1, ...a2, ...a3], dist, limit),
  ];
}

export function findLogTicksSmart(start, stop, dist, { base0 = null, base1 = null, limit = 0.5 } = {}) {
  const [min, max] = start < stop ? [start, stop] : [stop, start];
  const d1 = Math.ceil(Math.log10(max) - 0.0001), d0 = Math.floor(Math.log10(min) + 0.0001);
  const out = [[], [], [], [], []];
  const add = (t) => {
    out[1].push(...t[0]);
    out[2].push(...t[1]);
    out[3].push(...t[2]);
    out[4].push(...t[3], ...t[4]);
  };
  const first = findLinearTicksSmart(min, Math.min(pow10(d0 + 1), max), dist, { scaleMax: pow10(d0 + 1), limit });
  if (Math.abs(pow10(d0) - min) / min < 1e-6) out[0].push(pow10(d0));
  if (pow10(d0 + 1) <= max) out[0].push(pow10(d0 + 1));
  add(first);
  for (let d = d0 + 1; d < d1; d += 1) {
    const v = pow10(d);
    const t = findLinearTicksSmart(v, Math.min(v * 10, max), dist, { base0, base1, scaleMax: pow10(d + 1), limit });
    if (pow10(d + 1) <= max) out[0].push(pow10(d + 1));
    add(t);
  }
  const majors = new Set(out[0]);
  out[1] = out[1].filter((v) => !majors.has(v));
  out.forEach((l) => l.sort(byNumber));
  return out;
}

function findLogTicksNegativeSmart(start, stop, dist, opts) {
  const t = findLogTicksSmart(-stop, -start, (a, b) => dist(-a, -b), { limit: opts.limit });
  return t.map((l) => l.map((v) => -v).sort(byNumber));
}

/** Smart log ticks for ranges that may be negative or cross zero. */
export function findAnyLogTicksSmart(start, stop, dist, opts, textLimit = opts.limit) {
  if (start > 0 && stop > 0) return findLogTicksSmart(start, stop, dist, opts);
  if (start < 0 && stop < 0) return findLogTicksNegativeSmart(start, stop, dist, opts);
  if (!(start < 0 && stop > 0)) return [[], [], [], [], []];
  const { limit } = opts;
  // find the decade below which labels would touch; that part gets a linear scale
  const inner = (end, sign) => {
    let dec = Math.floor(Math.log10(end));
    let d = 2 * textLimit;
    while (d > textLimit && dec > -300) {
      dec -= 1;
      d = dist(sign * pow10(dec), sign * pow10(dec - 1));
    }
    return dec + 1;
  };
  const sd = inner(-start, -1), ed = inner(stop, 1);
  const neg = findLogTicksNegativeSmart(start, -pow10(sd) * 1.0001, dist, { limit });
  const pos = findLogTicksSmart(pow10(ed) * 1.0001, stop, dist, { limit });
  const mn = findLinearTicksSmart(-pow10(sd), 0, dist, { scaleMax: 10 * pow10(sd), limit });
  const mp = findLinearTicksSmart(0, pow10(ed), dist, { scaleMax: 10 * pow10(ed), limit });
  const lists = [0, 1, 2, 3, 4].map((i) => {
    const l = [...neg[i], ...pos[i], ...(i < 4 ? [...mn[i], ...mp[i]] : [])].sort(byNumber);
    while (l.filter((v) => v === 0).length > 1) l.splice(l.findIndex((v) => v === 0), 1);
    return l;
  });
  const [a, b] = lists;
  if (a.length && b.length) {
    if (a.at(-1) === b.at(-1)) b.pop();
    if (a[0] === b[0]) b.shift();
  }
  return lists;
}

/** Removes labels that have no tick. Skips the neighbour of a removed value, as pynomo does. */
export function removeTextIfNotTick(ticks, texts) {
  const has = new Set(ticks);
  for (let i = 0; i < texts.length; i += 1) if (!has.has(texts[i])) removeFirst(texts, texts[i]);
}

/** +1 or -1: on which side of the axis the ticks go. */
export function determineTurn(f, g, start, stop, side, relative = false) {
  if (relative) return side === 'right' ? 1 : -1;
  const du = (stop - start) * 1e-6;
  const up = g(start + du) - g(start) > 0;
  if (side === 'left') return up ? -1 : 1;
  if (side === 'right') return up ? 1 : -1;
  return 1;
}

/** Unit vector (dx, dy) = d(f, g)/du times turn, and the label angle in degrees. */
export function directionAt(f, g, u, du, turn, fullAngle, extraAngle) {
  const dx = (f(u + du) - f(u)) * turn, dy = (g(u + du) - g(u)) * turn;
  const n = Math.sqrt(dx ** 2 + dy ** 2);
  const ux = n ? dx / n : 0, uy = n ? dy / n : turn;
  let angle = uy !== 0 ? (-Math.atan(ux / uy) * 180) / Math.PI : 0;
  if (fullAngle) {
    if (ux < 0 && uy < 0) angle -= 180;
    if (uy < 0 && ux >= 0) angle += 180;
  }
  return { dx: ux, dy: uy, angle: angle + extraAngle };
}

export function findTickDirections(list, f, g, side, start, stop, { fullAngle = false, extraAngle = 0, relative = false } = {}) {
  const turn = determineTurn(f, g, start, stop, side, relative);
  const n = list.length;
  return list.map((u, i) => {
    const du = u !== list[n - 1] ? (list[i + 1] - u) * 1e-6
      : n > 1 ? (list[n - 1] - list[n - 2]) * 1e-6 : Math.abs(stop - start) * 1e-6;
    return directionAt(f, g, u, du, turn, fullAngle, extraAngle);
  });
}
