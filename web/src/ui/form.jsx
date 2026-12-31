import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { BLOCKS, EXTRA_TEXT, MORE, NAMED_COLORS, NEW_BLOCK, NEW_SCALE, PAGE, TITLE, gridFields, scaleFields } from '../model/schema.js';
import { checkExpression, lambdaParts, pyQuote } from '../model/source.js';
import { CMYK_NAMES, rgb, cmyk, isAttr } from '../engine/pyx.js';
import { css } from '../render/svg.js';
import { Tex, plain } from './tex.jsx';

const isNumber = (t) => /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(t);

/** A text box that keeps what is typed and passes on only what is valid. */
function Input({ id, value, onCommit, check, mono, multiline, placeholder, label }) {
  const [draft, setDraft] = useState(null);
  const ref = useRef(null);
  const text = draft ?? value ?? '';
  const problem = draft !== null && check ? check(draft) : null;
  useEffect(() => { if (draft !== null && document.activeElement !== ref.current) setDraft(null); }, [value]);
  const change = (e) => { const t = e.currentTarget.value; setDraft(t); if (!check || !check(t)) onCommit(t); };
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <>
      <Tag id={id} ref={ref} class={mono ? 'mono' : ''} value={text} placeholder={placeholder} aria-label={label} aria-invalid={problem ? 'true' : undefined} spellcheck={false} autocapitalize="off" autocomplete="off"
        rows={multiline ? Math.min(8, Math.max(2, text.split('\n').length)) : undefined} onInput={change} onBlur={() => setDraft(null)} />
      {problem && <small class="problem">{problem}</small>}
    </>
  );
}

const COLORS = [...Object.values(NAMED_COLORS), ...Object.keys(CMYK_NAMES).map((n) => `cmyk.${n}`)];
const colorOf = (t) => { const m = /(rgb|cmyk)\.(\w+)\s*$/.exec(t ?? ''); return m ? { rgb, cmyk }[m[1]][m[2]] : null; };
function Color({ id, value, commit }) {
  const [custom, setCustom] = useState(false);
  const name = /(rgb|cmyk)\.\w+\s*$/.exec(value ?? '')?.[0].trim() ?? '';
  const c = colorOf(value);
  if (custom || (value && !COLORS.includes(name))) return <Input id={id} mono value={value ?? 'pyx.color.rgb(0.8, 0.1, 0.1)'} check={checkExpression} onCommit={commit} />;
  return (
    <span class="color">
      <i style={{ background: c && isAttr(c) ? css(c.value) : '#000' }} />
      <select id={id} value={name || 'rgb.black'} onChange={(e) => (e.currentTarget.value === '+' ? setCustom(true) : commit(`pyx.color.${e.currentTarget.value}`))}>
        {COLORS.map((q) => <option value={q}>{q.replace(/^\w+\./, '')}</option>)}
        <option value="+">Other colour</option>
      </select>
    </span>
  );
}

