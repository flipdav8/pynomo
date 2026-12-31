// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// The Python script is the document. This module finds the parameter dictionaries
// inside it, so that a form can read a value and write it back in place while
// comments, functions and layout of the script stay as they are.
import { parse, parseExpression } from '../python/parser.js';

export class EditError extends Error {}

const callName = (n) => (n.type === 'Name' ? n.name : n.type === 'Attr' ? n.name : '');
function findCalls(body, out = []) {
  for (const s of body) {
    const v = s.type === 'Expr' ? s.value : s.type === 'Assign' ? s.value : null;
    if (v?.type === 'Call' && callName(v.fn) === 'Nomographer') out.push({ stmt: s, arg: v.args[0]?.value });
  }
  return out;
}

/** Text of a Python string for a label. Raw strings keep LaTeX readable. */
export function pyQuote(s) {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  if (/[\n\r]/.test(s) || (s.includes('\\') && (s.includes(q) || /(^|[^\\])(\\\\)*\\$/.test(s)))) return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '')}'`;
  if (s.includes(q)) return `'${s.replace(/'/g, "\\'")}'`;
  return `${s.includes('\\') ? 'r' : ''}${q}${s}${q}`;
}
export const pyNumber = (v, digits = 3) => { const r = Number(v.toFixed(digits)); return Number.isInteger(r) ? `${r}.0` : String(r); };

export class Source {
  constructor(src, index = -1) {
    this.src = src;
    this.index = index;
    this.body = parse(src);
    const calls = findCalls(this.body);
    this.count = calls.length;
    this.call = calls.at(index) ?? null;
    this.root = null;
    this.names = new Map();
    if (this.call) {
      const until = this.body.indexOf(this.call.stmt);
      this.body.slice(0, until).forEach((s) => this.note(s));
      const r = this.call.arg && this.follow(this.call.arg);
      if (r?.type === 'Dict') this.root = r;
    }
  }
  /** The same nomogram in a changed script. */
  with(src) { return new Source(src, this.index); }
  note(s) {
    if (s.type === 'Assign' && s.targets.length === 1) {
      const [t] = s.targets;
      if (t.type === 'Name') this.names.set(t.name, { node: s.value, stmt: s, extra: new Map() });
      else if (t.type === 'Index' && t.value.type === 'Name' && t.index.type === 'Str') this.names.get(t.value.name)?.extra.set(t.index.value, s.value);
    } else if (s.type === 'Def') this.names.set(s.name, { node: s, stmt: s, extra: new Map() });
    else if (['For', 'While', 'If', 'Try', 'Aug'].includes(s.type)) this.poison(s);
    else if (s.type === 'Expr' && s.value.type === 'Call' && s.value.fn.type === 'Attr' && s.value.fn.value.type === 'Name') { const b = this.names.get(s.value.fn.value.name); if (b) b.dynamic = true; }
  }
  /** Names that a loop or condition changes cannot be edited in the form. */
  poison(s) {
    const text = this.src.slice(s.start, s.end);
    for (const m of text.matchAll(/^\s*(\w+)\s*(?:=[^=]|\+=|\[[^\]]*\]\s*=[^=]|\.(?:append|insert|update|extend)\()/gm)) {
      const b = this.names.get(m[1]);
      if (b) b.dynamic = true; else this.names.set(m[1], { node: s, stmt: s, extra: new Map(), dynamic: true });
    }
  }
  /** The node a name stands for. */
  follow(node, seen = 0) {
    if (node?.type !== 'Name' || seen > 8) return node;
    const b = this.names.get(node.name);
    if (!b || b.dynamic || b.node.type === 'Def') return node;
    const n = this.follow(b.node, seen + 1);
    if (b.extra.size && n.type === 'Dict') this.overrides = (this.overrides ?? new Map()).set(n, b.extra);
    return n;
  }
  /** Node at a path such as ['block_params', 0, 'f1_params', 'u_min']; undefined when absent. */
  at(path) {
    let n = this.root;
    for (const k of path) {
      n = this.follow(n);
      if (n?.type === 'Dict' && typeof k === 'string') {
        const over = this.overrides?.get(n)?.get(k);
        n = over ?? n.items.findLast(([q]) => q?.type === 'Str' && q.value === k)?.[1];
      } else if ((n?.type === 'List' || n?.type === 'Tuple') && typeof k === 'number') n = n.items[k];
      else return undefined;
      if (!n) return undefined;
    }
    return n;
  }
  /** Can values be added at this path? */
  editable(path) { return this.follow(this.at(path))?.type === 'Dict'; }
  text(path) { const n = this.at(path); return n ? this.src.slice(n.start, n.end) : undefined; }
  keys(path) { const n = this.follow(this.at(path)); return n?.type === 'Dict' ? [...new Set([...n.items.map(([k]) => k?.value).filter((k) => typeof k === 'string'), ...(this.overrides?.get(n)?.keys() ?? [])])] : []; }
  length(path) { const n = this.follow(this.at(path)); return n?.type === 'List' || n?.type === 'Tuple' ? n.items.length : 0; }
  line(path) { return this.at(path)?.line; }
  /** Plain value of a node written as a literal, or undefined. */
  literal(path) { return literal(this.follow(this.at(path))); }

  indentOf(pos) { const from = this.src.lastIndexOf('\n', pos - 1) + 1; return /^[ \t]*/.exec(this.src.slice(from, pos))[0]; }
  splice(start, end, text) { return this.src.slice(0, start) + text + this.src.slice(end); }

