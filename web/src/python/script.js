// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// Runs a complete pynomo script and collects the nomograms it makes.
import { newScope, run, onSave, resetBudget, sorted, iterate, truthy, isPlain, typeName, compareValues, PyError } from './interpreter.js';
import { NDArray, Opaque, pyRound, pynomoModules } from './modules.js';
import { pyStr, pyRepr } from '../engine/format.js';
import { GridBox } from '../engine/gridbox.js';
import { Axis } from '../engine/axis.js';
import { CircScale, CircBlock1 } from '../engine/circ.js';

/** Python values as the engine expects them: dictionaries become objects, arrays become lists. */
export function toEngine(v, key) {
  if (v instanceof NDArray) return v.attr('tolist')();
  if (Array.isArray(v)) return v.map((q) => toEngine(q));
  if (v instanceof Map) {
    if (key === 'manual_axis_data' || [...v.keys()].some((k) => typeof k !== 'string')) return new Map([...v].map(([k, q]) => [k, toEngine(q)]));
    return Object.fromEntries([...v].map(([k, q]) => [k, toEngine(q, k)]));
  }
  return v;
}

const output = [];
const kwFn = (f) => { const g = (...a) => f(a, {}); g.callKw = f; return g; };
const toInt = (x, base) => { const v = typeof x === 'string' ? (base ? parseInt(x, base) : Number(x.trim())) : Number(x); if (!Number.isFinite(v)) throw new Error(`"${x}" is not a whole number.`); return Math.trunc(v); };
const toFloat = (x = 0) => { const s = typeof x === 'string' ? x.trim() : x; const v = /^[-+]?inf(inity)?$/i.test(s) ? (String(s).startsWith('-') ? -Infinity : Infinity) : Number(s); if (Number.isNaN(v) && String(s).toLowerCase() !== 'nan') throw new Error(`"${x}" is not a number.`); return v; };
const best = (sign) => kwFn((a, kw) => {
  const list = [...iterate(a.length === 1 ? a[0] : a)];
  if (!list.length) { if ('default' in kw) return kw.default; throw new Error('min() and max() need at least one value.'); }
  const key = kw.key ?? ((v) => v);
  return list.reduce((m, v) => (compareValues(key(v), key(m)) * sign > 0 ? v : m));
});
const TYPES = { int: (v) => Number.isInteger(v), float: (v) => typeof v === 'number', str: (v) => typeof v === 'string', list: Array.isArray, tuple: Array.isArray, dict: (v) => v instanceof Map, bool: (v) => typeof v === 'boolean' };
const cls = (f, name) => Object.assign(f, { $type: name });

export const BUILTINS = {
  abs: (x) => (x instanceof NDArray ? new NDArray(x.data.map(Math.abs)) : Math.abs(x)),
  all: (l) => iterate(l).every(truthy), any: (l) => iterate(l).some(truthy),
  bool: cls((v) => truthy(v), 'bool'), callable: (f) => typeof f === 'function', chr: (n) => String.fromCodePoint(n), ord: (c) => c.codePointAt(0),
  dict: cls(kwFn((a, kw) => new Map([...(a[0] instanceof Map ? a[0] : a[0] ?? []), ...Object.entries(kw)])), 'dict'),
  divmod: (a, b) => [Math.floor(a / b), a - b * Math.floor(a / b)], enumerate: Object.assign((l, s = 0) => iterate(l).map((v, i) => [i + s, v]), { $kwargs: ['iterable', 'start'] }),
  filter: (f, l) => iterate(l).filter((v) => truthy(f ? f(v) : v)), float: cls(toFloat, 'float'), format: (v, s) => pyStr(v, s), int: cls((x = 0, b) => toInt(x, b), 'int'),
  isinstance: (v, t) => (Array.isArray(t) ? t : [t]).some((q) => TYPES[q?.$type]?.(v) ?? false),
  len: (v) => { if (v instanceof Map) return v.size; if (v instanceof NDArray) return v.data.length; if (typeof v === 'string' || Array.isArray(v)) return v.length; throw new Error(`A value of type ${typeName(v)} has no length.`); },
  list: cls((l = []) => [...iterate(l)], 'list'), tuple: cls((l = []) => [...iterate(l)], 'tuple'), set: (l = []) => [...new Set(iterate(l))],
  map: (f, ...ls) => { const a = ls.map((l) => iterate(l)); return Array.from({ length: Math.min(...a.map((q) => q.length)) }, (_, i) => f(...a.map((q) => q[i]))); },
  max: best(1), min: best(-1), pow: (a, b, m) => (m ? (a ** b) % m : a ** b),
  print: kwFn((a) => { if (output.length < 500) output.push(a.map(pyStr).join(' ')); return null; }),
  range: (a, b = null, s = 1) => { const [lo, hi] = b === null ? [0, a] : [a, b]; const n = Math.ceil((hi - lo) / s); if (!(n <= 1e6)) throw new Error('This range is too long.'); return Array.from({ length: Math.max(0, n) }, (_, i) => lo + i * s); },
  repr: pyRepr, reversed: (l) => [...iterate(l)].reverse(), round: Object.assign((x, n = 0) => pyRound(x, n ?? 0), { $kwargs: ['number', 'ndigits'] }),
  sorted: kwFn((a, kw) => sorted(a[0], kw)), str: cls((v = '') => pyStr(v), 'str'), sum: (l, s = 0) => iterate(l).reduce((p, v) => p + Number(v), s), type: (v) => typeName(v),
  zip: (...ls) => { const a = ls.map((l) => iterate(l)); return a.length ? Array.from({ length: Math.min(...a.map((q) => q.length)) }, (_, i) => a.map((q) => q[i])) : []; },
};
for (const e of ['Exception', 'ValueError', 'TypeError', 'KeyError', 'ZeroDivisionError', 'RuntimeError', 'NameError', 'ImportError', 'ArithmeticError', 'IndexError', 'OverflowError']) BUILTINS[e] = (m = e) => new PyError(pyStr(m), undefined, e);

