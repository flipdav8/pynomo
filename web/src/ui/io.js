// Files in and out: downloads, PNG, share links and the draft kept in this browser.
import { toSvg } from '../render/svg.js';
import { toPdf, toEps, missingLetters } from '../render/print.js';
import { pageFor } from '../render/scene.js';

export const embedded = typeof window !== 'undefined' && typeof window.claude?.use === 'function';
/** Inside claude.ai a page may only save files through its host. */
const host = embedded ? window.claude.use('downloads').catch(() => null) : null;

export async function save(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (embedded) {
    const d = await Promise.race([host, new Promise((r) => { setTimeout(() => r(null), 8000); })]);
    if (!d) throw new Error('Saving files is not available in this view.');
    try {
      // the host does not take .py files; the app opens .txt scripts just as well
      await d.save({ filename: name.replace(/\.py$/, '.txt'), data: blob });
    } catch (e) {
      if (e?.code !== 'declined') throw e;
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export async function toPng(sc, opts, dpi) {
  const pg = pageFor(sc.box, opts);
  let k = dpi / 2.54;
  const most = 12000 / Math.max(pg.w, pg.h);
  if (k > most) k = most;
  const w = Math.round(pg.w * k), h = Math.round(pg.h * k);
  const svg = toSvg(sc, opts).replace(/width="[\d.]+cm" height="[\d.]+cm"/, `width="${w}" height="${h}"`);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return new Promise((ok, no) => { c.toBlob((b) => (b ? ok(b) : no(new Error('The picture is too large for this browser.'))), 'image/png'); });
}

export async function exportAs(format, sc, name, opts) {
  switch (format) {
    case 'pdf': return save(`${name}.pdf`, await toPdf(sc, { title: name, ...opts }), 'application/pdf');
    case 'svg': return save(`${name}.svg`, toSvg(sc, { title: name, ...opts }), 'image/svg+xml');
    case 'eps': return save(`${name}.eps`, toEps(sc, { title: name, ...opts }), 'application/postscript');
    default: return save(`${name}.png`, await toPng(sc, { background: opts.clear ? null : '#fff', ...opts }, opts.dpi ?? 300), 'image/png');
  }
}
export { missingLetters };

/* ---------- share links: the script, packed into the part after # ---------- */
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function shareLink(src) {
  const z = await pipe(new TextEncoder().encode(src), new CompressionStream('deflate-raw'));
  let s = '';
  for (const b of z) s += String.fromCharCode(b);
  return `${location.href.split('#')[0]}#n=${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
export async function readLink(hash = location.hash) {
  const m = /^#n=([\w-]+)$/.exec(hash);
  if (!m) return null;
  try {
    const s = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(await pipe(Uint8Array.from(s, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw')));
  } catch { return null; }
}
export const canShare = !embedded;

/* ---------- drafts ---------- */
const KEY = 'pynomo-web.draft';
export const store = {
  get(k = KEY) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(v, k = KEY) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