  /** Returns the script with the value at `path` replaced or added. */
  set(path, text) {
    const n = this.at(path);
    if (n) return this.splice(n.start, n.end, text);
    const key = path.at(-1), owner = this.follow(this.at(path.slice(0, -1)));
    if (typeof key !== 'string') throw new EditError('This entry does not exist.');
    if (owner === undefined && path.length > 1) return this.set(path.slice(0, -1), `{${pyQuote(key)}: ${text}}`);
    if (owner?.type !== 'Dict') throw new EditError('This part is built by code. Change it in the Code tab.');
    return this.insert(owner, `${pyQuote(key)}: ${text}`, owner.items.map(([k, v]) => ({ start: k ? k.start : v.start - 2, end: v.end })));
  }
  /** Adds an entry at the end of a bracketed list or dictionary. */
  insert(node, entry, ranges) {
    const last = ranges.at(-1);
    if (!last) return this.splice(node.start + 1, node.end - 1, entry);
    const rest = this.src.slice(last.end, node.end - 1);
    const comma = /^\s*,/.exec(rest);
    const multi = this.src.slice(node.start, last.start).includes('\n');
    const own = /^[ \t]*$/.test(this.src.slice(this.src.lastIndexOf('\n', last.start - 1) + 1, last.start));
    let pad = ' ';
    if (multi || this.src.slice(node.start, node.end).length > 90) {
      const ref = own ? last.start : ranges.findLast((r) => /^[ \t]*$/.test(this.src.slice(this.src.lastIndexOf('\n', r.start - 1) + 1, r.start)))?.start;
      const col = ref !== undefined ? this.indentOf(ref) : ' '.repeat(ranges[0].start - this.src.lastIndexOf('\n', ranges[0].start - 1) - 1);
      pad = `\n${col}`;
    }
    const pos = last.end + (comma ? comma[0].length : 0);
    return this.splice(pos, pos, `${comma ? '' : ','}${pad}${entry}${comma ? ',' : ''}`);
  }
  ranges(node) { return node.type === 'Dict' ? node.items.map(([k, v]) => ({ start: k ? k.start : v.start - 2, end: v.end })) : node.items; }
  remove(path) {
    const owner = this.follow(this.at(path.slice(0, -1))), key = path.at(-1);
    if (!this.at(path)) return this.src;
    if (typeof key === 'string' && this.overrides?.get(owner)?.has(key)) throw new EditError('This value is set by a separate line of code. Change it in the Code tab.');
    const list = this.ranges(owner);
    const i = typeof key === 'number' ? key : owner.items.findLastIndex(([q]) => q?.value === key);
    const r = list[i];
    const after = /^\s*,[ \t]*/.exec(this.src.slice(r.end, owner.end));
    let { start, end } = r;
    if (after) {
      end += after[0].length;
      const nl = /^\n/.exec(this.src.slice(end));
      const from = this.src.lastIndexOf('\n', start - 1) + 1;
      if (nl && /^[ \t]*$/.test(this.src.slice(from, start)) && from > owner.start) { start = from; end += 1; }
    } else if (i > 0) start = list[i - 1].end;
    return this.splice(start, end, '');
  }
  append(path, text) {
    const node = this.follow(this.at(path));
    if (!node) return this.set(path, `[${text}]`);
    if (node.type !== 'List') throw new EditError('This list is built by code. Change it in the Code tab.');
    return this.insert(node, text, node.items);
  }
  move(path, from, to) {
    const node = this.follow(this.at(path));
    if (node?.type !== 'List') throw new EditError('This list is built by code. Change it in the Code tab.');
    const [a, b] = [node.items[from], node.items[to]].sort((p, q) => p.start - q.start);
    const s = this.src;
    return s.slice(0, a.start) + s.slice(b.start, b.end) + s.slice(a.end, b.start) + s.slice(a.start, a.end) + s.slice(b.end);
  }
  /** Adds `name = {...}` before the main dictionary and puts the name in the list of blocks. */
  addBlock(text) {
    const taken = new Set([...this.names.keys()]);
    let i = this.length(['block_params']) + 1;
    while (taken.has(`block_${i}`)) i += 1;
    const next = this.with(this.append(['block_params'], `block_${i}`));
    const list = next.at(['block_params']);
    const holder = [...next.names.values()].filter((b) => b.stmt.type === 'Assign' && b.stmt.start <= list.start && b.stmt.end >= next.follow(list).end);
    const start = Math.min(next.call.stmt.start, ...holder.map((b) => b.stmt.start), ...[...next.names.values()].filter((b) => next.follow(b.node) === next.follow(list) || next.follow(b.node) === next.root).map((b) => b.stmt.start));
    return { src: next.splice(start, start, `block_${i} = ${text}\n\n`), index: this.length(['block_params']) };
  }
}

export function literal(n) {
  if (!n) return undefined;
  switch (n.type) {
    case 'Num': case 'Str': case 'Const': return n.value;
    case 'Unary': { const v = literal(n.value); return typeof v === 'number' ? (n.op === '-' ? -v : v) : undefined; }
    case 'List': case 'Tuple': { const l = n.items.map(literal); return l.includes(undefined) ? undefined : l; }
    default: return undefined;
  }
}

/** Message if `text` is not one valid Python expression, else null. */
export function checkExpression(text) {
  if (!text.trim()) return 'Enter a value.';
  try { parseExpression(text); return null; } catch (e) { return e.message; }
}
/** "lambda u: body" as [parameters, body], or null. */
export function lambdaParts(text) {
  const m = /^\s*lambda\s+([\w\s,]+):\s*([\s\S]+)$/.exec(text ?? '');
  return m ? [m[1].trim(), m[2].trim()] : null;
}

/** Turns an engine location such as "block_params[0].f1_params.u_min" into a path. */
export const pathOf = (where) => (where ?? '').split('.').flatMap((p) => { const m = /^(\w+)((?:\[\d+\])*)$/.exec(p); return m ? [m[1], ...[...m[2].matchAll(/\d+/g)].map(Number)] : []; });