function Field({ field, path, doc }) {
  const id = useId();
  const full = [...path, field.key];
  const { source, edit } = doc;
  const text = source.text(full);
  const commit = (t) => edit((s) => s.set(full, t), full.join('.'));
  const unset = () => edit((s) => s.remove(full));
  let control;
  if (field.type === 'bool') {
    const on = text === undefined ? !!field.on : text === 'True';
    if (text !== undefined && !['True', 'False'].includes(text)) control = <Input id={id} mono value={text} check={checkExpression} onCommit={commit} />;
    else return <label class="check" data-path={full.join('.')}><input type="checkbox" checked={on} onChange={(e) => commit(e.currentTarget.checked ? 'True' : 'False')} /> {field.label}</label>;
  } else if (field.type === 'select') {
    const v = source.literal(full);
    if (text !== undefined && !field.options.includes(v)) control = <Input id={id} mono value={text} check={checkExpression} onCommit={commit} />;
    else control = <select id={id} value={v ?? field.def} onChange={(e) => commit(pyQuote(e.currentTarget.value))}>{field.options.map((o) => <option>{o}</option>)}</select>;
  } else if (field.type === 'text') {
    const v = source.literal(full);
    if (text !== undefined && typeof v !== 'string') control = <Input id={id} mono value={text} check={checkExpression} onCommit={commit} />;
    else control = <Input id={id} value={v} placeholder={field.def} onCommit={(t) => commit(pyQuote(t))} multiline={(v ?? '').length > 60} />;
  } else if (field.type === 'color') control = <Color id={id} value={text} commit={commit} />;
  else if (field.type === 'func') {
    const parts = lambdaParts(text);
    control = parts
      ? <span class="func"><span class="mono">{parts[0]} →</span><Input id={id} mono value={parts[1]} check={checkExpression} onCommit={(t) => commit(`lambda ${parts[0]}: ${t.trim()}`)} /></span>
      : <Input id={id} mono value={text ?? ''} placeholder={field.def ?? `lambda ${field.args}: …`} check={checkExpression} onCommit={commit} />;
  } else {
    control = (
      <span class={field.unit ? 'unit' : ''}>
        <Input id={id} mono={field.type === 'expr' || (text !== undefined && !isNumber(text))} multiline={field.type === 'expr' && (text ?? '').length > 34} value={text} placeholder={field.def === undefined ? '' : String(field.def)}
          check={(t) => (t.trim() === '' ? null : checkExpression(t))} onCommit={(t) => { if (t.trim()) commit(t.trim()); else if (text !== undefined) unset(); }} />
        {field.unit && <em>{field.unit}</em>}
      </span>
    );
  }
  const wide = ['func', 'text', 'expr', 'color'].includes(field.type);
  return (
    <div class={`field${wide ? ' wide' : ''}`} data-path={full.join('.')}>
      <label for={id}>{field.label}</label>
      <div>{control}{field.help && <small>{field.help}</small>}</div>
    </div>
  );
}
function Fields({ list, path, doc }) {
  const get = (k) => doc.source.literal([...path, k]) ?? '';
  return <div class="fields">{list.filter((q) => !q.when || q.when(get)).map((q) => <Field key={q.key} field={q} path={path} doc={doc} />)}</div>;
}

/** Every setting that has no field of its own. */
function More({ path, shown, options, doc }) {
  const { source, edit } = doc;
  const id = useId();
  const known = useMemo(() => new Map(options), [options]);
  const extra = source.keys(path).filter((k) => !shown.has(k));
  const free = options.filter(([k]) => !shown.has(k) && !extra.includes(k));
  const [adding, setAdding] = useState('');
  const add = () => {
    const key = adding.trim();
    if (!/^\w+$/.test(key)) return;
    edit((s) => s.set([...path, key], known.get(key) ?? 'None'));
    setAdding('');
  };
  return (
    <details class="more" open={extra.length > 0 && extra.length < 4}>
      <summary>More settings{extra.length ? ` (${extra.length})` : ''}</summary>
      {extra.map((k) => {
        const p = [...path, k], text = source.text(p);
        return (
          <div class="setting" key={k} data-path={p.join('.')}>
            <span class="mono">{k}</span>
            <button type="button" class="quiet" onClick={() => edit((s) => s.remove(p))} aria-label={`Remove ${k}`}>Remove</button>
            <Input mono label={k} multiline={text.length > 34} value={text} check={checkExpression} onCommit={(t) => edit((s) => s.set(p, t.trim()), p.join('.'))} />
          </div>
        );
      })}
      <form class="adder" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input list={id} value={adding} placeholder="Setting name" aria-label="Setting to add" class="mono" onInput={(e) => setAdding(e.currentTarget.value)} autocapitalize="off" autocomplete="off" />
        <datalist id={id}>{free.map(([k, d]) => <option value={k}>{d}</option>)}</datalist>
        <button type="submit" disabled={!adding.trim()}>Add</button>
      </form>
    </details>
  );
}

const Fold = ({ id, open, onToggle, title, children, tools }) => (
  <section class={`fold${open ? ' open' : ''}`} id={id}>
    <header><button type="button" aria-expanded={open} onClick={onToggle}>{title}</button>{tools}</header>
    {open && <div class="fold-body">{children}</div>}
  </section>
);

