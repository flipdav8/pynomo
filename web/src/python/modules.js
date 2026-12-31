// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// The modules a script can import: small stand-ins for numpy, math, scipy and
// pynomo itself, and the drawing part of PyX.
import { PyError } from './parser.js';
import { pyx } from '../engine/pyx.js';

/** Object with a fixed set of attributes, such as a pynomo block in a script. */
export class Opaque {
  constructor(props) { this.props = props; }
  attr(name, line) {
    if (Object.hasOwn(this.props, name)) return this.props[name];
    throw new PyError(`"${name}" is not available in the web version.`, line, 'AttributeError');
  }
  setAttr(name, v) { this.props[name] = v; }
}

/* ---------- arrays ---------- */
const wrapA = (v) => (Array.isArray(v) ? new NDArray(v) : v);
const raw = (v) => (v instanceof NDArray ? v.data : v);
const deep = (v, f) => (Array.isArray(v) ? v.map((q) => deep(q, f)) : f(v));
const flat = (v) => (Array.isArray(raw(v)) ? raw(v).flat(Infinity).map(raw) : [v]);

export class NDArray {
  constructor(data) { this.data = data.map(raw); }
  items() { return this.data.map(wrapA); }
  index(i) {
    if (Array.isArray(i)) return i.reduce((a, k) => (a instanceof NDArray ? a.index(k) : undefined), this);
    if (i instanceof NDArray) return new NDArray(typeof i.data[0] === 'boolean' ? this.data.filter((_, k) => i.data[k]) : i.data.map((k) => this.data.at(k)));
    const v = this.data.at(i);
    return v === undefined ? undefined : wrapA(v);
  }
  setIndex(i, v) {
    if (Array.isArray(i)) { const last = i.at(-1); i.slice(0, -1).reduce((a, k) => a.at(k), this.data)[last] = raw(v); } else this.data[i < 0 ? i + this.data.length : i] = raw(v);
  }
  attr(name) {
    switch (name) {
      case 'tolist': return () => deep(this.data, (v) => v);
      case 'size': return flat(this).length;
      case 'ndim': { let n = 0; for (let d = this.data; Array.isArray(d); d = d[0]) n += 1; return n; }
      case 'shape': { const s = []; for (let d = this.data; Array.isArray(d); d = d[0]) s.push(d.length); return s; }
      case 'T': return Array.isArray(this.data[0]) ? new NDArray(this.data[0].map((_, i) => this.data.map((r) => r[i]))) : this;
      case 'astype': return (t) => new NDArray(deep(this.data, (v) => t(v)));
      case 'copy': return () => new NDArray(deep(this.data, (v) => v));
      case 'flatten': case 'ravel': return () => new NDArray(flat(this));
      case 'mean': case 'sum': case 'min': case 'max': case 'std': case 'cumsum': return () => numpy[name](this);
      default: return undefined;
    }
  }
  toString() { return `[${this.data.map((v) => (Array.isArray(v) ? new NDArray(v) : v)).join(' ')}]`; }
}
export const asArray = (v) => (v instanceof NDArray ? v : new NDArray(Array.isArray(v) ? v : [v]));

function both(f, a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length === b.length) return a.map((v, i) => both(f, v, b[i]));
    if (a.length === 1) return b.map((v) => both(f, a[0], v));
    if (b.length === 1) return a.map((v) => both(f, v, b[0]));
    throw new Error(`Arrays of ${a.length} and ${b.length} values do not fit together.`);
  }
  if (Array.isArray(a)) return a.map((v) => both(f, v, b));
  if (Array.isArray(b)) return b.map((v) => both(f, a, v));
  return f(Number(a), Number(b));
}
export const broadcast = (f, a, b) => wrapA(both(f, raw(a), raw(b)));

