import { useState, type FormEvent } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { MAX_CAPTURE_LENGTH, MAX_TITLE_LENGTH } from '@/shared/limits';
import type { ArchivistHost, Filed } from './archivist-host';
import type { Draft } from './draft';

export interface DraftFormProps {
  /** What the archivist proposes, for the user to change. */
  proposed: Draft;
  host: Pick<ArchivistHost, 'file' | 'Link'>;
  cancel: () => void;
}

export function DraftForm({ proposed, host, cancel }: DraftFormProps) {
  const texts = useSharedMessages().archivist;
  const [draft, setDraft] = useState(proposed);
  const [sending, setSending] = useState(false);
  const [filed, setFiled] = useState<Filed | null>(null);

  async function file(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setFiled(null);
    setFiled(await host.file(draft));
    setSending(false);
  }

  return (
    <form className="kraft flex flex-col gap-2 px-5.5 pt-4 pb-5" onSubmit={file}>
      <div className="flex justify-between gap-2 text-13 leading-rule">
        <span>{texts.draftLabel}</span>
      </div>
      <DraftFields draft={draft} setDraft={setDraft} />
      {filed?.ok ? (
        <p role="status" className="mt-2 font-bold [&_a]:underline">
          {texts.filed} <host.Link href={filed.href}>{filed.path}</host.Link>
        </p>
      ) : (
        <div className="mt-4.5 flex flex-wrap items-center justify-between gap-3">
          <button type="submit" className="btn btn-primary" disabled={sending || !draft.title.trim()}>
            {texts.file}
          </button>
          <button type="button" className="btn" onClick={cancel}>
            {texts.cancel}
          </button>
        </div>
      )}
      {filed && !filed.ok && (
        <p role="alert" className="mt-4 text-stamp">
          {{ exists: texts.exists, 'invalid-title': texts.invalidTitle, failed: texts.fileFailed }[filed.refused]}
        </p>
      )}
    </form>
  );
}

function DraftFields({ draft, setDraft }: { draft: Draft; setDraft: (draft: Draft) => void }) {
  const texts = useSharedMessages().archivist;
  return (
    <>
      <label className="text-13" htmlFor="draft-title">
        {texts.draftTitle}
      </label>
      <input
        id="draft-title"
        className="field border-kraft-line bg-card text-18 font-bold"
        maxLength={MAX_TITLE_LENGTH}
        value={draft.title}
        onChange={(event) => setDraft({ ...draft, title: event.target.value })}
      />
      <label className="text-13" htmlFor="draft-body">
        {texts.draftBody}
      </label>
      <textarea
        id="draft-body"
        className="field resize-y border-kraft-line bg-card font-code text-14 leading-code"
        rows={12}
        maxLength={MAX_CAPTURE_LENGTH}
        value={draft.body}
        onChange={(event) => setDraft({ ...draft, body: event.target.value })}
      />
    </>
  );
}
