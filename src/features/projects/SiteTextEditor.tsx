'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { lineSeparatorOf } from '@/features/editor/line-separator';
import { useMessages } from '@/shared/i18n/use-messages';
import { draftOf, type TextEditorProps } from './panel-text';

const MarkdownEditor = dynamic(() => import('@/features/editor/MarkdownEditor'), { ssr: false });

/** The site's editor of a note's text, in the panel: the Obsidian plugin leaves it, and the weight of CodeMirror, out (ADR 0041). */
export function SiteTextEditor({ draft, saving, onChange }: TextEditorProps) {
  const copy = useMessages().projects;
  const { disk } = draft;
  return (
    <>
      {disk && <ContentConflict text={draft.text} onReload={() => onChange(() => draftOf(disk))} />}
      <div className={EDITING_SHEET}>
        <MarkdownEditor
          value={draft.text}
          label={copy.contentLabel}
          lineSeparator={lineSeparatorOf(draft.base)}
          readOnly={saving}
          onChange={(text) => onChange((current) => ({ ...current, text }))}
        />
      </div>
    </>
  );
}

/** The sheet the text is read on (`TaskContent`), its top padding less the 4px CodeMirror adds. */
const EDITING_SHEET =
  'ruled margin-rule relative -mx-6 min-h-48 bg-position-[0_14px] pt-2.5 pr-6 pb-8 pl-14 [--margin-rule:40px]';

function ContentConflict({ text, onReload }: { text: string; onReload: () => void }) {
  const copy = useMessages().projects;
  const [copied, setCopied] = useState(false);
  return (
    <div role="alert" className="border-2 border-stamp bg-card px-3.5 py-2 text-14 text-ink">
      <p>{copy.contentConflict}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2.5">
        <button type="button" className="btn btn-sm" onClick={onReload}>
          {copy.reloadContent}
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copy.copyContent}
        </button>
        {copied && <span role="status">{copy.contentCopied}</span>}
      </div>
    </div>
  );
}
