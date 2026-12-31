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
  // minutes, by the formula of C. D. H. Williams
  const egg = (m, yolk, start) => (m ** (2 / 3) * 3.7 * 1.038 ** (1 / 3) * Math.log((0.76 * (start - 100)) / (yolk - 100))) / (0.0054 * Math.PI ** 2 * ((4 * Math.PI) / 3) ** (2 / 3) * 60);
  // [example, block, formula of the middle scale, pairs of the outer scales]
  it.each([
    ['ex_one_rep_max', 0, (w, r) => w * (1 + r / 30), [[40, 2], [100, 5], [60, 12], [300, 15]]],
    ['ex_transposition', 0, (n, i) => n + i, [[48, -14], [60, -9], [66, 0], [72, 12]]],
    ['ex_blood_alcohol', 0, (d, w) => (1.4 * d) / (0.68 * w), [[1, 150], [4, 80], [7.5, 62], [15, 45]]],
    ['ex_blood_alcohol', 1, (d, w) => (1.4 * d) / (0.55 * w), [[1, 150], [2, 60], [7.5, 62], [15, 40]]],
    ['ex_pizza', 0, (p, d) => (400 * p) / (Math.PI * d * d), [[4, 55], [12, 30], [50, 18], [20, 45]]],
    ['ex_love_heart', 0, (a, b) => (a * b) / (a + b), [[0.5, 9], [3, 6], [10, 10], [1, 1]]],
    ['ex_times_table', 0, (a, b) => a * b, [[2, 2], [7, 8], [12, 9], [2.5, 4]]],
    ['ex_bike_gears', 0, (ring, cog) => (Math.PI * 0.672 * ring) / cog, [[50, 17], [34, 34], [53, 11], [30, 51]]],
    ['ex_tree_height', 0, (s, p) => s / p, [[12, 0.8], [5, 2], [40, 1.6], [3, 0.4]]],
    ['ex_boiled_egg', 0, (m, t) => egg(m, t, 4), [[57, 63], [40, 70], [80, 82], [67, 66]]],
    ['ex_boiled_egg', 1, (m, t) => egg(m, t, 21), [[57, 63], [40, 70], [80, 82], [67, 66]]],
    ['ex_ohms_law', 0, (v, a) => v / a, [[230, 10], [12, 2], [5, 0.5], [120, 1]]],
    ['ex_adding_snake', 0, (a, b) => a + b, [[4, 8], [1, 2], [9.5, 10], [5, 5]]],
    ['ex_fish_weight', 0, (l, g) => (l * g * g) / 800, [[20, 12], [50, 30], [12, 7], [35, 18]]],
  ])('%s block %i follows its formula', (name, block, f, pairs) => {
    const b = compile(readExample(name)).nomo.blocks;
    for (const [p, q] of pairs) {
      const r = solveReading(b, [{ block, slot: 0, value: p }, { block, slot: 2, value: q }]);
      expect(r.row[block][1].u / f(p, q), `${p}, ${q}`).toBeCloseTo(1, 3);
    }
  });
  const read = (name, knowns, block, slot) => solveReading(compile(readExample(name)).nomo.blocks, knowns.map(([b, s, value]) => ({ block: b, slot: s, value }))).row[block][slot].u;
  it.each([[30, -10], [10, 0], [60, -35], [100, 5]])('wind chill at %d km/h and %d degrees', (v, t) => {
    const p = v ** 0.16;
    expect(read('ex_wind_chill', [[0, 0, v], [0, 1, t]], 0, 2)).toBeCloseTo(13.12 + 0.6215 * t - 11.37 * p + 0.3965 * t * p, 2);
  });
  it.each([[32, 0.95], [10, 0.5], [50, 0.99], [15, 0]])('twin paradox: %d years at %d', (years, v) => {
    expect(read('ex_twin_paradox', [[0, 0, years], [0, 1, v]], 0, 2)).toBeCloseTo(years * Math.sqrt(1 - v * v), 2);
  });
  it.each([[45, 20], [60, 30], [80, 15], [80, 25], [12, 35], [30, 30]])('witch hat: angles of %d and %d degrees', (b, c) => {
    expect(read('ex_witch_hat', [[0, 1, b], [0, 2, c]], 0, 0)).toBeCloseTo(180 - b - c, 2);
  });
  it.each([[80, 55], [60.5, 60], [65, 65]])('gives no answer rather than a value that is already set: %d, %d', (b, c) => {
    const r = solveReading(compile(readExample('ex_witch_hat').replace("'Third angle', 10.0, 60.0", "'Third angle', 10.0, 70.0")).nomo.blocks, [{ block: 0, slot: 1, value: b }, { block: 0, slot: 2, value: c }]);
    expect(r.row[0][0]).toBeNull();
  });
  it.each([[18, 52], [-23, 60], [0, 40], [23.4, 30]])('day length: sun at %d, latitude %d', (d, lat) => {
    const tan = (x) => Math.tan((x * Math.PI) / 180);
    expect(read('ex_day_length', [[0, 0, d], [0, 1, lat]], 0, 2)).toBeCloseTo((Math.acos(-tan(d) * tan(lat)) * 24) / Math.PI, 2);
  });
  it.each([[80, 0.5], [130, 0.75], [50, 0.1], [30, 0.2]])('stopping from %d km/h with grip %d', (kmh, grip) => {
    const v = kmh / 3.6;
    expect(read('ex_stopping_distance', [[0, 1, kmh], [0, 2, grip]], 0, 0)).toBeCloseTo(1.5 * v + (v * v) / (2 * 9.81 * grip), 1);
  });
  it.each([[190, 8], [95, 4], [400, 12], [65, 0]])('caffeine: %d mg after %d hours', (mg, h) => {
    expect(read('ex_caffeine', [[0, 0, mg], [0, 1, h]], 0, 2)).toBeCloseTo(mg * 0.5 ** (h / 4), 2);
  });
  it.each([[50, 17, 90], [34, 32, 60], [53, 11, 110]])('speed with %d and %d teeth at %d rpm', (ring, cog, rpm) => {
    expect(read('ex_bike_gears', [[0, 0, ring], [0, 2, cog], [1, 2, rpm]], 1, 0)).toBeCloseTo((Math.PI * 0.672 * ring * rpm * 0.06) / cog, 1);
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
