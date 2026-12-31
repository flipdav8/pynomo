// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// Runs pynomo scripts in the browser. The syntax tree is turned into closures;
// eval and new Function are never used and scripts only reach the names listed in
// modules.js, so opening someone else's nomogram cannot run foreign JavaScript.
import { PyError, parse, parseExpression } from './parser.js';
import { NomoError, Canvas, Path, isAttr } from '../engine/pyx.js';
import { pyFormat, pyStr, pyRepr, formatSpec } from '../engine/format.js';
import { NDArray, asArray, broadcast, moduleFor, isModule, Opaque } from './modules.js';

export { PyError };

const BUDGET = 3e7; // steps before a script counts as stuck
let steps = 0;
export const resetBudget = () => { steps = 0; };
const tick = (line) => {
  steps += 1;
  if (steps > BUDGET) { steps = 0; throw new PyError('This script runs for too long. Is there an endless loop?', line, 'Timeout'); }
};

class Scope {
  constructor(parent) { this.vars = new Map(); this.parent = parent; this.outer = null; }
  get(name, line) {
    for (let s = this; s; s = s.parent) { const v = s.vars.get(name); if (v !== undefined) return v; }
    throw new PyError(`"${name}" is not defined.`, line, 'NameError');
  }
  has(name) { for (let s = this; s; s = s.parent) if (s.vars.has(name)) return true; return false; }
  set(name, v) {
    const target = this.outer?.get(name);
    (target ?? this).vars.set(name, v === undefined ? null : v);
  }
}
const root = (s) => { let r = s; while (r.parent?.parent) r = r.parent; return r; };

class Break {}
class Continue {}
class Return { constructor(v) { this.v = v; } }
const BREAK = new Break(), CONTINUE = new Continue();

const typeName = (v) => {
  if (v === null || v === undefined) return 'None';
  if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'float';
  if (typeof v === 'string') return 'str';
  if (typeof v === 'boolean') return 'bool';
  if (Array.isArray(v)) return 'list';
  if (v instanceof Map) return 'dict';
  if (v instanceof NDArray) return 'array';
  if (typeof v === 'function') return 'function';
  return 'object';
};
export const truthy = (v) => {
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof Map) return v.size > 0;
  if (v instanceof NDArray) return v.data.length > 0;
  return !!v && !Number.isNaN(v) ? true : Number.isNaN(v);
};
const isPlain = (v) => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

export function iterate(v, line) {
  if (Array.isArray(v)) return v;
  if (v instanceof NDArray) return v.items();
  if (typeof v === 'string') return [...v];
  if (v instanceof Map) return [...v.keys()];
  if (isPlain(v)) return Object.keys(v);
  throw new PyError(`Cannot go through a value of type ${typeName(v)}.`, line, 'TypeError');
}

const NUM = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b,
  '//': (a, b) => Math.floor(a / b), '%': (a, b) => { const r = a % b; return r !== 0 && (r < 0) !== (b < 0) ? r + b : r; },
  '**': (a, b) => a ** b, '&': (a, b) => a & b, '|': (a, b) => a | b, '^': (a, b) => a ^ b,
  '<<': (a, b) => a * 2 ** b, '>>': (a, b) => Math.floor(a / 2 ** b),
};
const isNum = (v) => typeof v === 'number' || typeof v === 'boolean';
function binary(op, a, b, line) {
  if (isNum(a) && isNum(b)) return NUM[op](Number(a), Number(b));
  if (a instanceof NDArray || b instanceof NDArray) {
    try { return broadcast(NUM[op], a, b); } catch (e) { throw new PyError(e.message, line, 'ValueError'); }
  }
  if (op === '+') {
    if (typeof a === 'string' && typeof b === 'string') return a + b;
    if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  }
  if (op === '%' && typeof a === 'string') {
    try { return pyFormat(a, b); } catch (e) { throw new PyError(e.message, line, 'TypeError'); }
  }
  if (op === '*') {
    const [s, n] = isNum(a) ? [b, a] : [a, b];
    if (isNum(n) && (typeof s === 'string' || Array.isArray(s))) {
      const k = Math.max(0, Number(n));
      if (k * s.length > 1e6) throw new PyError('This repeats too often.', line, 'MemoryError');
      return typeof s === 'string' ? s.repeat(k) : Array.from({ length: k }, () => s).flat(1);
    }
  }
  if (op === '|' && a instanceof Map && b instanceof Map) return new Map([...a, ...b]);
  throw new PyError(`Cannot use "${op}" between ${typeName(a)} and ${typeName(b)}.`, line, 'TypeError');
}