function ScaleForm({ path, doc, scale, blockType, name, open, onToggle, tools }) {
  const { source } = doc;
  const grid = source.text([...path, 'grid']) === 'True' && blockType === 'type_9';
  const list = grid ? gridFields : scaleFields(scale.fns, blockType);
  const shown = new Set([...list.map((q) => q.key), 'grid']);
  const title = source.literal([...path, 'title']);
  const missing = !source.at(path);
  return (
    <Fold open={open} onToggle={onToggle} tools={tools} id={`s-${path.join('-')}`} title={<><span>{name}</span>{typeof title === 'string' && title.trim() && <Tex>{title}</Tex>}</>}>
      {!missing && !source.editable(path) ? <p class="note">This scale is built by code. Change it in the Code tab.</p> : (
        <>
          <Fields list={list} path={path} doc={doc} />
          {blockType === 'type_9' && <label class="check"><input type="checkbox" checked={grid} onChange={(e) => { const on = e.currentTarget.checked; doc.edit((s) => { if (!on) return s.remove([...path, 'grid']); let q = s.with(s.set([...path, 'grid'], 'True')); for (const [k, d] of [['f_grid', 'lambda u, v: u + v'], ['g_grid', 'lambda u, v: u * v'], ['h_grid', 'lambda u, v: 1.0'], ['u_start', '0.0'], ['u_stop', '1.0'], ['v_start', '0.0'], ['v_stop', '1.0'], ['u_values', '[0.0, 0.5, 1.0]'], ['v_values', '[0.0, 0.5, 1.0]']]) if (!q.at([...path, k])) q = q.with(q.set([...path, k], d)); return q.src; }); }} /> Two variables (a grid)</label>}
          <More path={path} shown={shown} options={grid ? MORE.grid : MORE.scale} doc={doc} />
        </>
      )}
    </Fold>
  );
}

function BlockForm({ index, doc, open, toggle, focus, setFocus, count }) {
  const { source, edit } = doc;
  const path = ['block_params', index];
  const type = source.literal([...path, 'block_type']);
  const def = BLOCKS[type];
  if (!source.editable(path)) return <section class="block"><h3>Block {index + 1}</h3><p class="note">This block is built by code. Change it in the Code tab.</p></section>;
  if (!def) return <section class="block"><h3>Block {index + 1}</h3><p class="note">Unknown block type.</p></section>;
  const list = def.list ? Array.from({ length: source.length([...path, def.list]) }, (_, i) => ({ key: i, path: [...path, def.list, i], label: `Scale ${i + 1}`, fns: [['function', 'u']] })) : (def.scales ?? []).map((s) => ({ ...s, path: [...path, s.key] }));
  const shown = new Set(['block_type', 'isopleth_values', def.list, ...def.fields.map((q) => q.key), ...(def.scales ?? []).map((s) => s.key)]);
  return (
    <section class={`block${open ? ' open' : ''}`} data-path={path.join('.')}>
      <header>
        <button type="button" aria-expanded={open} onClick={toggle}><b>Block {index + 1}</b><span>{def.name}</span></button>
        <Menu label={`Block ${index + 1} actions`} items={[
          index > 0 && ['Move up', () => edit((s) => s.move(['block_params'], index, index - 1))],
          index < count - 1 && ['Move down', () => edit((s) => s.move(['block_params'], index, index + 1))],
          count > 1 && ['Remove block', () => edit((s) => s.remove(path))],
        ].filter(Boolean)} />
      </header>
      {open && (
        <>
          <p class="formula"><Tex scale={type === 'type_9' ? 0.9 : 1.15}>{`$${def.formula}$`}</Tex></p>
          {list.map((s) => {
            const id = s.path.join('.');
            return <ScaleForm key={id} path={s.path} scale={s} name={s.label} blockType={type} doc={doc} open={focus === id} onToggle={() => setFocus(focus === id ? null : id)}
              tools={def.list && list.length > 3 && focus === id ? <button type="button" class="quiet" onClick={() => edit((q) => q.remove(s.path))}>Remove</button> : null} />;
          })}
          {def.list && <button type="button" class="line" onClick={() => edit((s) => s.append([...path, def.list], NEW_SCALE))}>Add a scale</button>}
          <Fold open={focus === `${index}.size` || def.contour} onToggle={() => setFocus(focus === `${index}.size` ? null : `${index}.size`)} title={<span>{def.contour ? 'Chart' : 'Size and shape'}</span>}>
            <Fields list={def.fields} path={path} doc={doc} />
            <Field field={{ key: 'isopleth_values', label: 'Index lines', type: 'expr', help: "One row per line. Use 'x' for values to be solved." }} path={path} doc={doc} />
            <More path={path} shown={shown} options={def.contour ? MORE.contour : MORE.block} doc={doc} />
          </Fold>
        </>
      )}
    </section>
  );
}

export function Menu({ label, items, children = '⋯', right = true }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', off);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', off); };
  }, [open]);
  if (!items.length) return null;
  return (
    <span class="menu" ref={ref}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{children}</button>
      {open && <span class={`menu-list${right ? ' right' : ''}`} role="menu">{items.map(([t, f]) => <button type="button" role="menuitem" onClick={() => { setOpen(false); f(); }}>{t}</button>)}</span>}
    </span>
  );
}

