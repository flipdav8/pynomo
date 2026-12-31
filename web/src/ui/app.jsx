import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { compile } from '../model/compile.js';
import { EditError, pyNumber } from '../model/source.js';
import { NEW_BLOCK } from '../model/schema.js';
import { slots, initialKnowns, solveReading, withReading } from '../model/reading.js';
import { nomographer } from '../engine/nomographer.js';
import { scene } from '../render/scene.js';
import { PAPERS, pageFor } from '../render/scene.js';
import { EXAMPLES } from '../examples.js';
import { Viewer } from './viewer.jsx';
import { Form, Menu } from './form.jsx';
import { Code } from './code.jsx';
import { Read } from './read.jsx';
import { Gallery, BlockPicker, Dialog } from './gallery.jsx';
import { exportAs, save, shareLink, readLink, canShare, embedded, store, missingLetters } from './io.js';

const START = EXAMPLES.find((e) => e.id === 'ex_BMI').code;
const AXIS_KEY = (block, axis) => (block.type === 'type_8' ? ['f_params'] : /^f\[\d+\]$/.test(axis) ? ['f_params', Number(axis.slice(2, -1))] : /^f\d$/.test(axis) ? [`${axis}_params`] : null);

/** One history for typing, form changes and dragging. Quick changes to the same thing count as one step. */
function useHistory(initial) {
  const [h, setH] = useState({ past: [], now: initial, next: [], key: null, at: 0 });
  const set = useCallback((src, key = null) => setH((o) => {
    if (src === o.now) return o;
    const t = Date.now(), join = key && key === o.key && t - o.at < 1200;
    return { past: join ? o.past : [...o.past.slice(-199), o.now], now: src, next: [], key, at: t };
  }), []);
  const undo = useCallback(() => setH((o) => (o.past.length ? { past: o.past.slice(0, -1), now: o.past.at(-1), next: [o.now, ...o.next], key: null, at: 0 } : o)), []);
  const redo = useCallback(() => setH((o) => (o.next.length ? { past: [...o.past, o.now], now: o.next[0], next: o.next.slice(1), key: null, at: 0 } : o)), []);
  return { src: h.now, set, undo, redo, canUndo: h.past.length > 0, canRedo: h.next.length > 0 };
}

function ExportDialog({ result, name, onClose, say }) {
  const [opts, setOpts] = useState(() => ({ paper: 'drawing', fit: false, dpi: 300, clear: false, ...store.get('pynomo-web.export') }));
  const [busy, setBusy] = useState(null);
  const pg = pageFor(result.scene.box, opts);
  const lost = missingLetters(result.scene);
  const change = (o) => { const n = { ...opts, ...o }; setOpts(n); store.set(n, 'pynomo-web.export'); };
  const go = async (f) => {
    setBusy(f);
    try { await exportAs(f, result.scene, name, opts); } catch (e) { say(`The file was not saved. ${e.message ?? ''}`); }
    setBusy(null);
  };
  return (
    <Dialog title="Export" onClose={onClose}>
      <div class="field"><label for="ex-paper">Paper</label><div><select id="ex-paper" value={opts.paper} onChange={(e) => change({ paper: e.currentTarget.value })}><option value="drawing">Size of the drawing</option>{Object.entries(PAPERS).map(([k, [w, h]]) => <option value={k}>{k}, {w} × {h} cm</option>)}</select></div></div>
      {opts.paper !== 'drawing' && <label class="check"><input type="checkbox" checked={opts.fit} onChange={(e) => change({ fit: e.currentTarget.checked })} /> Scale the drawing to fill the paper</label>}
      <p class="note">{opts.paper === 'drawing' ? `The page will be ${pg.w.toFixed(1)} × ${pg.h.toFixed(1)} cm, at true size.` : opts.fit ? `The drawing will be scaled to ${Math.round(pg.scale * 100)} %.` : pg.fits ? 'The drawing will be at true size in the middle of the page.' : 'The drawing is larger than this paper and will be cut off. Choose a larger paper or scale it.'}</p>
      <div class="formats">
        <button type="button" class="main" disabled={!!busy} onClick={() => go('pdf')}><b>PDF</b><span>for printing</span></button>
        <button type="button" disabled={!!busy} onClick={() => go('svg')}><b>SVG</b><span>for the web and drawing programs</span></button>
        {!embedded && <button type="button" disabled={!!busy} onClick={() => go('eps')}><b>EPS</b><span>for LaTeX and older programs</span></button>}
        <button type="button" disabled={!!busy} onClick={() => go('png')}><b>PNG</b><span>as a picture</span></button>
      </div>
      <div class="field"><label for="ex-dpi">PNG detail</label><div><select id="ex-dpi" value={String(opts.dpi)} onChange={(e) => change({ dpi: Number(e.currentTarget.value) })}>{[96, 150, 300, 600].map((d) => <option value={d}>{d} dpi</option>)}</select></div></div>
      <label class="check"><input type="checkbox" checked={opts.clear} onChange={(e) => change({ clear: e.currentTarget.checked })} /> PNG without a white background</label>
      {lost.length > 0 && <p class="problem">The letters {lost.slice(0, 12).join(' ')} have no outline. They appear in SVG and PNG but not in PDF or EPS.</p>}
    </Dialog>
  );
}

