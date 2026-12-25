'use client';

import { useState, type ComponentType } from 'react';
import type { MarkdownEditorProps } from '@/features/editor/MarkdownEditor';
import { lineSeparatorOf } from '@/features/editor/line-separator';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { draftOf, type TextEditorProps } from './panel-text';

interface PanelTextEditorProps extends TextEditorProps {
  /** `MarkdownEditor`, which each host loads its own way: the site once it is needed, the Obsidian plugin at once (ADR 0052). */
  Editor: ComponentType<MarkdownEditorProps>;
}

/** The editor of a note's text in the panel, on the sheet it is read on. */
export function PanelTextEditor({ draft, saving, onChange, Editor }: PanelTextEditorProps) {
  const copy = useSharedMessages().projects;
  const { disk } = draft;
  return (
    <>
      {disk && <ContentConflict text={draft.text} onReload={() => onChange(() => draftOf(disk))} />}
      <div className={EDITING_SHEET}>
        <Editor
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
  const copy = useSharedMessages().projects;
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
