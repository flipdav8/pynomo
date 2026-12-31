import { useEffect, useRef } from 'preact/hooks';
import { BLOCKS, blankScript } from '../model/schema.js';
import { EXAMPLES } from '../examples.js';
import { Tex } from './tex.jsx';

export function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} class={wide ? 'wide' : ''} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <div class="dialog-body">
        <header><h2>{title}</h2><button type="button" onClick={() => ref.current.close()} aria-label="Close">×</button></header>
        {children}
      </div>
    </dialog>
  );
}

export function Gallery({ onOpen, onClose, tab, setTab }) {
  return (
    <Dialog title="New nomogram" onClose={onClose} wide>
      <div class="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'types'} onClick={() => setTab('types')}>From a formula</button>
        <button type="button" role="tab" aria-selected={tab === 'examples'} onClick={() => setTab('examples')}>Worked examples</button>
      </div>
      {tab === 'types' ? (
        <>
          <p>Pick the shape your equation can be written in. Each F is any function of one variable. Several blocks can be joined later.</p>
          <ul class="types">
            {Object.entries(BLOCKS).map(([k, b]) => <li key={k}><button type="button" onClick={() => onOpen(blankScript(k, b.name))}><b>{b.name}</b><Tex scale={k === 'type_9' ? 0.72 : 1}>{`$${b.formula}$`}</Tex></button></li>)}
          </ul>
        </>
      ) : (
        <ul class="cards">
          {EXAMPLES.map((e) => <li key={e.id}><button type="button" onClick={() => onOpen(e.code)}><img src={e.thumb} alt="" loading="lazy" /><b>{e.name}</b><span>{e.about}</span></button></li>)}
        </ul>
      )}
    </Dialog>
  );
}

export function BlockPicker({ onPick, onClose }) {
  return (
    <Dialog title="Add a block" onClose={onClose} wide>
      <p>The new block is placed on its own. Give one of its scales and a scale of another block the same tag to join them.</p>
      <ul class="types">
        {Object.entries(BLOCKS).map(([k, b]) => <li key={k}><button type="button" onClick={() => onPick(k)}><b>{b.name}</b><Tex scale={k === 'type_9' ? 0.72 : 1}>{`$${b.formula}$`}</Tex></button></li>)}
      </ul>
    </Dialog>
  );
}