export function App() {
  const first = useMemo(() => store.get(), []);
  const hist = useHistory(typeof first?.src === 'string' ? first.src : START);
  const { src, set } = hist;
  const [page, setPage] = useState(first?.page ?? 0);
  const [tab, setTab] = useState('edit');
  const [result, setResult] = useState(() => compile(src, page));
  const [good, setGood] = useState(() => (result.scene ? result : compile(START)));
  const [view, setView] = useState(null);
  const [focus, setFocus] = useState(null);
  const [openBlock, setOpenBlock] = useState(0);
  const [selected, setSelected] = useState(null);
  const [goTo, setGoTo] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [galleryTab, setGalleryTab] = useState('types');
  const [toast, setToast] = useState(null);
  const [knowns, setKnowns] = useState(null);
  const [showPaper, setShowPaper] = useState(false);
  const file = useRef(null), shown = useRef({ src, page });

  const say = useCallback((text) => setToast({ text, at: Date.now() }), []);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);

  const open = useCallback((text, note) => { set(text); setPage(0); setView(null); setFocus(null); setOpenBlock(0); setSelected(null); setKnowns(null); setDialog(null); if (note) say(note); }, [set, say]);
  useEffect(() => {
    const load = () => readLink().then((t) => { if (t) { open(t, 'Opened the shared nomogram.'); history.replaceState(null, '', location.pathname + location.search); } });
    load();
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
  }, [open]);

  // redraw shortly after the last change; slow drawings wait a little longer
  const cost = useRef(50);
  useEffect(() => {
    if (shown.current.src === src && shown.current.page === page) return undefined;
    const t = setTimeout(() => {
      const t0 = performance.now();
      const r = compile(src, page);
      cost.current = performance.now() - t0;
      shown.current = { src, page };
      setResult(r);
      if (r.scene && !r.error) setGood(r);
      store.set({ src, page });
    }, Math.min(500, 30 + cost.current));
    return () => clearTimeout(t);
  }, [src, page]);

  const edit = useCallback((fn, key) => {
    try {
      const s = result.source;
      const now = s && s.src === src ? s : s?.with(src);
      set(fn(now), key);
    } catch (e) { say(e instanceof EditError ? e.message : 'This change needs a script without mistakes. Look in the Code tab.'); }
  }, [result, src, set, say]);
  const source = useMemo(() => { if (!result.source) return null; if (result.source.src === src) return result.source; try { return result.source.with(src); } catch { return result.source; } }, [result, src]);
  const doc = useMemo(() => ({ source, edit }), [source, edit]);

  /* reading values */
  const readable = tab === 'read' && good.nomo;
  const base = useMemo(() => {
    if (!readable) return null;
    // the drawing without its own index lines
    const nomo = nomographer(good.params, { drawIsopleths: false });
    return { ...good, nomo, scene: scene(nomo.canvas.ops), slots: slots(nomo.blocks) };
  }, [readable, good]);
  const reading = useMemo(() => {
    if (!base) return null;
    try { return { ...solveReading(base.nomo.blocks, knowns ?? initialKnowns(base.nomo.blocks)), slots: base.slots }; } catch { return null; }
  }, [base, knowns]);
  const onRead = useCallback((q, value) => setKnowns((old) => {
    const now = old ?? reading.used;
    return [{ block: q.block, slot: q.slot, value }, ...now.filter((k) => k.block !== q.block || k.slot !== q.slot)];
  }), [reading]);
  const keep = () => edit((s) => { const t = withReading(s, base.nomo.blocks, reading); say('The line is now part of the drawing.'); return t; });

  /* pointing at the drawing */
  const onSelect = (tag) => {
    if (!tag) { setSelected(null); return; }
    if (tag.role === 'mainTitle') { setTab('edit'); setFocus('title'); return; }
    if (tag.role === 'text') { setTab('edit'); setFocus('texts'); return; }
    if (tag.block === undefined || !good.nomo) return;
    setSelected({ block: tag.block, axis: tag.axis });
    const b = good.nomo.blocks[tag.block], k = AXIS_KEY(b, tag.axis);
    setOpenBlock(tag.block);
    if (k) setFocus(['block_params', tag.block, ...k].join('.'));
    if (tab !== 'code') setTab('edit');
    else { const line = source?.line(['block_params', tag.block, ...(k ?? [])]); if (line) setGoTo({ line }); }
  };
  useEffect(() => { if (focus && tab === 'edit') requestAnimationFrame(() => document.getElementById(`s-${focus.replace(/\./g, '-')}`)?.scrollIntoView({ block: 'nearest' })); }, [focus, tab]);
  useEffect(() => { // the open scale is the marked scale
    const m = /^block_params\.(\d+)\.(f\d?_params)(?:\.(\d+))?$/.exec(focus ?? '');
    if (m) setSelected({ block: Number(m[1]), axis: m[3] !== undefined ? `f[${m[3]}]` : m[2].replace('_params', '') });
  }, [focus]);
  const onMove = (tag, dx, dy) => {
    const num = (v) => pyNumber(v, 2);
    const shiftBoth = (path, kx, ky, x, y) => edit((s) => { const q = s.with(s.set([...path, kx], num(x + dx))); return q.set([...path, ky], num(y + dy)); });
    const p = good.params;
    if (tag.role === 'mainTitle') shiftBoth([], 'title_x', 'title_y', p.title_x ?? good.nomo.width / 2, p.title_y ?? good.nomo.height);
    else if (tag.role === 'text') { const t = p.extra_texts[tag.index]; shiftBoth(['extra_texts', tag.index], 'x', 'y', t.x ?? 0, t.y ?? 0); } else {
      const b = good.nomo?.blocks[tag.block], k = b && AXIS_KEY(b, tag.axis), a = b?.atoms.find((q) => q.key === tag.axis);
      if (!k || !a || tag.extra !== undefined) { say('This title follows its scale. Change its distance under More settings.'); return; }
      const path = ['block_params', tag.block, ...k];
      if (tag.role === 'title') shiftBoth(path, 'title_x_shift', 'title_y_shift', a.params.title_x_shift, a.params.title_y_shift);
      else { const t = a.params.extra_titles[tag.index]; shiftBoth([...path, 'extra_titles', tag.index], 'dx', 'dy', t.dx ?? 0, t.dy ?? 0); }
    }
  };

  const name = good.pages[good.page]?.name ?? 'nomogram';
  const openFile = async (f) => { if (!f) return; if (f.size > 2e6) { say('This file is too large to be a nomogram script.'); return; } open(await f.text(), `Opened ${f.name}.`); };
  const share = async () => {
    try {
      const url = await shareLink(src);
      if (url.length > 30000) { say('This script is too long for a link. Save it as a file instead.'); return; }
      await navigator.clipboard.writeText(url);
      say('Link copied. The whole nomogram is inside the link.');
    } catch { say('The link could not be copied.'); }
  };
  const saveScript = () => save(`${name}.py`, src, 'text/x-python').catch((e) => say(`The file was not saved. ${e.message ?? ''}`));

  useEffect(() => {
    const key = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase(), typing = e.target.closest?.('.cm-editor, dialog');
      if (k === 's') { e.preventDefault(); saveScript(); } else if (!typing && (k === 'z' || k === 'y')) { e.preventDefault(); document.activeElement?.blur?.(); if (k === 'y' || e.shiftKey) hist.redo(); else hist.undo(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const err = result.error;
  const goToError = () => { if (err.line) { setTab('code'); setGoTo({ line: err.line }); } else if (err.path?.[0] === 'block_params') { setTab('edit'); setOpenBlock(err.path[1]); setFocus(err.path.slice(0, typeof err.path[3] === 'number' ? 4 : 3).join('.')); } };
  const inForm = err?.path?.[0] === 'block_params' && source?.root && tab !== 'edit';
  return (
    <div class="app" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); openFile(e.dataTransfer.files[0]); } }}>
      <header class="top">
        <h1>Nomogram maker</h1>
        <nav>
          <button type="button" onClick={() => setDialog('new')}>New</button>
          <button type="button" class="examples" onClick={() => { setGalleryTab('examples'); setDialog('new'); }}>Examples</button>
          <button type="button" onClick={hist.undo} disabled={!hist.canUndo}>Undo</button>
          <button type="button" class="redo" onClick={hist.redo} disabled={!hist.canRedo}>Redo</button>
          <Menu label="File" items={[['Open a script', () => file.current.click()], ['Save the script', saveScript], canShare && ['Copy a link', share], [showPaper ? 'Hide the paper edge' : 'Show the paper edge', () => setShowPaper(!showPaper)]].filter(Boolean)}>File</Menu>
          <button type="button" class="main" onClick={() => setDialog('export')}>Export</button>
        </nav>
        <input type="file" ref={file} accept=".py,.txt,text/x-python,text/plain" hidden onChange={(e) => { openFile(e.currentTarget.files[0]); e.currentTarget.value = ''; }} />
      </header>
      <main>
        <aside>
          <div class="tabs" role="tablist">
            {[['edit', 'Edit'], ['code', 'Code'], ['read', 'Read values']].map(([k, l]) => <button type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
          </div>
          <div class={`panel ${tab}`}>
            {tab === 'edit' && <Form doc={doc} params={good.params} focus={focus} setFocus={setFocus} openBlock={openBlock} setOpenBlock={setOpenBlock} onAddBlock={() => setDialog('block')} />}
            {tab === 'code' && <Code value={src} onChange={(t) => set(t, 'code')} error={err} goTo={goTo} undo={hist.undo} redo={hist.redo} />}
            {tab === 'read' && <Read hasNomo={!!good.nomo} reading={reading} onRead={onRead} onKeep={keep} onReset={() => setKnowns(null)} />}
          </div>
        </aside>
        <div class="stage">
          {good.pages.length > 1 && <label class="pages">Drawing <select value={String(good.page)} onChange={(e) => { setPage(Number(e.currentTarget.value)); setView(null); setKnowns(null); }}>{good.pages.map((p, i) => <option value={i}>{p.name}</option>)}</select></label>}
          <Viewer result={base ?? good} mode={base ? 'read' : 'edit'} selected={selected} onSelect={onSelect} onMove={onMove} reading={reading} onRead={onRead} stale={!!err} view={view} setView={setView} showPaper={showPaper} />
          {err ? (
            <div class="message error" role="alert"><p>{err.message}{err.line ? ` (line ${err.line})` : ''}</p>{(err.line && tab !== 'code') || inForm ? <button type="button" onClick={goToError}>Show me</button> : null}</div>
          ) : result.warnings.length > 0 && tab !== 'read' && <div class="message" role="status"><p>{result.warnings.slice(0, 3).join(' ')}</p></div>}
          {tab === 'code' && result.output.length > 0 && <pre class="output" aria-label="Printed by the script">{result.output.join('\n')}</pre>}
        </div>
      </main>
      {dialog === 'new' && <Gallery tab={galleryTab} setTab={setGalleryTab} onClose={() => setDialog(null)} onOpen={(code) => open(code)} />}
      {dialog === 'block' && <BlockPicker onClose={() => setDialog(null)} onPick={(k) => { let at = 0; edit((s) => { let q = s; if (/\bnp\./.test(NEW_BLOCK[k]) && !/import numpy as np/.test(s.src)) q = s.with(`import numpy as np\n${s.src}`); const r = q.addBlock(NEW_BLOCK[k]); at = r.index; return r.src; }); setDialog(null); setOpenBlock(at); setFocus(null); if (at > 0) say('Block added. To join it, give one of its scales the same tag as a scale in another block.'); }} />}
      {dialog === 'export' && good.scene && <ExportDialog result={good} name={name} onClose={() => setDialog(null)} say={say} />}
      {toast && <div class="toast" role="status">{toast.text}</div>}
    </div>
  );
}
