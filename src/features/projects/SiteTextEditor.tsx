'use client';

import dynamic from 'next/dynamic';
import { PanelTextEditor } from './PanelTextEditor';
import type { TextEditorProps } from './panel-text';

const MarkdownEditor = dynamic(() => import('@/features/editor/MarkdownEditor'), { ssr: false });

/** CodeMirror is loaded once the user edits a text, and never on the server. */
export function SiteTextEditor(props: TextEditorProps) {
  return <PanelTextEditor {...props} Editor={MarkdownEditor} />;
}