export function equal(a, b) {
  if (a === b) return true;
  if (isNum(a) && isNum(b)) return Number(a) === Number(b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && equal(v, b.get(k)));
  return false;
}
export function compareValues(a, b, line) {
  if ((isNum(a) && isNum(b)) || (typeof a === 'string' && typeof b === 'string')) return a < b ? -1 : a > b ? 1 : a === b ? 0 : Number(a) === Number(b) ? 0 : NaN;
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) if (!equal(a[i], b[i])) return compareValues(a[i], b[i], line);
    return a.length - b.length;
  }
  throw new PyError(`Cannot compare ${typeName(a)} with ${typeName(b)}.`, line, 'TypeError');
}
const contains = (c, v, line) => {
  if (typeof c === 'string') return c.includes(String(v));
  if (c instanceof Map) return c.has(v);
  if (isPlain(c)) return Object.hasOwn(c, v);
  return iterate(c, line).some((q) => equal(q, v));
};
const CMP = {
  '<': (a, b, l) => compareValues(a, b, l) < 0, '>': (a, b, l) => compareValues(a, b, l) > 0,
  '<=': (a, b, l) => compareValues(a, b, l) <= 0, '>=': (a, b, l) => compareValues(a, b, l) >= 0,
  '==': equal, '!=': (a, b) => !equal(a, b),
  in: (a, b, l) => contains(b, a, l), 'not in': (a, b, l) => !contains(b, a, l),
  is: (a, b) => a === b, 'is not': (a, b) => a !== b,
};
const NUMCMP = { '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '==': (a, b) => a === b, '!=': (a, b) => a !== b };

/* ---------- methods of built-in types ---------- */
const METHODS = {
  list: {
    append: (l, v) => { l.push(v); return null; }, extend: (l, v) => { l.push(...iterate(v)); return null; },
    insert: (l, i, v) => { l.splice(i, 0, v); return null; }, pop: (l, i = -1) => l.splice(i, 1)[0] ?? null,
    index: (l, v) => l.findIndex((q) => equal(q, v)), count: (l, v) => l.filter((q) => equal(q, v)).length,
    reverse: (l) => { l.reverse(); return null; }, copy: (l) => [...l], clear: (l) => { l.length = 0; return null; },
    remove: (l, v) => { const i = l.findIndex((q) => equal(q, v)); if (i >= 0) l.splice(i, 1); return null; },
    tolist: (l) => [...l],
  },
  dict: {
    get: (d, k, def = null) => (d.has(k) ? d.get(k) : def), keys: (d) => [...d.keys()], values: (d) => [...d.values()],
    items: (d) => [...d].map((e) => [...e]), iteritems: (d) => [...d].map((e) => [...e]), has_key: (d, k) => d.has(k), copy: (d) => new Map(d), clear: (d) => { d.clear(); return null; },
    pop: (d, k, def = null) => { const v = d.has(k) ? d.get(k) : def; d.delete(k); return v; },
    setdefault: (d, k, v = null) => { if (!d.has(k)) d.set(k, v); return d.get(k); },
  },
  str: {
    upper: (s) => s.toUpperCase(), lower: (s) => s.toLowerCase(), strip: (s, c) => stripChars(s, c, 3), lstrip: (s, c) => stripChars(s, c, 1), rstrip: (s, c) => stripChars(s, c, 2),
    replace: (s, a, b) => s.split(a).join(b), split: (s, sep = null) => (sep === null ? s.trim().split(/\s+/).filter(Boolean) : s.split(sep)),
    join: (s, l) => iterate(l).join(s), startswith: (s, p) => s.startsWith(p), endswith: (s, p) => s.endsWith(p), find: (s, p) => s.indexOf(p),
    count: (s, p) => s.split(p).length - 1, zfill: (s, n) => s.padStart(n, '0'), rjust: (s, n, f = ' ') => s.padStart(n, f), ljust: (s, n, f = ' ') => s.padEnd(n, f),
    capitalize: (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(), title: (s) => s.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase()),
    isdigit: (s) => /^\d+$/.test(s), splitlines: (s) => s.split('\n'), encode: (s) => s, decode: (s) => s,
  },
};
function stripChars(s, chars, mode) {
  const set = chars ? new Set(chars) : null;
  const hit = (c) => (set ? set.has(c) : /\s/.test(c));
  let a = 0, b = s.length;
  if (mode & 1) while (a < b && hit(s[a])) a += 1;
  if (mode & 2) while (b > a && hit(s[b - 1])) b -= 1;
  return s.slice(a, b);
}
export function strFormat(s, args, kw = {}) {
  let auto = 0;
  return s.replace(/\{\{|\}\}|\{([^{}:!]*)(?:!([rs]))?(?::([^{}]*))?\}/g, (m, key, conv, spec) => {
    if (m === '{{') return '{';
    if (m === '}}') return '}';
    const v = key === '' ? args[auto++] : /^\d+$/.test(key) ? args[key] : kw[key];
    return formatSpec(conv === 'r' ? pyRepr(v) : v, spec ?? '');
  });
}

const HOST_METHODS = new Map([
  [Canvas, ['stroke', 'fill', 'draw', 'text', 'insert']],
  [Path, ['append', 'transformed']],
]);
const SAVE = new Set(['writePDFfile', 'writeEPSfile', 'writeSVGfile', 'writePSfile', 'writetofile']);
let saved = () => {};
export const onSave = (f) => { saved = f; };

function getAttr(v, name, line) {
  const table = Array.isArray(v) ? METHODS.list : v instanceof Map ? METHODS.dict : typeof v === 'string' ? METHODS.str : null;
  if (table) {
    if (typeof v === 'string' && name === 'format') { const f = (...a) => strFormat(v, a); f.callKw = (a, kw) => strFormat(v, a, kw); return f; }
    if (Array.isArray(v) && name === 'sort') return sortMethod(v, line);
    if (v instanceof Map && name === 'update') { const f = (o) => { for (const [k, q] of o instanceof Map ? o : []) v.set(k, q); return null; }; f.callKw = (a, kw) => { if (a.length) f(a[0]); Object.entries(kw).forEach(([k, q]) => v.set(k, q)); return null; }; return f; }
    if (Object.hasOwn(table, name)) { const m = table[name]; return (...a) => m(v, ...a); }
  } else if (v instanceof NDArray) {
    const r = v.attr(name);
    if (r !== undefined) return r;
  } else if (v instanceof Opaque) {
    return v.attr(name, line);
  } else if (v && (typeof v === 'object' || typeof v === 'function')) {
    if (v instanceof Canvas && SAVE.has(name)) return (file) => { saved(v, file); return null; };
    for (const [cls, names] of HOST_METHODS) if (v instanceof cls && names.includes(name)) return (...a) => v[name](...a) ?? null;
    if (!name.startsWith('$') && name !== 'callKw' && Object.prototype.propertyIsEnumerable.call(v, name)) return v[name];
  }
  throw new PyError(`${typeName(v)} has no "${name}"${typeof v === 'function' || typeof v === 'object' ? ' in the web version' : ''}.`, line, 'AttributeError');
}
function sortMethod(list, line) {
  const run = (kw = {}) => { list.splice(0, list.length, ...sorted(list, kw, line)); return null; };
  const f = () => run();
  f.callKw = (_a, kw) => run(kw);
  return f;
}
export function sorted(items, { key = null, reverse = false } = {}, line) {
  const keyed = iterate(items, line).map((v) => [key ? key(v) : v, v]);
  keyed.sort((a, b) => compareValues(a[0], b[0], line));
  if (truthy(reverse)) keyed.reverse();
  return keyed.map((k) => k[1]);
}

const normIndex = (i, n) => (i < 0 ? i + n : i);
function getIndex(v, i, line) {
  if (v instanceof Map) {
    if (v.has(i)) return v.get(i);
    throw new PyError(`The dictionary has no key ${pyRepr(i)}.`, line, 'KeyError');
  }
  if (Array.isArray(v) || typeof v === 'string') {
    const q = v[normIndex(i, v.length)];
    if (q === undefined) throw new PyError(typeof i === 'number' ? `Index ${i} is outside the list (${v.length} items).` : 'List positions must be whole numbers.', line, 'IndexError');
    return q;
  }
  if (v instanceof NDArray) { const q = v.index(i); if (q !== undefined) return q; throw new PyError('This index is outside the array.', line, 'IndexError'); }
  if (isPlain(v) && Object.hasOwn(v, i)) return v[i];
  throw new PyError(`Cannot look up ${pyRepr(i)} in a value of type ${typeName(v)}.`, line, isPlain(v) ? 'KeyError' : 'TypeError');
}
function slice(v, [a, b, c], line) {
  const src = v instanceof NDArray ? v.data : v;
  if (!Array.isArray(src) && typeof src !== 'string') throw new PyError(`Cannot take a slice of ${typeName(v)}.`, line, 'TypeError');
  const n = src.length, st = c ?? 1, out = [];
  const clampTo = (x, lo, hi) => Math.min(hi, Math.max(lo, normIndex(x, n)));
  if (st > 0) for (let i = a == null ? 0 : clampTo(a, 0, n), e = b == null ? n : clampTo(b, 0, n); i < e; i += st) out.push(src[i]);
  else if (st < 0) for (let i = a == null ? n - 1 : clampTo(a, -1, n - 1), e = b == null ? -1 : clampTo(b, -1, n - 1); i > e; i += st) out.push(src[i]);
  if (v instanceof NDArray) return new NDArray(out);
  return typeof v === 'string' ? out.join('') : out;
}

/** Calls any callable value with positional and keyword arguments. */
export function call(fn, args, kw, line) {
  if (typeof fn !== 'function') throw new PyError(`A value of type ${typeName(fn)} cannot be called.`, line, 'TypeError');
  if (!kw) return fn(...args);
  if (fn.callKw) return fn.callKw(args, kw);
  if (fn.$kwargs) {
    const a = [...args], rest = {};
    for (const [k, v] of Object.entries(kw)) { const i = fn.$kwargs.indexOf(k); if (i >= 0) a[i] = v; else rest[k] = v; }
    if (Object.keys(rest).length) { while (a.length < fn.$kwargs.length) a.push(undefined); a.push(rest); }
    return fn(...a);
  }
  throw new PyError(`This function does not take the named argument "${Object.keys(kw)[0]}" in the web version.`, line, 'TypeError');
}

/* ---------- compiler ---------- */
const seq = (nodes) => nodes.map(expr);

function assignTo(t) {
  switch (t.type) {
    case 'Name': return (s, v) => s.set(t.name, v);
    case 'Index': {
      const o = expr(t.value), i = expr(t.index);
      return (s, v) => {
        const c = o(s), k = i(s);
        if (c instanceof Map) c.set(k, v);
        else if (Array.isArray(c)) { const q = normIndex(k, c.length); if (!(q >= 0 && q < c.length)) throw new PyError(`Index ${pyStr(k)} is outside the list (${c.length} items).`, t.line, 'IndexError'); c[q] = v; } else if (c instanceof NDArray) c.setIndex(k, v);
        else throw new PyError(`Cannot store an item in ${typeName(c)}.`, t.line, 'TypeError');
      };
    }
    case 'Tuple': case 'List': {
      const parts = t.items.map((q) => assignTo(q.type === 'Star' ? q.value : q));
      const star = t.items.findIndex((q) => q.type === 'Star');
      return (s, v) => {
        let vals = [...iterate(v, t.line)];
        if (star >= 0) { const tail = parts.length - star - 1; vals = [...vals.slice(0, star), vals.slice(star, vals.length - tail), ...vals.slice(vals.length - tail)]; }
        if (vals.length !== parts.length) throw new PyError(`Expected ${parts.length} values here but got ${vals.length}.`, t.line, 'ValueError');
        parts.forEach((p, i) => p(s, vals[i]));
      };
    }
    case 'Attr': { const o = expr(t.value); return (s, v) => { const q = o(s); if (q instanceof Opaque) q.setAttr(t.name, v); else throw new PyError('Attributes cannot be changed here.', t.line, 'AttributeError'); }; }
    default: throw new PyError('You cannot assign to this.', t.line, 'SyntaxError');
  }
}

function comprehension(node, emit) {
  const clauses = node.clauses.map((c) => (c.test ? { test: expr(c.test) } : { iter: expr(c.iter), set: assignTo(c.target) }));
  return (outer, out) => {
    const s = new Scope(outer);
    const run = (k) => {
      if (k === clauses.length) { emit(s, out); return; }
      const c = clauses[k];
      if (c.test) { if (truthy(c.test(s))) run(k + 1); return; }
      for (const v of iterate(c.iter(s), node.line)) { tick(node.line); c.set(s, v); run(k + 1); }
    };
    run(0);
    return out;
  };
}

/** Builds a callable from parameters and a body closure. */
function makeFunction(params, defaults, run, scope, meta) {
  const simple = params.every((p) => !p.star);
  const bind = (args, kw) => {
    const s = new Scope(scope);
    const left = kw ? new Map(Object.entries(kw)) : null;
    let i = 0;
    params.forEach((p, k) => {
      if (p.star === '*') { s.vars.set(p.name, args.slice(i)); i = args.length; return; }
      if (p.star === '**') { s.vars.set(p.name, new Map(left ?? [])); left?.clear(); return; }
      if (left?.has(p.name)) { s.vars.set(p.name, left.get(p.name)); left.delete(p.name); return; }
      if (i < args.length) { s.vars.set(p.name, args[i] === undefined ? null : args[i]); i += 1; return; }
      if (defaults[k] === undefined) throw new PyError(`${meta.name} needs a value for "${p.name}".`, meta.line, 'TypeError');
      s.vars.set(p.name, defaults[k]);
    });
    if (left?.size && meta.strict !== false) throw new PyError(`${meta.name} has no argument named "${[...left.keys()][0]}".`, meta.line, 'TypeError');
    if (simple && i < args.length) throw new PyError(`${meta.name} takes ${params.length} value${params.length === 1 ? '' : 's'} but got ${args.length}.`, meta.line, 'TypeError');
    tick(meta.line);
    return run(s);
  };
  const adopt = (v) => (isPlain(v) ? new Map(Object.entries(v)) : v); // engine objects arrive as dictionaries
  const fn = (...args) => bind(args.some(isPlain) ? args.map(adopt) : args, null);
  fn.callKw = (args, kw) => bind(args, Object.fromEntries(Object.entries(kw).map(([k, v]) => [k, adopt(v)])));
  Object.assign(fn, { $py: true, $node: meta.node, $src: meta.src, $scope: scope, $params: params });
  return fn;
}

let SOURCE = '';

function expr(n) {
  const { line } = n;
  switch (n.type) {
    case 'Num': case 'Str': case 'Const': { const v = n.value; return () => v; }
    case 'Name': { const { name } = n; return (s) => s.get(name, line); }
    case 'FStr': {
      const parts = n.parts.map((p) => (typeof p === 'string' ? () => p : ((e, spec) => (s) => {
        const v = e(s);
        return formatSpec(p.conv === 'r' ? pyRepr(v) : v, spec(s));
      })(expr(p.expr), p.spec.includes('{') ? expr({ type: 'FStr', line, parts: nestedSpec(p.spec, line) }) : () => p.spec)));
      return (s) => parts.map((p) => p(s)).join('');
    }
    case 'Tuple': case 'List': {
      const items = n.items.map((q) => (q.type === 'Star' ? { star: expr(q.value) } : expr(q)));
      if (items.some((q) => q.star)) return (s) => items.flatMap((q) => (q.star ? [...iterate(q.star(s), line)] : [q(s)]));
      return (s) => { const out = new Array(items.length); for (let i = 0; i < items.length; i += 1) out[i] = items[i](s); return out; };
    }
    case 'Dict': {
      const items = n.items.map(([k, v]) => [k && expr(k), expr(v)]);
      return (s) => {
        const m = new Map();
        for (const [k, v] of items) if (k) m.set(k(s), v(s)); else for (const [a, b] of v(s)) m.set(a, b);
        return m;
      };
    }
    case 'Gen': case 'ListComp': { const item = expr(n.item); const run = comprehension(n, (s, out) => out.push(item(s))); return (s) => run(s, []); }
    case 'DictComp': { const k = expr(n.key), v = expr(n.item); const run = comprehension(n, (s, out) => out.set(k(s), v(s))); return (s) => run(s, new Map()); }
    case 'Lambda': {
      const body = expr(n.body);
      const defs = n.params.map((p) => (p.def ? expr(p.def) : null));
      const meta = { name: 'The function', line, node: n, src: SOURCE.slice(n.start, n.end) };
      return (s) => makeFunction(n.params, defs.map((d) => (d ? d(s) : undefined)), body, s, meta);
    }
    case 'Cond': { const t = expr(n.test), a = expr(n.a), b = expr(n.b); return (s) => (truthy(t(s)) ? a(s) : b(s)); }
    case 'Or': { const a = expr(n.a), b = expr(n.b); return (s) => { const v = a(s); return truthy(v) ? v : b(s); }; }
    case 'And': { const a = expr(n.a), b = expr(n.b); return (s) => { const v = a(s); return truthy(v) ? b(s) : v; }; }
    case 'Not': { const a = expr(n.value); return (s) => !truthy(a(s)); }
    case 'Compare': {
      const first = expr(n.first), rest = n.rest.map(([op, e]) => [op, expr(e)]);
      if (rest.length === 1) {
        const [op, e] = rest[0], fast = NUMCMP[op], slow = CMP[op];
        return (s) => { const a = first(s), b = e(s); return fast && typeof a === 'number' && typeof b === 'number' ? fast(a, b) : a instanceof NDArray || b instanceof NDArray ? broadcast(fast, a, b) : slow(a, b, line); };
      }
      return (s) => { let a = first(s); for (const [op, e] of rest) { const b = e(s); if (!CMP[op](a, b, line)) return false; a = b; } return true; };
    }
    case 'Bin': {
      const a = expr(n.a), b = expr(n.b), { op } = n, f = NUM[op];
      if (!f) throw new PyError(`The operator "${op}" is not supported.`, line, 'SyntaxError');
      return (s) => { const x = a(s), y = b(s); return typeof x === 'number' && typeof y === 'number' ? f(x, y) : binary(op, x, y, line); };
    }
    case 'Unary': {
      const a = expr(n.value), { op } = n;
      return (s) => {
        const v = a(s);
        if (op === '-') { if (typeof v === 'number') return -v; return binary('*', -1, v instanceof NDArray || isNum(v) ? v : badUnary(v, line), line); }
        return op === '+' ? v : ~v;
      };
    }
    case 'Attr': {
      const o = expr(n.value), { name } = n;
      let host = null, hit; // names in modules never change, so np.log is looked up once
      return (s) => {
        const v = o(s);
        if (v === host && host) return hit;
        const r = getAttr(v, name, line);
        if (isModule(v)) { host = v; hit = r; }
        return r;
      };
    }
    case 'Index': {
      const o = expr(n.value);
      if (n.index.type === 'Slice') { const parts = n.index.parts.map((p) => (p ? expr(p) : () => null)); return (s) => slice(o(s), parts.map((p) => p(s)), line); }
      const i = expr(n.index);
      return (s) => getIndex(o(s), i(s), line);
    }
    case 'Slice': throw new PyError('Slices over several dimensions are not supported.', line, 'SyntaxError');
    case 'Call': {
      const fn = expr(n.fn);
      const args = n.args.map((a) => ({ ...a, value: expr(a.value) }));
      const plain = args.every((a) => !a.name && !a.star && !a.dstar);
      const values = args.map((a) => a.value);
      const wrapErr = (e) => {
        if (e instanceof PyError) { e.line ??= line; throw e; }
        if (e instanceof NomoError) throw e;
        if (e instanceof RangeError) throw new PyError('The functions call each other without end.', line, 'RecursionError');
        throw new PyError(e.message, line, 'TypeError');
      };
      if (plain && values.length === 1) return (s) => { const f = fn(s), v = values[0](s); if (typeof f !== 'function') call(f, [], null, line); try { return f(v); } catch (e) { return wrapErr(e); } };
      return (s) => {
        const f = fn(s);
        const pos = [];
        let kw = null;
        for (const a of args) {
          const v = a.value(s);
          if (a.star) pos.push(...iterate(v, line));
          else if (a.dstar) kw = { ...kw, ...Object.fromEntries(v) };
          else if (a.name) (kw ??= {})[a.name] = v;
          else pos.push(v);
        }
        try { return call(f, pos, kw, line); } catch (e) { return wrapErr(e); }
      };
    }
    case 'Star': throw new PyError('A "*" cannot be used here.', line, 'SyntaxError');
    default: throw new PyError(`"${n.type}" is not supported.`, line, 'SyntaxError');
  }
}
const badUnary = (v, line) => { throw new PyError(`Cannot put a minus sign before ${typeName(v)}.`, line, 'TypeError'); };
const nestedSpec = (spec, line) => spec.split(/(\{[^}]*\})/).map((p) => (p.startsWith('{') ? { expr: parseExpression(p.slice(1, -1), line), conv: null, spec: '' } : p));