function Transformations({ doc }) {
  const { source, edit } = doc;
  const path = ['transformations'];
  const n = source.length(path);
  const DEF = { 'scale paper': "('scale paper',)", rotate: "('rotate', 0.01)", polygon: "('polygon',)", optimize: "('optimize',)", matrix: "('matrix', ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)))" };
  const NAME = { 'scale paper': 'Fit to the paper', rotate: 'Rotate', polygon: 'Spread to the corners', optimize: 'Find the best shape', matrix: 'Own matrix' };
  return (
    <div class="steps" data-path="transformations">
      <h4>Shape on the paper</h4>
      <ol>
        {Array.from({ length: n }, (_, i) => {
          const kind = source.literal([...path, i, 0]) ?? source.literal([...path, i]);
          const arg = [...path, i, 1];
          return (
            <li key={i}><span>{NAME[kind] ?? kind}</span>
              {source.at(arg) && <Input mono={kind === 'matrix'} label={`${NAME[kind]} value`} value={source.text(arg)} check={checkExpression} onCommit={(t) => edit((s) => s.set(arg, t), arg.join('.'))} />}
              {i > 0 && <button type="button" class="quiet" onClick={() => edit((s) => s.move(path, i, i - 1))} aria-label="Earlier">↑</button>}
              <button type="button" class="quiet" onClick={() => edit((s) => s.remove([...path, i]))} aria-label={`Remove ${NAME[kind]}`}>Remove</button>
            </li>
          );
        })}
      </ol>
      <Menu label="Add a step" right={false} items={Object.keys(DEF).map((k) => [NAME[k], () => edit((s) => s.append(path, DEF[k]))])}>Add a step</Menu>
    </div>
  );
}

export function Form({ doc, params, focus, setFocus, openBlock, setOpenBlock, onAddBlock }) {
  const { source, edit } = doc;
  if (!source) return <p class="note pad">The script has a mistake, so the form cannot read it. Correct it in the Code tab.</p>;
  if (!source.root) return <p class="note pad">{source.count ? 'This script builds its settings with code, so there is no form for it.' : 'This script draws without Nomographer, so there is no form for it.'} Change it in the Code tab.</p>;
  const n = source.length(['block_params']) || params?.block_params?.length || 0;
  const texts = source.length(['extra_texts']);
  const pageShown = new Set(['filename', 'block_params', 'transformations', 'extra_texts', ...PAGE.map((q) => q.key), ...TITLE.map((q) => q.key)]);
  const fold = (id) => ({ open: focus === id, onToggle: () => setFocus(focus === id ? null : id) });
  return (
    <div class="form">
      {Array.from({ length: n }, (_, i) => <BlockForm key={i} index={i} count={n} doc={doc} open={openBlock === i} toggle={() => setOpenBlock(openBlock === i ? -1 : i)} focus={focus} setFocus={setFocus} />)}
      <button type="button" class="line" onClick={onAddBlock}>Add a block</button>
      <h2>Page</h2>
      <Fold {...fold('page')} title={<><span>Paper</span><small>{source.text(['paper_width']) ?? 20} × {source.text(['paper_height']) ?? 20} cm</small></>}>
        <Fields list={PAGE} path={[]} doc={doc} />
        <Transformations doc={doc} />
        <More path={[]} shown={pageShown} options={MORE.page} doc={doc} />
      </Fold>
      <Fold {...fold('title')} title={<><span>Title</span><small class="cut">{plain(source.literal(['title_str']) ?? '')}</small></>}>
        <Fields list={TITLE} path={[]} doc={doc} />
      </Fold>
      <Fold {...fold('texts')} title={<><span>Texts</span><small>{texts || ''}</small></>}>
        {Array.from({ length: texts }, (_, i) => (
          <div class="text-item" key={i}>
            <Fields list={EXTRA_TEXT} path={['extra_texts', i]} doc={doc} />
            <button type="button" class="quiet" onClick={() => edit((s) => s.remove(['extra_texts', i]))}>Remove text</button>
          </div>
        ))}
        <button type="button" class="line" onClick={() => edit((s) => s.append(['extra_texts'], "{'x': 1.0, 'y': 1.0, 'text': 'Text', 'width': 5.0}"))}>Add a text</button>
      </Fold>
    </div>
  );
}
export { NEW_BLOCK };
