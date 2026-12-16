import type { ReactNode } from 'react';
import type { EditableBody } from '@/authoring/properties';

/** A note's text as the panel shows it, rendered by the caller. */
export interface PanelText {
  rendered: ReactNode;
  /** Nothing is written in the note yet: the panel says so. */
  blank: boolean;
  /** For a caller that gives a `TextEditor`. */
  editable?: EditableBody;
}

/** Edited from the version it was read at (ADR 0015); `disk` is the text found there since, once a save was refused. */
export interface TextDraft {
  text: string;
  base: string;
  version: string;
  disk: EditableBody | null;
}

export interface TextEditorProps {
  draft: TextDraft;
  /** While a save is under way nothing can be typed, so nothing typed is dropped when the panel starts again. */
  saving: boolean;
  onChange: (change: (draft: TextDraft) => TextDraft) => void;
}

export const draftOf = ({ body, version }: EditableBody): TextDraft => ({
  text: body,
  base: body,
  version,
  disk: null,
});

export function editedBody(draft: TextDraft | null): { text: string; version: string } | undefined {
  if (!draft || draft.text === draft.base) return undefined;
  return { text: draft.text, version: draft.version };
}