function block(nodes) {
  const list = nodes.map(stmt);
  return (s) => {
    for (const f of list) { const r = f(s); if (r !== undefined) return r; }
    return undefined;
  };
}

function stmt(n) {
  const { line } = n;
  switch (n.type) {
    case 'pass': return () => undefined;
    case 'break': return () => BREAK;
    case 'continue': return () => CONTINUE;
    case 'Expr': { const e = expr(n.value); return (s) => { e(s); }; }
    case 'Assign': { const v = expr(n.value), t = n.targets.map(assignTo); return (s) => { const q = v(s); t.forEach((f) => f(s, q)); }; }
    case 'Aug': {
      const cur = expr(n.target), v = expr(n.value), set = assignTo(n.target);
      return (s) => { const a = cur(s), b = v(s); if (n.op === '+' && Array.isArray(a)) a.push(...iterate(b, line)); else set(s, binary(n.op, a, b, line)); };
    }
    case 'Return': { const e = n.value ? expr(n.value) : () => null; return (s) => new Return(e(s)); }
    case 'If': { const t = expr(n.test), a = block(n.body), b = block(n.orelse); return (s) => (truthy(t(s)) ? a(s) : b(s)); }
    case 'While': case 'For': {
      const body = block(n.body), orelse = block(n.orelse);
      const loop = (s, r) => (r === BREAK ? 'stop' : r instanceof Return ? r : null);
      if (n.type === 'While') {
        const t = expr(n.test);
        return (s) => { while (truthy(t(s))) { tick(line); const r = loop(s, body(s)); if (r === 'stop') return undefined; if (r) return r; } return orelse(s); };
      }
      const it = expr(n.iter), set = assignTo(n.target);
      return (s) => { for (const v of iterate(it(s), line)) { tick(line); set(s, v); const r = loop(s, body(s)); if (r === 'stop') return undefined; if (r) return r; } return orelse(s); };
    }
    case 'Def': {
      const body = block(n.body), defs = n.params.map((p) => (p.def ? expr(p.def) : null));
      const meta = { name: `${n.name}()`, line, node: n, src: SOURCE.slice(n.start, n.end) };
      const run = (s) => { const r = body(s); return r instanceof Return ? r.v : null; };
      return (s) => { const f = makeFunction(n.params, defs.map((d) => (d ? d(s) : undefined)), run, s, meta); f.$name = n.name; s.set(n.name, f); };
    }
    case 'Global': return (s) => { s.outer ??= new Map(); n.names.forEach((q) => { let t = root(s); if (n.kind === 'nonlocal') { t = s.parent; while (t.parent && !t.vars.has(q)) t = t.parent; } s.outer.set(q, t); }); };
    case 'Import': return (s) => n.names.forEach(([m, as]) => {
      const top = m.split('.')[0];
      moduleFor(m, line);
      s.set(as ?? top, as ? moduleFor(m, line) : moduleFor(top, line));
    });
    case 'From': return (s) => {
      const m = moduleFor(n.module, line);
      if (n.names === '*') { Object.keys(m).forEach((k) => s.set(k, m[k])); return; }
      n.names.forEach(([name, as]) => {
        let v = Object.prototype.propertyIsEnumerable.call(m, name) ? m[name] : undefined;
        if (v === undefined) { try { v = moduleFor(`${n.module}.${name}`, line); } catch { throw new PyError(`"${n.module}" has no "${name}" in the web version.`, line, 'ImportError'); } }
        s.set(as ?? name, v);
      });
    };
    case 'Assert': { const t = expr(n.test), m = n.msg ? expr(n.msg) : null; return (s) => { if (!truthy(t(s))) throw new PyError(m ? pyStr(m(s)) : 'An assert in the script failed.', line, 'AssertionError'); }; }
    case 'Raise': { const e = n.value ? expr(n.value) : null; return (s) => { const v = e?.(s); throw v instanceof PyError ? Object.assign(v, { line }) : new PyError(v ? pyStr(v) : 'The script raised an error.', line); }; }
    case 'Try': {
      const body = block(n.body), orelse = block(n.orelse), final = block(n.final);
      const handlers = n.handlers.map((h) => ({ name: h.name, body: block(h.body) }));
      return (s) => {
        let r;
        try { r = body(s); if (r === undefined) r = orelse(s); } catch (e) {
          if (!handlers.length || e.kind === 'Timeout') throw e;
          if (handlers[0].name) s.set(handlers[0].name, e.message);
          r = handlers[0].body(s);
        } finally { final(s); }
        return r;
      };
    }
    case 'Del': return (s) => {
      for (const t of n.target.type === 'Tuple' ? n.target.items : [n.target]) {
        if (t.type === 'Name') s.vars.delete(t.name);
        else if (t.type === 'Index') { const o = expr(t.value)(s), k = expr(t.index)(s); if (o instanceof Map) o.delete(k); else o.splice(k, 1); }
      }
    };
    default: throw new PyError(`"${n.type}" is not supported.`, line, 'SyntaxError');
  }
}

/* ---------- entry points ---------- */
/** A fresh scope with Python's built-in names plus `extra`. */
export function newScope(builtins, extra = {}) {
  const base = new Scope(null);
  for (const [k, v] of Object.entries(builtins)) base.vars.set(k, v);
  const s = new Scope(base);
  s.vars.set('__name__', '__main__');
  s.vars.set('__file__', 'script.py');
  for (const [k, v] of Object.entries(extra)) s.vars.set(k, v);
  return s;
}
export const childScope = (s) => new Scope(s);

export function runNodes(nodes, src, scope) {
  SOURCE = src;
  for (const n of nodes) stmt(n)(scope);
  return scope;
}
export function run(src, scope) { return runNodes(parse(src), src, scope); }
export function evaluate(src, scope) {
  const text = `(${src}\n)`;
  const node = parseExpression(src);
  SOURCE = text;
  return expr(node)(scope);
}
export { isAttr, isPlain, typeName, asArray };
