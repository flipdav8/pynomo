import { useEffect, useRef } from 'preact/hooks';
import { EditorState, Annotation } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection } from '@codemirror/view';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { HighlightStyle, syntaxHighlighting, indentUnit, bracketMatching, foldGutter, foldKeymap } from '@codemirror/language';
import { setDiagnostics } from '@codemirror/lint';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { tags as t } from '@lezer/highlight';

const outside = Annotation.define();
const colours = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword], color: 'var(--accent-text)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--code-string)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--code-number)' },
  { tag: t.comment, color: 'var(--soft)', fontStyle: 'italic' },
  { tag: [t.function(t.definition(t.variableName)), t.definition(t.variableName)], fontWeight: '600' },
]);

/** Python editor. `value` is the document of the app; typing reports back through onChange. */
export function Code({ value, onChange, error, goTo, undo, redo }) {
  const host = useRef(null), view = useRef(null), cb = useRef({}), sent = useRef([]);
  cb.current = { onChange, undo, redo };
  useEffect(() => {
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(), foldGutter(), highlightActiveLine(), highlightActiveLineGutter(), drawSelection(), bracketMatching(), highlightSelectionMatches(), indentUnit.of('    '), python(), syntaxHighlighting(colours),
          // the app has one history for form and code
          keymap.of([{ key: 'Mod-z', run: () => { cb.current.undo(); return true; } }, { key: 'Mod-y', run: () => { cb.current.redo(); return true; } }, { key: 'Mod-Shift-z', run: () => { cb.current.redo(); return true; } }, ...searchKeymap, ...foldKeymap, indentWithTab, ...defaultKeymap]),
          EditorView.updateListener.of((u) => { if (u.docChanged && !u.transactions.some((q) => q.annotation(outside))) { const text = u.state.doc.toString(); sent.current.push(text); cb.current.onChange(text); } }),
          EditorView.contentAttributes.of({ 'aria-label': 'Python script', spellcheck: 'false', autocapitalize: 'off' }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
  }, []);
  useEffect(() => {
    // fast typing is ahead of the app: a value that was typed here is old news, not a change from outside
    const k = sent.current.lastIndexOf(value);
    if (k >= 0) { sent.current.splice(0, k + 1); return; }
    sent.current = [];
    const v = view.current, old = v.state.doc.toString();
    if (old === value) return;
    let a = 0;
    while (a < old.length && a < value.length && old[a] === value[a]) a += 1;
    let b = 0;
    while (b < old.length - a && b < value.length - a && old[old.length - 1 - b] === value[value.length - 1 - b]) b += 1;
    v.dispatch({ changes: { from: a, to: old.length - b, insert: value.slice(a, value.length - b) }, annotations: outside.of(true) });
  }, [value]);
  useEffect(() => {
    const v = view.current, n = error?.line;
    const list = [];
    if (n >= 1 && n <= v.state.doc.lines) { const l = v.state.doc.line(n); list.push({ from: l.from + (/^\s*/.exec(l.text)[0].length % (l.length || 1)), to: l.to, severity: 'error', message: error.message }); }
    v.dispatch(setDiagnostics(v.state, list));
  }, [error, value]);
  useEffect(() => {
    const v = view.current;
    if (!goTo || goTo.line < 1 || goTo.line > v.state.doc.lines) return;
    const l = v.state.doc.line(goTo.line);
    v.dispatch({ selection: { anchor: l.from }, effects: EditorView.scrollIntoView(l.from, { y: 'center' }) });
    v.focus();
  }, [goTo]);
  return <div class="code" ref={host} />;
}
