// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// Tokeniser and parser for the part of Python that pynomo scripts use.
// Every node keeps its source range, so scripts can be taken apart and rebuilt.

export class PyError extends Error {
  constructor(message, line, kind = 'Error') {
    super(message);
    this.name = 'PyError';
    this.line = line;
    this.kind = kind;
  }
}

const KEYWORDS = new Set(['False', 'None', 'True', 'and', 'as', 'assert', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except',
  'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield', 'async', 'await']);
const OPS = ['**=', '//=', '>>=', '<<=', '...', '!=', '>=', '<=', '==', '->', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '@=', ':=', '**', '//', '<<', '>>',
  '+', '-', '*', '/', '%', '@', '&', '|', '^', '~', '<', '>', '(', ')', '[', ']', '{', '}', ',', ':', '.', ';', '='];
const ESC = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', a: '\x07', b: '\b', f: '\f', v: '\v', 0: '\0' };

function unescape(s) {
  return s.replace(/\\(\r?\n|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[\s\S])/g, (m, e) => {
    if (e.endsWith('\n')) return '';
    if (e.length > 1) return String.fromCodePoint(parseInt(e.slice(1), 16));
    return e in ESC ? ESC[e] : m;
  });
}

export function tokenize(src, line = 1) {
  const out = [];
  const indents = [0];
  let i = 0, depth = 0, bol = true;
  const push = (type, value, start, end) => out.push({ type, value, start, end, line });
  while (i < src.length) {
    if (bol && depth === 0) {
      let col = 0, j = i;
      for (; src[j] === ' ' || src[j] === '\t' || src[j] === '\f'; j += 1) col = src[j] === '\t' ? (Math.floor(col / 8) + 1) * 8 : col + 1;
      if (src[j] === '#') while (j < src.length && src[j] !== '\n') j += 1;
      if (src[j] === '\r') j += 1;
      if (j >= src.length) break;
      if (src[j] === '\n') { i = j + 1; line += 1; continue; }
      i = j;
      if (col > indents.at(-1)) { indents.push(col); push('indent', '', i, i); }
      while (col < indents.at(-1)) { indents.pop(); push('dedent', '', i, i); }
      if (col !== indents.at(-1)) throw new PyError('The indentation does not match any outer level.', line, 'SyntaxError');
      bol = false;
    }
    const c = src[i];
    if (c === '\n') {
      if (depth === 0) { push('newline', '\n', i, i + 1); bol = true; }
      i += 1; line += 1; continue;
    }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\uFEFF') { i += 1; continue; }
    if (c === '#') { while (i < src.length && src[i] !== '\n') i += 1; continue; }
    if (c === '\\' && /^\\\r?\n/.test(src.slice(i, i + 3))) { i += src[i + 1] === '\r' ? 3 : 2; line += 1; continue; }
    const str = /^([rRbBuUfF]{0,2})('''|"""|'|")/.exec(src.slice(i, i + 5));
    if (str) {
      const [, prefix, q] = str;
      const start = i, startLine = line;
      let j = i + str[0].length;
      const from = j;
      for (;;) {
        if (j >= src.length || (q.length === 1 && src[j] === '\n')) throw new PyError('This text is missing its closing quote.', startLine, 'SyntaxError');
        if (src[j] === '\\') { if (src[j + 1] === '\n') line += 1; j += 2; continue; }
        if (src.startsWith(q, j)) break;
        if (src[j] === '\n') line += 1;
        j += 1;
      }
      const raw = src.slice(from, j);
      const p = prefix.toLowerCase();
      i = j + q.length;
      out.push({ type: 'string', value: raw, raw: p.includes('r'), f: p.includes('f'), start, end: i, line: startLine });
      continue;
    }
    const num = /^(0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(\d[\d_]*)?\.?\d[\d_]*\.?([eE][-+]?\d+)?|\d[\d_]*\.?([eE][-+]?\d+)?)/.exec(src.slice(i, i + 60));
    if (num && /[\d.]/.test(c)) {
      const m = /^0[xXbBoO]/.test(num[0]) ? num[0] : /^(\d[\d_]*(\.[\d_]*)?|\.\d[\d_]*)([eE][-+]?\d+)?/.exec(src.slice(i, i + 60))[0];
      push('number', Number(m.replace(/_/g, '')), i, i + m.length);
      i += m.length;
      if (/[jJ]/.test(src[i] ?? '')) throw new PyError('Complex numbers are not supported.', line, 'SyntaxError');
      continue;
    }
    const name = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(i, i + 200));
    if (name) { push(KEYWORDS.has(name[0]) ? 'kw' : 'name', name[0], i, i + name[0].length); i += name[0].length; continue; }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new PyError(`Unexpected character "${c}".`, line, 'SyntaxError');
    if ('([{'.includes(op)) depth += 1;
    if (')]}'.includes(op)) depth = Math.max(0, depth - 1);
    push('op', op, i, i + op.length);
    i += op.length;
  }
  if (out.length && out.at(-1).type !== 'newline') push('newline', '\n', src.length, src.length);
  while (indents.length > 1) { indents.pop(); push('dedent', '', src.length, src.length); }
  push('eof', '', src.length, src.length);
  return out;
}

const BIN = [['|'], ['^'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '//', '%', '@']];
const CMP = ['<', '>', '==', '>=', '<=', '!='];
const AUG = ['+=', '-=', '*=', '/=', '//=', '%=', '**=', '&=', '|=', '^=', '>>=', '<<='];

class Parser {
  constructor(src, line) { this.src = src; this.t = tokenize(src, line); this.p = 0; }
  get cur() { return this.t[this.p]; }
  next() { return this.t[this.p++]; }
  is(v, type) { const c = this.cur; return c.value === v && (type ? c.type === type : c.type === 'op' || c.type === 'kw'); }
  eat(v) { if (this.is(v)) { this.p += 1; return true; } return false; }
  fail(msg, tok = this.cur) { throw new PyError(msg, tok.line, 'SyntaxError'); }
  expect(v) {
    if (this.is(v)) return this.next();
    const c = this.cur;
    const got = c.type === 'newline' || c.type === 'eof' ? 'the end of the line' : c.type === 'indent' ? 'an indented line' : `"${this.src.slice(c.start, c.end)}"`;
    return this.fail(`Expected "${v}" but found ${got}.`);
  }
  name() { if (this.cur.type !== 'name') this.fail(`Expected a name but found "${this.src.slice(this.cur.start, this.cur.end)}".`); return this.next().value; }
  node(type, from, props) { return { type, start: from.start, end: this.t[this.p - 1].end, line: from.line, ...props }; }

  file() {
    const body = [];
    while (this.cur.type !== 'eof') {
      if (this.cur.type === 'newline') { this.next(); continue; }
      if (this.cur.type === 'indent') this.fail('This line is indented for no reason.');
      body.push(...this.statement());
    }
    return body;
  }
  block() {
    this.expect(':');
    if (this.cur.type !== 'newline') return this.simpleLine();
    this.next();
    if (this.cur.type !== 'indent') this.fail('Expected an indented block.');
    this.next();
    const body = [];
    while (this.cur.type !== 'dedent' && this.cur.type !== 'eof') {
      if (this.cur.type === 'newline') { this.next(); continue; }
      body.push(...this.statement());
    }
    if (this.cur.type === 'dedent') this.next();
    return body;
  }
  statement() {
    const from = this.cur;
    if (from.type === 'op' && from.value === '@') this.fail('Decorators are not supported.');
    if (from.type === 'kw') {
      switch (from.value) {
        case 'def': {
          this.next();
          const name = this.name();
          this.expect('(');
          const params = this.params(')');
          this.expect(')');
          if (this.eat('->')) this.expr();
          const body = this.block();
          return [{ ...this.node('Def', from, { name, params, body }), end: body.at(-1).end }];
        }
        case 'if': {
          this.next();
          const test = this.expr();
          const body = this.block();
          let orelse = [];
          if (this.is('elif')) { this.cur.value = 'if'; orelse = this.statement(); } else if (this.eat('else')) orelse = this.block();
          return [{ ...this.node('If', from, { test, body, orelse }), end: (orelse.at(-1) ?? body.at(-1)).end }];
        }
        case 'while': {
          this.next();
          const test = this.expr();
          const body = this.block();
          const orelse = this.eat('else') ? this.block() : [];
          return [this.node('While', from, { test, body, orelse })];
        }
        case 'for': {
          this.next();
          const target = this.targets();
          this.expect('in');
          const iter = this.tuple();
          const body = this.block();
          const orelse = this.eat('else') ? this.block() : [];
          return [{ ...this.node('For', from, { target, iter, body, orelse }), end: (orelse.at(-1) ?? body.at(-1)).end }];
        }
        case 'try': {
          this.next();
          const body = this.block();
          const handlers = [];
          while (this.eat('except')) {
            let kind = null, name = null;
            if (!this.is(':')) { kind = this.expr(); if (this.eat('as')) name = this.name(); }
            handlers.push({ kind, name, body: this.block() });
          }
          const orelse = this.eat('else') ? this.block() : [];
          const final = this.eat('finally') ? this.block() : [];
          return [this.node('Try', from, { body, handlers, orelse, final })];
        }
        case 'class': this.fail('Classes are not supported here. Functions and dictionaries are.'); break;
        case 'with': this.fail('"with" is not supported: scripts cannot open files in the browser.'); break;
        case 'async': case 'await': case 'yield': this.fail(`"${from.value}" is not supported.`); break;
        default:
      }
    }
    return this.simpleLine();
  }
  simpleLine() {
    const out = [this.simple()];
    while (this.eat(';')) if (this.cur.type !== 'newline') out.push(this.simple());
    if (this.cur.type !== 'newline' && this.cur.type !== 'eof') this.fail(`Unexpected "${this.src.slice(this.cur.start, this.cur.end)}".${this.cur.type === 'name' || this.cur.type === 'string' || this.cur.type === 'number' ? ' Is a comma or an operator missing before it?' : ''}`);
    if (this.cur.type === 'newline') this.next();
    return out;
  }
  simple() {
    const from = this.cur;
    if (from.type === 'kw') {
      const ends = () => this.cur.type === 'newline' || this.is(';');
      switch (from.value) {
        case 'pass': case 'break': case 'continue': this.next(); return this.node(from.value, from, {});
        case 'return': { this.next(); const value = ends() ? null : this.tuple(); return this.node('Return', from, { value }); }
        case 'raise': { this.next(); const value = ends() ? null : this.expr(); if (this.eat('from')) this.expr(); return this.node('Raise', from, { value }); }
        case 'global': case 'nonlocal': {
          this.next();
          const names = [this.name()];
          while (this.eat(',')) names.push(this.name());
          return this.node('Global', from, { names, kind: from.value });
        }
        case 'assert': { this.next(); const test = this.expr(); const msg = this.eat(',') ? this.expr() : null; return this.node('Assert', from, { test, msg }); }
        case 'del': { this.next(); const target = this.targets(); return this.node('Del', from, { target }); }
        case 'import': {
          this.next();
          const names = [];
          do {
            let n = this.name();
            while (this.eat('.')) n += `.${this.name()}`;
            names.push([n, this.eat('as') ? this.name() : null]);
          } while (this.eat(','));
          return this.node('Import', from, { names });
        }
        case 'from': {
          this.next();
          let mod = '';
          while (this.eat('.')) mod += '.';
          if (this.cur.type === 'name') mod += this.name();
          while (this.eat('.')) mod += `.${this.name()}`;
          this.expect('import');
          if (this.eat('*')) return this.node('From', from, { module: mod, names: '*' });
          const paren = this.eat('(');
          const names = [];
          do { if (paren && this.is(')')) break; const n = this.name(); names.push([n, this.eat('as') ? this.name() : null]); } while (this.eat(','));
          if (paren) this.expect(')');
          return this.node('From', from, { module: mod, names });
        }
        default:
      }
    }
    if (from.type === 'name' && from.value === 'print' && ['string', 'number', 'name'].includes(this.t[this.p + 1]?.type)) this.fail('In Python 3, print needs brackets: print(...).');
    const first = this.tuple();
    if (this.cur.type === 'op' && AUG.includes(this.cur.value)) {
      this.checkTarget(first);
      const op = this.next().value.slice(0, -1);
      return this.node('Aug', from, { target: first, op, value: this.tuple() });
    }
    if (this.eat(':')) { this.expr(); if (!this.eat('=')) return this.node('pass', from, {}); return this.node('Assign', from, { targets: [first], value: this.tuple() }); }
    if (this.is('=')) {
      const targets = [first];
      let value;
      while (this.eat('=')) { value = this.tuple(); targets.push(value); }
      targets.pop();
      targets.forEach((t) => this.checkTarget(t));
      return this.node('Assign', from, { targets, value });
    }
    return this.node('Expr', from, { value: first });
  }
  checkTarget(t) {
    if (t.type === 'Tuple' || t.type === 'List') t.items.forEach((q) => this.checkTarget(q));
    else if (!['Name', 'Attr', 'Index', 'Star'].includes(t.type)) this.fail('You cannot assign to this. Did you mean "=="?', t);
  }
  targets() {
    const from = this.cur;
    const items = [this.postfix()];
    let comma = false;
    while (this.eat(',')) { comma = true; if (this.is('in')) break; items.push(this.postfix()); }
    return comma ? this.node('Tuple', from, { items }) : items[0];
  }
  params(close) {
    const out = [];
    while (!this.is(close)) {
      if (this.eat('/')) { this.eat(','); continue; }
      const star = this.eat('**') ? '**' : this.eat('*') ? '*' : '';
      if (star === '*' && this.is(',')) { this.next(); continue; }
      const p = { name: this.name(), star, def: null };
      if (close === ')' && this.eat(':')) this.expr();
      if (this.eat('=')) p.def = this.expr();
      out.push(p);
      if (!this.eat(',')) break;
    }
    return out;
  }
  tuple() {
    const from = this.cur;
    const first = this.starred();
    if (!this.is(',')) return first;
    const items = [first];
    while (this.eat(',')) {
      const c = this.cur;
      if (c.type === 'newline' || c.type === 'eof' || (c.type === 'op' && [')', ']', '}', '=', ':', ';'].includes(c.value))) break;
      items.push(this.starred());
    }
    return this.node('Tuple', from, { items });
  }
  starred() {
    const from = this.cur;
    if (this.eat('*')) return this.node('Star', from, { value: this.expr() });
    return this.expr();
  }
  expr() {
    const from = this.cur;
    if (this.eat('lambda')) {
      const params = this.params(':');
      this.expect(':');
      return this.node('Lambda', from, { params, body: this.expr() });
    }
    const a = this.or();
    if (this.eat('if')) {
      const test = this.or();
      this.expect('else');
      return this.node('Cond', from, { test, a, b: this.expr() });
    }
    return a;
  }
  or() { const from = this.cur; let a = this.and(); while (this.eat('or')) a = this.node('Or', from, { a, b: this.and() }); return a; }
  and() { const from = this.cur; let a = this.not(); while (this.eat('and')) a = this.node('And', from, { a, b: this.not() }); return a; }
  not() { const from = this.cur; if (this.eat('not')) return this.node('Not', from, { value: this.not() }); return this.compare(); }
  compare() {
    const from = this.cur;
    const first = this.binary(0);
    const rest = [];
    for (;;) {
      let op = null;
      if (this.cur.type === 'op' && CMP.includes(this.cur.value)) op = this.next().value;
      else if (this.eat('in')) op = 'in';
      else if (this.is('not') && this.t[this.p + 1].value === 'in') { this.p += 2; op = 'not in'; } else if (this.eat('is')) op = this.eat('not') ? 'is not' : 'is';
      if (!op) break;
      rest.push([op, this.binary(0)]);
    }
    return rest.length ? this.node('Compare', from, { first, rest }) : first;
  }
  binary(level) {
    if (level === BIN.length) return this.unary();
    const from = this.cur;
    let a = this.binary(level + 1);
    while (this.cur.type === 'op' && BIN[level].includes(this.cur.value)) {
      const op = this.next().value;
      const b = this.binary(level + 1);
      a = this.node('Bin', from, { op, a, b });
    }
    return a;
  }
  unary() {
    const from = this.cur;
    if (from.type === 'op' && ['-', '+', '~'].includes(from.value)) { this.next(); const value = this.unary(); return this.node('Unary', from, { op: from.value, value }); }
    const a = this.postfix();
    if (this.eat('**')) { const b = this.unary(); return this.node('Bin', from, { op: '**', a, b }); }
    return a;
  }
  postfix() {
    const from = this.cur;
    let a = this.atom();
    for (;;) {
      if (this.eat('.')) a = this.node('Attr', from, { value: a, name: this.cur.type === 'kw' ? this.next().value : this.name() });
      else if (this.eat('(')) {
        const args = [];
        while (!this.is(')')) {
          const at = this.cur;
          if (this.eat('**')) args.push({ dstar: true, value: this.expr() });
          else if (this.eat('*')) args.push({ star: true, value: this.expr() });
          else if (at.type === 'name' && this.t[this.p + 1].type === 'op' && this.t[this.p + 1].value === '=') { this.p += 2; args.push({ name: at.value, value: this.expr() }); } else {
            const value = this.expr();
            args.push({ value: this.is('for') ? this.comprehension(at, 'Gen', { item: value }) : value });
          }
          if (!this.eat(',')) break;
        }
        this.expect(')');
        a = this.node('Call', from, { fn: a, args });
      } else if (this.eat('[')) {
        const at = this.cur;
        const items = [];
        let comma = false;
        do {
          if (this.is(']')) break;
          const parts = [null, null, null];
          let k = 0;
          if (!this.is(':')) parts[0] = this.expr();
          while (k < 2 && this.eat(':')) { k += 1; if (!this.is(':') && !this.is(']') && !this.is(',')) parts[k] = this.expr(); }
          items.push(k ? this.node('Slice', at, { parts }) : parts[0]);
          if (this.is(',')) comma = true;
        } while (this.eat(','));
        if (!items.length) this.fail('An index is missing here.');
        const index = comma ? this.node('Tuple', at, { items }) : items[0];
        this.expect(']');
        a = this.node('Index', from, { value: a, index });
      } else return a;
    }
  }
  comprehension(from, type, props) {
    const clauses = [];
    while (this.is('for') || this.is('if')) {
      if (this.eat('for')) { const target = this.targets(); this.expect('in'); clauses.push({ target, iter: this.or() }); } else { this.next(); clauses.push({ test: this.or() }); }
    }
    return this.node(type, from, { ...props, clauses });
  }
  atom() {
    const c = this.next();
    if (c.type === 'number') return this.node('Num', c, { value: c.value });
    if (c.type === 'name') return this.node('Name', c, { name: c.value });
    if (c.type === 'string') {
      const parts = [this.stringPart(c)];
      while (this.cur.type === 'string') parts.push(this.stringPart(this.next()));
      if (parts.every((p) => typeof p === 'string')) return this.node('Str', c, { value: parts.join('') });
      return this.node('FStr', c, { parts: parts.flat() });
    }
    if (c.type === 'kw') {
      if (c.value === 'True' || c.value === 'False') return this.node('Const', c, { value: c.value === 'True' });
      if (c.value === 'None') return this.node('Const', c, { value: null });
      this.p -= 1;
      if (c.value === 'lambda' || c.value === 'not') return this.expr();
    } else if (c.value === '(') {
      if (this.eat(')')) return this.node('Tuple', c, { items: [] });
      const v = this.tuple();
      if (this.is('for')) { const g = this.comprehension(c, 'Gen', { item: v }); this.expect(')'); return g; }
      this.expect(')');
      return v.type === 'Tuple' && v.start !== c.start ? this.node('Tuple', c, { items: v.items }) : { ...v, start: c.start, end: this.t[this.p - 1].end, paren: true };
    } else if (c.value === '[') {
      const items = [];
      while (!this.is(']')) {
        const v = this.starred();
        if (this.is('for')) { const g = this.comprehension(c, 'ListComp', { item: v }); this.expect(']'); g.end = this.t[this.p - 1].end; return g; }
        items.push(v);
        if (!this.eat(',')) break;
      }
      this.expect(']');
      return this.node('List', c, { items });
    } else if (c.value === '{') {
      const items = [];
      let set = false;
      while (!this.is('}')) {
        const at = this.cur;
        if (this.eat('**')) items.push([null, this.expr()]);
        else {
          const k = this.expr();
          if (this.eat(':')) {
            const v = this.expr();
            if (this.is('for')) { const g = this.comprehension(c, 'DictComp', { key: k, item: v }); this.expect('}'); g.end = this.t[this.p - 1].end; return g; }
            items.push([k, v]);
          } else { set = true; items.push([at, k]); }
        }
        if (!this.eat(',')) break;
      }
      this.expect('}');
      return set ? this.node('List', c, { items: items.map((q) => q[1]) }) : this.node('Dict', c, { items });
    }
    this.p = Math.max(0, this.t.indexOf(c));
    if (c.type === 'newline' || c.type === 'eof') return this.fail('This line ends too early.', c);
    return this.fail(`Unexpected "${this.src.slice(c.start, c.end)}".`, c);
  }
  stringPart(tok) {
    const cook = (s) => (tok.raw ? s : unescape(s));
    if (!tok.f) return cook(tok.value);
    const s = tok.value;
    const out = [];
    let text = '';
    for (let i = 0; i < s.length; i += 1) {
      if ((s[i] === '{' || s[i] === '}') && s[i + 1] === s[i]) { text += s[i]; i += 1; continue; }
      if (s[i] !== '{') { text += s[i]; continue; }
      let depth = 0, j = i + 1, quote = null, conv = null, colon = -1;
      for (; j < s.length; j += 1) {
        const ch = s[j];
        if (quote) { if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'") quote = ch;
        else if ('([{'.includes(ch)) depth += 1;
        else if (ch === '}' && depth === 0) break;
        else if (')]}'.includes(ch)) depth -= 1;
        else if (ch === ':' && depth === 0 && colon < 0) { colon = j; }
      }
      if (j >= s.length) this.fail('This f-string is missing a "}".', tok);
      let code = s.slice(i + 1, colon < 0 ? j : colon);
      const m = /!([rs])\s*$/.exec(code);
      if (m) { conv = m[1]; code = code.slice(0, m.index); }
      out.push(cook(text), { expr: parseExpression(code.trim(), tok.line), conv, spec: colon < 0 ? '' : s.slice(colon + 1, j) });
      text = '';
      i = j;
    }
    out.push(cook(text));
    return out;
  }
}

export const parse = (src, line = 1) => new Parser(src, line).file();
export function parseExpression(src, line = 1) {
  const p = new Parser(`(${src}\n)`, line);
  let e;
  try { e = p.tuple(); } catch (err) {
    if (p.p >= p.t.length - 3 && p.t[p.p]?.value === ')') throw new PyError('The expression is not finished.', line, 'SyntaxError');
    throw err;
  }
  if (p.cur.type !== 'newline' && p.cur.type !== 'eof') p.fail(`Unexpected "${p.src.slice(p.cur.start, p.cur.end)}" after the expression.`);
  return e;
}