const checkNum = (v) => {
  if (typeof v !== 'number' && typeof v !== 'boolean') throw new Error(`Expected a number but got ${v === null ? 'None' : `"${v}"`}.`);
  return Number(v);
};
const ufunc = (f) => (x) => (typeof x === 'number' ? f(x) : x instanceof NDArray || Array.isArray(x) ? new NDArray(deep(raw(x), (v) => f(v))) : f(checkNum(x)));
const ufunc2 = (f) => (a, b) => (typeof a === 'number' && typeof b === 'number' ? f(a, b) : broadcast(f, a, b));
const D = 180 / Math.PI;
const roundEven = (x) => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; };
export function pyRound(x, n = 0) {
  if (!n) return roundEven(x);
  if (n > 0) return Number(checkNum(x).toFixed(Math.min(100, n)));
  const p = 10 ** -n;
  return roundEven(x / p) * p;
}

const f1 = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  exp: Math.exp, expm1: Math.expm1, log10: Math.log10, log2: Math.log2, log1p: Math.log1p, sqrt: Math.sqrt,
  degrees: (x) => x * D, radians: (x) => x / D, floor: Math.floor, ceil: Math.ceil, trunc: Math.trunc,
};
const count = (n, line) => { if (!(n <= 2e5)) throw new PyError('This list is too long.', line, 'MemoryError'); return Math.max(0, n); };
function arange(a, b = null, step = 1) {
  const [start, stop] = b === null ? [0, a] : [a, b];
  return new NDArray(Array.from({ length: count(Math.ceil((stop - start) / step - 1e-12)) }, (_, i) => start + i * step));
}
const withKw = (f, names) => Object.assign(f, { $kwargs: names });
const reduce = (f) => (v) => f(flat(v).map(Number));
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const linspace = withKw((a, b, n = 50, endpoint = true) => new NDArray(Array.from({ length: count(n) }, (_, i) => (n === 1 ? a : i === n - 1 && endpoint ? b : a + ((b - a) * i) / (endpoint ? n - 1 : n)))), ['start', 'stop', 'num', 'endpoint']);
const fill = (shape, v) => { const s = Array.isArray(shape) ? shape : [shape]; count(s.reduce((a, b) => a * b, 1)); const mk = (k) => (k === s.length ? v : Array.from({ length: s[k] }, () => mk(k + 1))); return new NDArray(mk(0)); };

const numpy = {
  ...Object.fromEntries(Object.entries(f1).map(([k, f]) => [k, ufunc(f)])),
  log: ufunc(Math.log), arcsin: ufunc(Math.asin), arccos: ufunc(Math.acos), arctan: ufunc(Math.atan), arcsinh: ufunc(Math.asinh), arccosh: ufunc(Math.acosh), arctanh: ufunc(Math.atanh),
  arctan2: ufunc2(Math.atan2), abs: ufunc(Math.abs), absolute: ufunc(Math.abs), fabs: ufunc(Math.abs), sign: ufunc(Math.sign), square: ufunc((x) => x * x), cbrt: ufunc(Math.cbrt),
  deg2rad: ufunc(f1.radians), rad2deg: ufunc(f1.degrees), isnan: ufunc(Number.isNaN), isfinite: ufunc(Number.isFinite),
  power: ufunc2((a, b) => a ** b), hypot: ufunc2(Math.hypot), maximum: ufunc2(Math.max), minimum: ufunc2(Math.min), mod: ufunc2((a, b) => a - b * Math.floor(a / b)),
  add: ufunc2((a, b) => a + b), subtract: ufunc2((a, b) => a - b), multiply: ufunc2((a, b) => a * b), divide: ufunc2((a, b) => a / b),
  round: (x, n = 0) => ufunc((v) => pyRound(v, n))(x), around: (x, n = 0) => ufunc((v) => pyRound(v, n))(x),
  pi: Math.PI, e: Math.E, inf: Infinity, nan: NaN, newaxis: null,
  float64: Number, double: Number, float32: Number, int32: Math.trunc, int64: Math.trunc,
  array: withKw((v) => new NDArray(raw(v)), ['object', 'dtype']), asarray: withKw(asArray, ['a', 'dtype']),
  arange: withKw(arange, ['start', 'stop', 'step', 'dtype']), linspace,
  logspace: withKw((a, b, n = 50, _endpoint = true, base = 10) => new NDArray(linspace(a, b, n).data.map((v) => base ** v)), ['start', 'stop', 'num', 'endpoint', 'base']),
  zeros: withKw((s) => fill(s, 0), ['shape', 'dtype']), ones: withKw((s) => fill(s, 1), ['shape', 'dtype']),
  sum: reduce((l) => l.reduce((a, b) => a + b, 0)), mean: reduce(mean), average: reduce(mean), max: reduce((l) => Math.max(...l)), min: reduce((l) => Math.min(...l)), amax: reduce((l) => Math.max(...l)), amin: reduce((l) => Math.min(...l)),
  std: reduce((l) => { const m = mean(l); return Math.sqrt(mean(l.map((x) => (x - m) ** 2))); }), prod: reduce((l) => l.reduce((a, b) => a * b, 1)),
  cumsum: (v) => { let t = 0; return new NDArray(flat(v).map((x) => (t += x))); },
  concatenate: (l) => new NDArray(l.flatMap((v) => raw(v))), append: (a, b) => new NDArray([...flat(a), ...flat(b)]),
  interp: (x, xp, fp) => ufunc((v) => { const [a, b] = [raw(xp), raw(fp)]; if (v <= a[0]) return b[0]; for (let i = 1; i < a.length; i += 1) if (v <= a[i]) return b[i - 1] + ((b[i] - b[i - 1]) * (v - a[i - 1])) / (a[i] - a[i - 1]); return b.at(-1); })(x),
  where: (c, a, b) => { const A = raw(a), B = raw(b); return Array.isArray(raw(c)) ? new NDArray(raw(c).map((q, i) => (q ? (Array.isArray(A) ? A[i] : A) : (Array.isArray(B) ? B[i] : B)))) : c ? a : b; },
};
numpy.float = Number;
numpy.int = Math.trunc;

