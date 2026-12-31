// Draws the small pictures of the examples gallery: node tools/make_thumbs.mjs
// Needs pdftoppm (poppler-utils).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { compile } from '../src/model/compile.js';
import { toPdf } from '../src/render/print.js';

const examples = new URL('../../examples/', import.meta.url), out = new URL('../src/thumbs/', import.meta.url);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbs-'));
for (const f of fs.readdirSync(examples).filter((n) => /^(ex_|LC_).*\.py$/.test(n))) {
  const name = f.slice(0, -3), r = compile(fs.readFileSync(new URL(f, examples), 'utf8'));
  const pdf = path.join(tmp, `${name}.pdf`);
  fs.writeFileSync(pdf, await toPdf(r.scene));
  execFileSync('pdftoppm', ['-gray', '-png', '-singlefile', '-scale-to', '300', pdf, new URL(name, out).pathname]);
}
