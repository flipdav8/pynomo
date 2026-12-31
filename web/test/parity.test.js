import { describe, expect, it } from 'vitest';
import { build, compare, fixtureNames, readFixture } from './parity.js';

// Differences that are intended or that come from rounding in the original.
// Numbers are [missing, extra] for lines, circles and texts.
const KNOWN = {
  // Equally good labels: pynomo's choice between them hangs on the last digit of a float.
  LC_filter: { texts: [4, 4] },
  extra_type3: { texts: [4, 4] },
  // As above, plus the title of the contours, which Python 3 loses for an odd number of contours.
  ex_rfset: { texts: [4, 4] },
  // pynomo sends one index line far off the paper; here it meets the scales.
  ex_amortized_loan: { lines: [3, 3], circles: [8, 8], texts: [2, 2] },
  // Lines with an arrow stop at the arrow head, as PyX draws them; the reference lists the full line.
  ex_axes_7_1: { lines: [2, 4] },
  // pynomo draws the line of a "manual line" scale up to one step past its end.
  ex_transposition: { lines: [3, 3] },
  ex_times_table: { lines: [5, 5] },
  ex_wind_chill: { lines: [2, 2] },
  ex_twin_paradox: { lines: [2, 2] },
  ex_ohms_law: { lines: [1, 1] },
  ex_stopping_distance: { lines: [2, 2] },
  // A title (not visible) of a level scale, placed as for ex_bayes_circular.
  ex_boiled_egg: { texts: [1, 1] },
  // The title of LR- (not visible) belongs at the highest point of a level scale, which rounding decides.
  ex_bayes_circular: { lines: [16, 16], texts: [1, 1] },
  // Index line of a scale moved by align_x_offset: pynomo moves the line the wrong way.
  extra_angles: { lines: [1, 1], circles: [0, 2] },
};

describe('drawings match the original Python', () => {
  it.each(fixtureNames)('%s', (name) => {
    const r = compare(readFixture(name), build(name).canvas.ops, 0.05);
    for (const kind of ['lines', 'circles', 'texts']) {
      const [missing, extra] = KNOWN[name]?.[kind] ?? [0, 0];
      const list = (l) => l.slice(0, 5).map((q) => `${q.s ?? q.kind} ${q.v.map((x) => x.toFixed(2))}`);
      expect(r[kind].missing.length, `${kind} missing: ${list(r[kind].missing).join('; ')}`).toBeLessThanOrEqual(missing);
      expect(r[kind].extra.length, `${kind} extra: ${list(r[kind].extra).join('; ')}`).toBeLessThanOrEqual(extra);
    }
  });
});