const num = (f) => (x) => f(checkNum(x));
const LG = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
const gamma = (z) => {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const t = z - 1 + 7.5;
  return Math.sqrt(2 * Math.PI) * t ** (z - 0.5) * Math.exp(-t) * LG.reduce((a, c, i) => a + c / (z + i), 0.99999999999980993);
};
/** Error function, to about 1e-15 (series for small x, continued fraction beyond). */
function erf(x) {
  const a = Math.abs(x);
  if (a > 6) return Math.sign(x);
  if (a < 2.5) { let s = a, t = a; for (let n = 1; n < 80; n += 1) { t *= (-a * a) / n; s += t / (2 * n + 1); } return (Math.sign(x) * 2 * s) / Math.sqrt(Math.PI); }
  let f = 0;
  for (let k = 60; k > 0; k -= 1) f = k / 2 / (a + f);
  return Math.sign(x) * (1 - Math.exp(-a * a) / (Math.sqrt(Math.PI) * (a + f)));
}
const math = {
  ...Object.fromEntries(Object.entries(f1).map(([k, f]) => [k, num(f)])),
  log: (x, base) => (base === undefined ? Math.log(checkNum(x)) : Math.log(checkNum(x)) / Math.log(base)),
  asin: num(Math.asin), acos: num(Math.acos), atan: num(Math.atan), asinh: num(Math.asinh), acosh: num(Math.acosh), atanh: num(Math.atanh),
  atan2: (a, b) => Math.atan2(a, b), pow: (a, b) => a ** b, fabs: num(Math.abs), hypot: (...a) => Math.hypot(...a), fmod: (a, b) => a % b, copysign: (a, b) => Math.abs(a) * (b < 0 || Object.is(b, -0) ? -1 : 1),
  factorial: (n) => { let r = 1; for (let i = 2; i <= Math.min(n, 171); i += 1) r *= i; return r; }, gamma: num(gamma), erf: num(erf), erfc: num((x) => 1 - erf(x)),
  gcd: (a, b) => { let [p, q] = [Math.abs(a), Math.abs(b)]; while (q) [p, q] = [q, p % q]; return p; },
  isnan: Number.isNaN, isinf: (x) => Math.abs(x) === Infinity, isfinite: Number.isFinite, fsum: (l) => l.reduce((a, b) => a + b, 0),
  pi: Math.PI, e: Math.E, tau: 2 * Math.PI, inf: Infinity, nan: NaN,
};
const constants = {
  pi: Math.PI, c: 299792458, speed_of_light: 299792458, mu_0: 1.25663706127e-6, epsilon_0: 8.8541878188e-12, h: 6.62607015e-34, hbar: 1.054571817e-34, k: 1.380649e-23, Boltzmann: 1.380649e-23,
  e: 1.602176634e-19, elementary_charge: 1.602176634e-19, G: 6.6743e-11, g: 9.80665, R: 8.31446261815324, N_A: 6.02214076e23, Avogadro: 6.02214076e23, sigma: 5.670374419e-8, m_e: 9.1093837139e-31, m_p: 1.67262192595e-27,
  zero_Celsius: 273.15, atm: 101325, bar: 1e5, inch: 0.0254, foot: 0.3048, mile: 1609.344, pound: 0.45359237, psi: 6894.757293168361, eV: 1.602176634e-19, minute: 60, hour: 3600, day: 86400, year: 31536000, degree: Math.PI / 180, calorie: 4.184,
};
const sys = {
  version_info: [3, 12, 0], version: '3.12 (pynomo web)', path: ['.'], argv: ['script.py'], platform: 'web', maxsize: Number.MAX_SAFE_INTEGER,
  exit: () => null, float_info: new Opaque({ epsilon: Number.EPSILON, max: Number.MAX_VALUE, min: 2.2250738585072014e-308 }),
};
const NAMED = [[pyx.color.rgb, 'r g b'], [pyx.color.cmyk, 'c m y k'], [pyx.color.gray, 'gray'], [pyx.color.hsb, 'h s b'], [pyx.color.transparency, 'value'], [pyx.trafo.rotate, 'angle x y'], [pyx.trafo.scale, 'sx sy x y'], [pyx.trafo.translate, 'x y'], [pyx.text.parbox, 'width']];
for (const [f, n] of NAMED) Object.defineProperty(f, '$kwargs', { value: n.split(' '), enumerable: false });
pyx.text.set.$kwargs = ['engine'];
for (const k of ['set', 'preamble', 'reset']) Object.defineProperty(pyx.text[k], '$kwargs', { value: ['a', 'b'], enumerable: false });
Object.defineProperty(pyx.unit.set, '$kwargs', { value: ['uscale', 'vscale', 'wscale', 'xscale', 'defaultunit'], enumerable: false });

