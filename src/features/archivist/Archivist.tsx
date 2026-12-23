'use client';

import { useState } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { ArchivistHost, AskedQuestion } from './archivist-host';
import { AnswerSheet } from './AnswerSheet';
import { ArchivistMargin, type PastQuestion } from './ArchivistMargin';
import { draftFrom, type Draft } from './draft';
import { DraftForm } from './DraftForm';
import { QuestionForm } from './QuestionForm';
import { NOT_ASKED, useAsking, type Answered, type Asking } from './use-asking';

/** An answer read again from the history. */
export type ShownAnswer = Pick<Asking, 'question' | 'mode' | 'answer' | 'sources' | 'links'>;

export interface ArchivistProps {
  host: ArchivistHost;
  modes: string[];
  defaultMode: string;
  /**
   * Written in the form for the user to ask: asking what an address holds would let any site make the archivist read
   * the vault.
   */
  initialQuestion: string | null;
  entry: ShownAnswer | null;
  history: PastQuestion[];
}

/** The archivist's page, for the site and the Obsidian plugin, each of which gives its host (ADR 0047). */
export function Archivist({ host, modes, defaultMode, initialQuestion, entry, history }: ArchivistProps) {
  const { asking, answeredHere, ask, stop } = useAsking(
    host,
    entry ? { ...NOT_ASKED, ...entry, status: 'done' } : NOT_ASKED,
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  const past = useHistory(history, answeredHere);
  const { question, status, answer, sources } = asking;
  const busy = status === 'searching' || status === 'writing';
  const askAnew = (asked: AskedQuestion) => {
    setDraft(null);
    void ask(asked);
  };
  const first = { question: entry?.question ?? initialQuestion ?? '', mode: entry?.mode ?? defaultMode };
  const makeDraft = () => setDraft(draftFrom(question, answer, sources));

  return (
    <main className="mx-auto max-w-page px-gutter pt-7 pb-16">
      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-8 max-xl:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-7">
          <QuestionForm {...{ modes, first, busy, stop }} ask={askAnew} focused={initialQuestion !== null} />
          {status !== 'idle' && (
            <AnswerSheet {...{ asking, busy, host }} makeDraft={status === 'done' && !draft ? makeDraft : null} />
          )}
          {draft && <DraftForm proposed={draft} host={host} cancel={() => setDraft(null)} />}
        </div>
        <ArchivistMargin sources={sources} history={past} host={host} />
      </div>
    </main>
  );
}

/** The host's list wins once it has the questions asked here: it says when, in the current language. */
function useHistory(history: PastQuestion[], answeredHere: Answered[]): PastQuestion[] {
  const { justNow } = useSharedMessages().archivist;
  const unlisted = answeredHere.filter(({ id }) => !history.some((past) => past.id === id));
  return [...unlisted.map((answered) => ({ ...answered, when: justNow })), ...history];
}
