import type { ReactNode } from 'react';
import type { EditableBody } from '@/authoring/properties';

export interface PanelText {
  rendered: ReactNode;
  blank: boolean;
  editable?: EditableBody;
}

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
