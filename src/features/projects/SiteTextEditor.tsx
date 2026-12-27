'use client';

import dynamic from 'next/dynamic';
import { PanelTextEditor } from './PanelTextEditor';
import type { TextEditorProps } from './panel-text';

const MarkdownEditor = dynamic(() => import('@/features/editor/MarkdownEditor'), { ssr: false });

export function SiteTextEditor(props: TextEditorProps) {
  return <PanelTextEditor {...props} Editor={MarkdownEditor} />;
}