let made = [];
pynomoModules.nomographer.Nomographer = kwFn(([p], kw) => { made.push(p ?? kw.params); return new Opaque({}); });
/** Lets a script size one contour block from another, as ex_type5 examples do. */
pynomoModules.nomo_wrapper.Nomo_Block_Type_5 = kwFn(([a], kw) => {
  const self = new Opaque({ mirror_x: kw.mirror_x ?? a ?? false, mirror_y: kw.mirror_y ?? false });
  self.props.define_block = (params) => {
    self.props.params = params;
    const box = new GridBox({ horizontal_guides: false, ...toEngine(params) });
    self.props.grid_box = new Opaque({
      params_wd: new Map([['u_min', box.wd.u_min], ['u_max', box.wd.u_max]]), params_u: new Map(Object.entries(box.u ?? {})),
      x_left: box.left, x_right: box.right, y_top: box.top, y_bottom: box.bottom,
    });
    return null;
  };
  self.props.set_block = kwFn(() => null);
  return self;
});
let drawings = []; // plain PyX drawings that a script saves itself
const circ = pynomoModules.circ_scale;
circ.Circ_Scale = kwFn(([canvas, appear], kw) => { const c = new CircScale(canvas ?? kw.canvas, toEngine(appear ?? kw.circ_appear ?? {})); return new Opaque({ draw: () => { c.draw(); return null; } }); });
circ.Circ_Block_Type_1 = kwFn(() => {
  const b = new CircBlock1();
  const turn = (name) => kwFn(([c, angle], kw) => { b[name](c ?? kw.ccanvas, angle ?? kw.rot_angle ?? 0); return null; });
  return new Opaque({ set_block: kwFn(([p], kw) => { b.setBlock(toEngine(p ?? kw.block_params)); return null; }), draw: turn('draw'), draw_slide: turn('drawSlide'), draw_background: turn('drawBackground') });
});
/** Draws one axis on a canvas, as scripts written for the lower level of pynomo do. */
pynomoModules.nomo_axis.Nomo_Axis = kwFn((a, kw) => {
  const names = ['func_f', 'func_g', 'start', 'stop', 'turn', 'title', 'canvas', 'type', 'text_style', 'title_x_shift', 'title_y_shift', 'tick_levels', 'tick_text_levels', 'text_color', 'axis_color', 'manual_axis_data', 'axis_appear', 'side', 'base_start', 'base_stop'];
  const p = { ...Object.fromEntries(a.map((v, i) => [names[i], v])), ...kw };
  new Axis({
    f: p.func_f, g: p.func_g, start: p.start, stop: p.stop, turn: p.turn, title: p.title, canvas: p.canvas, type: p.type ?? 'linear', side: p.side ?? 'left',
    titleXShift: p.title_x_shift ?? 0, titleYShift: p.title_y_shift ?? 0.25, tickLevels: p.tick_levels ?? 4, textLevels: p.tick_text_levels ?? 3, manual: toEngine(p.manual_axis_data ?? {}, 'manual_axis_data'),
    appear: { ...(p.text_color ? { text_color: p.text_color } : {}), ...(p.axis_color ? { axis_color: p.axis_color } : {}), ...toEngine(p.axis_appear ?? {}) }, base0: p.base_start, base1: p.base_stop,
  });
  return new Opaque({});
});
onSave((canvas, name) => drawings.push({ canvas, name: String(name ?? 'drawing').replace(/\.\w+$/, '') }));

/** Runs a script. Returns the parameter dictionaries of every nomogram, raw and converted, and what it printed. */
export function runScript(src) {
  resetBudget();
  made = [];
  output.length = 0;
  drawings = [];
  const scope = run(src, newScope(BUILTINS));
  return { params: made.map((m) => toEngine(m)), raw: made, scope, output: [...output], drawings };
}
export { isPlain };