const scipy = { ...numpy, constants, special: { gamma: ufunc(gamma), erf: ufunc(erf), erfc: ufunc((x) => 1 - erf(x)) } };
const time = { time: () => Date.now() / 1000, sleep: () => null, strftime: () => '' };
const pynomo = { nomographer: {}, nomo_wrapper: {}, circ_scale: {}, nomo_axis: {} };
const MODULES = {
  numpy, math, scipy, 'scipy.constants': constants, 'scipy.special': scipy.special, sys, time, pyx, pynomo,
  'numpy.random': {}, os: { path: { join: (...a) => a.join('/'), dirname: () => '.', abspath: (p) => p, basename: (p) => p.split('/').at(-1), exists: () => false }, getcwd: () => '.' },
  __future__: { division: true, print_function: true, unicode_literals: true, absolute_import: true },
};
for (const k of Object.keys(pyx)) MODULES[`pyx.${k}`] = pyx[k];
for (const k of Object.keys(pynomo)) MODULES[`pynomo.${k}`] = pynomo[k];
export const pynomoModules = pynomo;

export function moduleFor(name, line) {
  if (Object.hasOwn(MODULES, name)) return MODULES[name];
  throw new PyError(`The module "${name}" is not available in the web version. You can use math, numpy, scipy.constants, pyx and pynomo.`, line, 'ImportError');
}
const HOSTS = new Set(Object.values(MODULES));
export const isModule = (v) => HOSTS.has(v);
