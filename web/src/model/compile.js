// Part of the pynomo web app. Licensed under the GNU GPL v3 or later.
// From script text to a drawing, with errors that say where to look.
import { runScript } from '../python/script.js';
import { nomographer, NomoError } from '../engine/nomographer.js';
import { PyError, resetBudget } from '../python/interpreter.js';
import { scene } from '../render/scene.js';
import { texErrors } from '../render/tex.js';
import { Source, pathOf } from './source.js';

export function describeError(e, source) {
  if (e instanceof PyError) return { message: e.message, line: e.line ?? null, path: null };
  if (e instanceof NomoError) {
    const path = pathOf(e.where);
    return { message: e.message, path: path.length ? path : null, line: path.length ? source?.line(path) ?? null : null };
  }
  if (e instanceof RangeError) return { message: 'The script is nested too deeply or asks for too much memory.', line: null, path: null };
  return { message: `This nomogram cannot be drawn: ${e.message}`, line: null, path: null };
}

/** pages: every nomogram or drawing the script makes. `index` picks one. */
export function compile(src, index = 0) {
  let source = null;
  const out = { src, source: null, pages: [], page: 0, nomo: null, scene: null, warnings: [], output: [], error: null, params: null };
  try {
    const run = runScript(src);
    out.output = run.output;
    out.pages = [...run.params.map((p, i) => ({ kind: 'nomogram', params: p, name: fileName(p, i) })), ...run.drawings.map((d) => ({ kind: 'drawing', canvas: d.canvas, name: d.name }))];
    out.page = Math.min(index, Math.max(0, out.pages.length - 1));
    source = new Source(src);
    if (source.count === run.params.length && source.count > 1) source = new Source(src, out.page);
    out.source = source;
    const page = out.pages[out.page];
    if (!page) { out.error = { message: 'The script makes no nomogram yet. End it with Nomographer(main_params).', line: null, path: null }; return out; }
    texErrors.clear();
    resetBudget();
    if (page.kind === 'nomogram') {
      out.params = page.params;
      out.nomo = nomographer(page.params);
      out.warnings = [...out.nomo.warnings];
      out.scene = scene(out.nomo.canvas.ops);
    } else out.scene = scene(page.canvas.ops);
    for (const [label, msg] of texErrors) out.warnings.push(`LaTeX problem in "${label}": ${msg}`);
  } catch (e) {
    try { source ??= new Source(src); } catch { /* the script itself does not parse */ }
    out.source = source;
    out.error = describeError(e, source);
  }
  return out;
}
const fileName = (p, i) => String([].concat(p?.filename ?? `nomogram_${i + 1}`)[0]).replace(/\.\w+$/, '').replace(/[\\/:*?"<>|]/g, '_') || 'nomogram';
