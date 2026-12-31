import { useMemo } from 'preact/hooks';
import { setText } from '../render/tex.js';
import { dOf, esc } from '../render/svg.js';

/** A LaTeX label inside the interface, in the colour of the text around it. */
export function Tex({ children, scale = 1, block = false }) {
  const html = useMemo(() => {
    const t = setText({ s: String(children) });
    if (!(t.w > 0)) return '';
    const pad = 0.02, w = t.w + 2 * pad, h = t.h + t.d + 2 * pad, em = 0.3515;
    const raw = t.raw.map((r) => `<text transform="translate(${r.x} ${r.y}) scale(1 -1)" font-size="${r.size}">${esc(r.s)}</text>`).join('');
    return `<svg aria-hidden="true" style="width:${((w / em) * scale).toFixed(3)}em;height:${((h / em) * scale).toFixed(3)}em;vertical-align:${((-(t.d + pad) / em) * scale).toFixed(3)}em" viewBox="${-pad} ${-t.h - pad} ${w} ${h}"><g transform="scale(1 -1)" fill="currentColor"><path d="${dOf(t.items, 1e4)}"/>${raw}</g></svg>`;
  }, [children, scale]);
  return <span class={block ? 'tex tex-block' : 'tex'} role="img" aria-label={plain(children)} dangerouslySetInnerHTML={{ __html: html }} />;
}
/** Rough reading of a LaTeX label for places that take text only. */
export const plain = (s) => String(s ?? '').replace(/\\copyright\b/g, '©').replace(/\\(mathrm|text|textbf|textit|mathbf)\b/g, '').replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2').replace(/\\(par|medskip|bigskip|noindent|large|Large|LARGE|huge|Huge|small|tiny)\b/g, ' ').replace(/\\([a-zA-Z]+)/g, '$1').replace(/[${}\\]/g, '').replace(/\s+/g, ' ').trim();
