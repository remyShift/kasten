'use client';

import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Annotation, Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useRef } from 'react';

export interface MarkdownEditorProps {
  value: string;
  label: string;
  /** The note's own line break, kept when the text is read back. */
  lineSeparator: string;
  /** While a save is under way nothing can be typed, so nothing typed can be lost. */
  readOnly: boolean;
  onChange: (text: string) => void;
}

const theme = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: 'var(--color-ink)', fontSize: 'var(--text-16)' },
  '.cm-content': { fontFamily: 'var(--font-code)', lineHeight: 'var(--leading-rule)', caretColor: 'var(--color-ink)' },
  '&.cm-focused': { outline: '2px solid var(--color-accent)', outlineOffset: '4px' },
  '.cm-scroller': { minHeight: '320px' },
});

/** The markdown alone: code inside a note keeps one colour, as the plugin does not bundle its languages (ADR 0052). */
const colours = HighlightStyle.define([
  { tag: tags.heading, color: 'var(--color-accent-text)', fontWeight: '700' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--color-drawer-2)' },
  { tag: [tags.monospace, tags.labelName], color: 'var(--color-stamp)' },
  // A checkbox.
  { tag: tags.atom, color: 'var(--color-drawer-3)', fontWeight: '700' },
  { tag: tags.quote, fontStyle: 'italic' },
  { tag: [tags.processingInstruction, tags.contentSeparator, tags.comment], color: 'var(--color-muted)' },
]);

// `sliceDoc` joins lines with the note's own separator, unlike `doc.toString()` which always uses `\n`.
/** Marks a change that came from outside (a reload), so it is not reported as typed by the user. */
const external = Annotation.define<boolean>();

const editable = (readOnly: boolean) => [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];

/** Loaded by the site only when the user starts editing, to keep CodeMirror out of the page bundle. */
export default function MarkdownEditor({ value, label, lineSeparator, readOnly, onChange }: MarkdownEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const changed = useRef(onChange);
  const access = useRef(new Compartment());
  /** What was typed and has not come back as the value yet. */
  const onItsWay = useRef<string[]>([]);

  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          EditorState.lineSeparator.of(lineSeparator),
          access.current.of(editable(readOnly)),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          // Obsidian's checkboxes, tables and struck text are not in the plain markdown it reads by default.
          markdown({ base: markdownLanguage }),
          syntaxHighlighting(colours),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': label }),
          EditorView.updateListener.of((update) => {
            if (!update.docChanged || update.transactions.some((t) => t.annotation(external))) return;
            const text = update.state.sliceDoc();
            onItsWay.current.push(text);
            changed.current(text);
          }),
          theme,
        ],
      }),
    });
    view.current = editor;
    editor.focus();
    return () => {
      editor.destroy();
      view.current = null;
    };
    // The editor is created once; later values arrive through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: access.current.reconfigure(editable(readOnly)) });
  }, [readOnly]);

  // A value set from outside (the disk content after "Recharger") replaces the document. One that was typed does not:
  // it can come back once more was typed, and would undo it.
  useEffect(() => {
    const typed = onItsWay.current.indexOf(value);
    if (typed >= 0) return void onItsWay.current.splice(0, typed + 1);
    const editor = view.current;
    if (editor && editor.state.sliceDoc() !== value) {
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: value },
        annotations: external.of(true),
      });
    }
  }, [value]);

  return <div ref={host} />;
}
