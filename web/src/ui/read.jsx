import { useEffect, useState } from 'preact/hooks';
import { readable } from '../model/reading.js';
import { Tex } from './tex.jsx';

function Value({ value, label, onCommit }) {
  const [draft, setDraft] = useState(null);
  useEffect(() => setDraft(null), [value]);
  const send = (t) => { const v = Number(t); if (t.trim() && Number.isFinite(v)) onCommit(v); };
  return <input type="text" inputMode="decimal" aria-label={label} value={draft ?? (value ?? '')} placeholder="off the scale" onInput={(e) => setDraft(e.currentTarget.value)} onBlur={() => { if (draft !== null) send(draft); setDraft(null); }} onKeyDown={(e) => { if (e.key === 'Enter') send(e.currentTarget.value); }} />;
}

export function Read({ reading, onRead, onKeep, onReset, hasNomo }) {
  if (!hasNomo) return <p class="note pad">Reading values works for nomograms made with Nomographer.</p>;
  if (!reading) return <p class="note pad">The nomogram has to be drawn without errors first.</p>;
  let n = 0;
  return (
    <div class="read">
      <p>Drag a point on the drawing or type a value. The values you set last stay fixed and the others follow.</p>
      <ul>
        {reading.slots.filter((q) => !q.hidden).map((q) => {
          const p = reading.row[q.block]?.[q.slot];
          const fixed = reading.used.some((k) => k.block === q.block && k.slot === q.slot);
          n += 1;
          const u = p && p.u !== null && p.u !== undefined ? readable(q.atom, p.u) : null;
          const name = q.title || `Scale ${n}`;
          return (
            <li key={q.id} class={fixed ? 'fixed' : ''}>
              <span class="name">{q.title.trim() ? <Tex>{q.title}</Tex> : name}</span>
              {q.grid ? (
                <span class="pair">{[0, 1].map((i) => <Value label={`${name}, ${i ? 'second' : 'first'} variable`} value={Array.isArray(u) ? u[i] : null} onCommit={(v) => { const base = Array.isArray(u) ? [...u] : [0, 0]; base[i] = v; onRead(q, base); }} />)}</span>
              ) : <Value label={name} value={u} onCommit={(v) => onRead(q, v)} />}
              <small>{fixed ? 'set' : p ? 'read' : ''}</small>
            </li>
          );
        })}
      </ul>
      {!reading.iso.complete(0) && <p class="problem">With these values a line leaves its scale.</p>}
      <div class="row">
        <button type="button" onClick={onKeep}>Keep this line in the drawing</button>
        <button type="button" class="quiet" onClick={onReset}>Start again</button>
      </div>
    </div>
  );
}
