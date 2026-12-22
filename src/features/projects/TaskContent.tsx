'use client';

import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { draftOf, type PanelText, type TextDraft } from './panel-text';
import { useProjectsHost } from './projects-host';

interface TaskContentProps {
  path: string;
  text: PanelText | null;
  draft: TextDraft | null;
  saving: boolean;
  onDraft: Dispatch<SetStateAction<TextDraft | null>>;
}

/** The note's text, read on its ruled sheet or edited by the host's editor (ADR 0041). */
export function TaskContent({ path, text, draft, saving, onDraft }: TaskContentProps) {
  const copy = useSharedMessages().projects;
  const { TextEditor } = useProjectsHost();
  if (!text) {
    return (
      <ContentSection>
        <p className="text-13 text-muted">{copy.contentNotText}</p>
      </ContentSection>
    );
  }
  if (draft && TextEditor) {
    return (
      <ContentSection>
        <TextEditor
          draft={draft}
          saving={saving}
          onChange={(change) => onDraft((current) => current && change(current))}
        />
      </ContentSection>
    );
  }
  return (
    <ContentSection>
      <EditText path={path} text={text} onEdit={onDraft} />
      <div className={READING_SHEET}>
        {text.blank ? <p className="leading-rule text-muted">{copy.emptyContent}</p> : text.rendered}
      </div>
    </ContentSection>
  );
}

/** Where the host has no editor, the note itself is where its text is edited. */
function EditText({ path, text, onEdit }: { path: string; text: PanelText; onEdit: (draft: TextDraft) => void }) {
  const copy = useSharedMessages().projects;
  const { Link, links, TextEditor } = useProjectsHost();
  const { editable } = text;
  if (!TextEditor || !editable) {
    return (
      <Link href={links.note(path)} className="btn btn-sm self-start hover:no-underline">
        {copy.editContent}
      </Link>
    );
  }
  return (
    <button type="button" className="btn btn-sm self-start" onClick={() => onEdit(draftOf(editable))}>
      {copy.editContent}
    </button>
  );
}

/**
 * Ruled paper as on the note's own page: a task is a note in its own right. The lines start 14px
 * down; the top padding puts the first line of text on them.
 */
const READING_SHEET =
  'ruled margin-rule relative -mx-6 min-h-48 bg-position-[0_14px] pt-3.5 pr-6 pb-8 pl-14 [--margin-rule:40px]';

function ContentSection({ children }: { children: ReactNode }) {
  const copy = useSharedMessages().projects;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="eyebrow">{copy.content}</h3>
      {children}
    </section>
  );
}
