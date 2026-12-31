// Part of the pynomo web app, a JavaScript port of PyNomo.
// Original Python: Copyright (C) 2007-2019 Leif Roschier. Licensed under the GNU GPL v3 or later.

// Python's "%" string formatting, which pynomo uses for all number labels.

function trimZeros(s) {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}
const exp2 = (s) => s.replace(/e([+-])(\d)$/, 'e$10$2');

export function formatG(x, prec, alt = false) {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nan' : x > 0 ? 'inf' : '-inf';
  const p = prec === 0 ? 1 : prec;
  if (x === 0) return Object.is(x, -0) ? '-0' : '0';
  const [mant, e] = x.toExponential(p - 1).split('e');
  const ex = Number(e);
  if (ex < -4 || ex >= p) return exp2(`${alt ? mant : trimZeros(mant)}e${ex < 0 ? '-' : '+'}${Math.abs(ex)}`);
  const s = x.toFixed(Math.max(0, p - 1 - ex));
  return alt ? s : trimZeros(s);
}

function toFixedBig(x, p) {
  if (!Number.isFinite(x)) return formatG(x, 6);
  return Math.abs(x) < 1e21 ? x.toFixed(p) : `${BigInt(x)}${p ? `.${'0'.repeat(p)}` : ''}`;
}

export function pyStr(v) {
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 1e16 ? String(v) : formatG(v, 17).length > 17 ? String(v) : formatG(v, 17);
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return `[${v.map(pyRepr).join(', ')}]`;
  if (v instanceof Map) return `{${[...v].map(([k, q]) => `${pyRepr(k)}: ${pyRepr(q)}`).join(', ')}}`;
  return String(v);
}
export const pyRepr = (v) => (typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : pyStr(v));

/** Formats one number with a conversion letter; shared by "%" and format(). */
export function convert(conv, x, prec, alt) {
  switch (conv) {
    case 'd': case 'i': case 'u': return toFixedBig(Math.trunc(x), 0);
    case 'f': case 'F': return toFixedBig(x, prec ?? 6);
    case 'e': case 'E': {
      const s = exp2(x.toExponential(prec ?? 6));
      return conv === 'E' ? s.toUpperCase() : s;
    }
    case 'g': case 'G': {
      const s = formatG(x, prec ?? 6, alt);
      return conv === 'G' ? s.toUpperCase() : s;
    }
    case 'x': return Math.trunc(x).toString(16);
    case 'X': return Math.trunc(x).toString(16).toUpperCase();
    case 'o': return Math.trunc(x).toString(8);
    default: return String(x);
  }
}

/** fmt % args. `args` is a single value or an array of values. */
export function pyFormat(fmt, args) {
  const list = Array.isArray(args) ? args : [args];
  let i = 0;
  const out = String(fmt).replace(/%(?:\((\w+)\))?([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+))?[hlL]?([a-zA-Z%])/g, (m, key, flags, width, prec, conv) => {
    if (conv === '%') return '%';
    let w = width === '*' ? list[i++] : width;
    const p = prec === '*' ? list[i++] : prec === undefined ? undefined : Number(prec);
    const arg = key ? (list[0] instanceof Map ? list[0].get(key) : list[0]?.[key]) : list[i++];
    if (arg === undefined && !key) throw new TypeError(`not enough values for the format "${fmt}"`);
    if (!'diufFeEgGxXoscr'.includes(conv)) throw new TypeError(`unsupported format character "${conv}" in "${fmt}"`);
    let s;
    if ('scr'.includes(conv)) {
      s = conv === 'r' ? pyRepr(arg) : pyStr(arg);
      if (p !== undefined) s = s.slice(0, p);
    } else {
      const x = Number(arg);
      s = convert(conv, x, p, flags.includes('#'));
      if (!s.startsWith('-')) s = (flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + s;
      if (flags.includes('0') && !flags.includes('-') && w) {
        const sign = /^[-+ ]/.test(s) ? s[0] : '';
        s = sign + s.slice(sign.length).padStart(Number(w) - sign.length, '0');
      }
    }
    if (w) s = flags.includes('-') ? s.padEnd(Number(w)) : s.padStart(Number(w));
    return s;
  });
  return out;
}

/** format(value, spec), used by f-strings and str.format. */
export function formatSpec(v, spec = '') {
  const m = /^(?:(.)?([<>=^]))?([-+ ])?(#)?(0)?(\d+)?(,)?(?:\.(\d+))?([a-zA-Z%])?$/.exec(spec);
  if (!m) throw new TypeError(`unsupported format "${spec}"`);
  const [, fill = ' ', align, sign, alt, zero, width, comma, prec, type] = m;
  let s;
  if (typeof v === 'number' && (type || prec !== undefined || comma)) {
    s = type === '%' ? `${toFixedBig(v * 100, Number(prec ?? 6))}%` : convert(type ?? (prec !== undefined ? 'g' : ''), v, prec === undefined ? undefined : Number(prec), !!alt);
    if (comma) s = s.replace(/^-?\d+/, (d) => d.replace(/\B(?=(\d{3})+$)/g, ','));
  } else {
    s = pyStr(v);
    if (prec !== undefined) s = s.slice(0, Number(prec));
  }
  if (sign && sign !== '-' && !s.startsWith('-')) s = sign + s;
  const w = Number(width ?? 0);
  const f = zero ? '0' : fill;
  const a = align ?? (typeof v === 'number' ? '>' : '<');
  const pad = Math.max(0, w - s.length);
  if (a === '^') return f.repeat(pad >> 1) + s + f.repeat(pad - (pad >> 1));
  return a === '<' ? s + f.repeat(pad) : f.repeat(pad) + s;
}
