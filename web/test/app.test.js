// The parts between the engine and the screen: running scripts, editing them in place, reading values, and files.
import { describe, expect, it } from 'vitest';
import { compile } from '../src/model/compile.js';
import { Source } from '../src/model/source.js';
import { NEW_BLOCK, blankScript } from '../src/model/schema.js';
import { runScript } from '../src/python/script.js';
import { initialKnowns, readable, slots, solveReading, withReading } from '../src/model/reading.js';
import { scene } from '../src/render/scene.js';
import { toSvg } from '../src/render/svg.js';
import { toEps, toPdf } from '../src/render/print.js';
import { fixtureNames, readExample } from './parity.js';

describe('new nomograms', () => {
  it.each(Object.keys(NEW_BLOCK))('%s draws without errors or warnings', (type) => {
    const r = compile(blankScript(type, 'Title'));
    expect(r.error).toBeNull();
    expect(r.warnings).toEqual([]);
    expect(r.scene.shapes.length).toBeGreaterThan(10);
  });
});

describe('editing a script in place', () => {
  it.each(fixtureNames)('%s survives every kind of edit', (name) => {
    const s = new Source(readExample(name));
    for (const path of [['paper_width'], ['new_key'], ['block_params', 0, 'new_key']]) {
      const out = s.set(path, '7.5');
      expect(new Source(out).text(path)).toBe('7.5');
      runScript(out);
    }
    runScript(s.remove(['block_params', 0, 'isopleth_values']));
    const added = s.addBlock(NEW_BLOCK.type_8);
    expect(runScript(added.src).params[0].block_params.length).toBe(added.index + 1);
  });
  it('keeps comments and the rest of the file', () => {
    const src = readExample('ex_BMI'), out = new Source(src).set(['paper_height'], '15.0');
    expect(out).toBe(src.replace("'paper_height': 12.0", "'paper_height': 15.0"));
  });
});

describe('reading values', () => {
  it('solves the body mass index', () => {
    const c = compile(readExample('ex_BMI')), b = c.nomo.blocks;
    const r = solveReading(b, [{ block: 0, slot: 0, value: 1.8 }, { block: 0, slot: 2, value: 81 }]);
    const s = slots(b).find((q) => q.block === 0 && q.slot === 1);
    expect(Number(readable(s.atom, r.row[0][1].u))).toBeCloseTo(25, 1);
  });
  // [example, block, formula of the middle scale, pairs of the outer scales]
  it.each([
    ['ex_one_rep_max', 0, (w, r) => w * (1 + r / 30), [[40, 2], [100, 5], [60, 12], [300, 15]]],
    ['ex_transposition', 0, (n, i) => n + i, [[48, -14], [60, -9], [66, 0], [72, 12]]],
    ['ex_blood_alcohol', 0, (d, w) => (1.4 * d) / (0.68 * w), [[1, 150], [4, 80], [7.5, 62], [15, 45]]],
    ['ex_blood_alcohol', 1, (d, w) => (1.4 * d) / (0.55 * w), [[1, 150], [2, 60], [7.5, 62], [15, 40]]],
    ['ex_pizza', 0, (p, d) => (400 * p) / (Math.PI * d * d), [[4, 55], [12, 30], [50, 18], [20, 45]]],
    ['ex_love_heart', 0, (a, b) => (a * b) / (a + b), [[0.5, 9], [3, 6], [10, 10], [1, 1]]],
    ['ex_fish_weight', 0, (l, g) => (l * g * g) / 800, [[20, 12], [50, 30], [12, 7], [35, 18]]],
  ])('%s block %i follows its formula', (name, block, f, pairs) => {
    const b = compile(readExample(name)).nomo.blocks;
    for (const [p, q] of pairs) {
      const r = solveReading(b, [{ block, slot: 0, value: p }, { block, slot: 2, value: q }]);
      expect(r.row[block][1].u / f(p, q), `${p}, ${q}`).toBeCloseTo(1, 3);
    }
  });
  it.each(fixtureNames.filter((n) => !/axes/.test(n)))('%s gives a whole line that can be kept', (name) => {
    const c = compile(readExample(name)), b = c.nomo.blocks, r = solveReading(b, initialKnowns(b));
    expect(r.iso.complete(0)).toBe(true);
    expect(compile(withReading(c.source, b, r)).error).toBeNull();
  });
});

describe('scripts from other people', () => {
  it.each([
    ['import requests', /not available/], ['open("x")', /not defined/], ['().__class__.__bases__', /./], ['x = "".constructor', /./], ['window', /not defined/], ['while True:\n    pass', /./],
  ])('%s stops with a message', (src, message) => {
    const r = compile(src);
    expect(r.error.message).toMatch(message);
  });
});

describe('files', () => {
  it('writes SVG, PDF and EPS', async () => {
    const { scene: sc } = compile(readExample('ex_BMI'));
    expect(toSvg(sc)).toMatch(/^(<\?xml[^>]*>\s*)?<svg[\s\S]*<\/svg>\s*$/);
    const pdf = await toPdf(sc), text = new TextDecoder('latin1').decode(pdf);
    expect(text.startsWith('%PDF-1.')).toBe(true);
    const at = Number(/startxref\s+(\d+)/.exec(text)[1]);
    expect(text.slice(at, at + 4)).toBe('xref');
    expect(toEps(sc)).toMatch(/^%!PS-Adobe-3\.0 EPSF-3\.0[\s\S]*%%BoundingBox: 0 0 \d+ \d+/);
  });
  it('draws nothing for an empty canvas', () => { expect(scene([]).shapes).toEqual([]); });
});
