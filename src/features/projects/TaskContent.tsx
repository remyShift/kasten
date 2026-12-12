'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { EditableBody } from '@/authoring/properties';
import { lineSeparatorOf } from '@/features/editor/line-separator';
import { useMessages } from '@/shared/i18n/I18nProvider';

const MarkdownEditor = dynamic(() => import('@/features/editor/MarkdownEditor'), { ssr: false });

/** The body as the panel holds it: shown rendered, or edited from the version it was read at (ADR 0015). */
export type Content =
  { mode: 'viewing' } | { mode: 'editing'; text: string; base: string; version: string; disk: EditableBody | null };

interface TaskContentProps {
  body: EditableBody | null;
  content: Content;
  /** While a save is under way nothing can be typed, so nothing typed is dropped when the panel starts again. */
  saving: boolean;
  onContent: React.Dispatch<React.SetStateAction<Content>>;
  children: React.ReactNode;
}

/** The body: rendered, or in the editor once the user asks; a note that is not text is never edited. */
export function TaskContent({ body, content, saving, onContent, children }: TaskContentProps) {
  const copy = useMessages().projects;
  if (!body) {
    return (
      <ContentSection>
        <p className="text-13 text-muted">{copy.contentNotText}</p>
      </ContentSection>
    );
  }
  if (content.mode === 'viewing') {
    return (
      <RenderedContent body={body} onEdit={() => onContent(editingFrom(body))}>
        {children}
      </RenderedContent>
    );
  }
  return (
    <ContentSection>
      {content.disk && <ContentConflict text={content.text} onReload={() => onContent(editingFrom(content.disk!))} />}
      <MarkdownEditor
        value={content.text}
        label={copy.contentLabel}
        lineSeparator={lineSeparatorOf(content.base)}
        readOnly={saving}
        onChange={(text) => onContent((current) => (current.mode === 'editing' ? { ...current, text } : current))}
      />
    </ContentSection>
  );
}

/** The body as the server rendered it, and the way into the editor. */
function RenderedContent({
  body,
  onEdit,
  children,
}: {
  body: EditableBody;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  const copy = useMessages().projects;
  return (
    <ContentSection>
      <button type="button" className="btn btn-sm self-start" onClick={onEdit}>
        {copy.editContent}
      </button>
      {body.body.trim() === '' ? <p className="text-13 text-muted">{copy.emptyContent}</p> : children}
    </ContentSection>
  );
}

/** The body in the editor, as read (or as the disk now holds it, after a conflict), to edit from there. */
export const editingFrom = ({ body, version }: EditableBody): Content => ({
  mode: 'editing',
  text: body,
  base: body,
  version,
  disk: null,
});

function ContentSection({ children }: { children: React.ReactNode }) {
  const copy = useMessages().projects;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="eyebrow">{copy.content}</h3>
      {children}
    </section>
  );
}

/** The body changed on disk while the user edited it: they reload it, or copy their text to redo the change. */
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
