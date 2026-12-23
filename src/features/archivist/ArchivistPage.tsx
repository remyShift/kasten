import { connection } from 'next/server';
import { answerLinks } from '@/archivist/ask';
import { latestAnswers, openHistory, readAnswer } from '@/archivist/history';
import { availableModes } from '@/archivist/modes';
import { formatDate } from '@/shared/dates';
import { getMessages } from '@/shared/i18n/server';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { getIndex } from '@/vault-index/index-service';
import type { ShownAnswer } from './Archivist';
import type { PastQuestion } from './ArchivistMargin';
import { SiteArchivist } from './SiteArchivist';
import { pluck } from '@/vault-index/sqlite';

/** `q` prefills a question (never asked without the user's click); `h` rereads an answer from the history. */
export async function ArchivistPage({ question, historyId }: { question: string | null; historyId: number | null }) {
  const t = await getMessages();
  const when = (date: Date) => formatDate(date, t.dates.stamp, t.locale);
  await connection();
  const { db, settings } = getIndex();
  const history = openHistory();
  const entry = historyId !== null ? readAnswer(history, historyId) : null;
  let shown: ShownAnswer | null = null;
  if (entry) {
    const resolve = createLinkResolver(pluck(db.prepare('SELECT path FROM notes')).all() as string[]);
    const { question, mode, answer, sources } = entry;
    shown = { question, mode, answer, sources, links: answerLinks(answer, (target) => resolve(target)) };
  }
  const past: PastQuestion[] = latestAnswers(history).map((e) => ({
    id: e.id,
    question: e.question,
    mode: e.mode,
    when: when(e.createdAt),
  }));

  return (
    <SiteArchivist
      key={entry ? `h${entry.id}` : `q${question ?? ''}`}
      modes={availableModes(settings.archivist)}
      defaultMode={settings.archivist.defaultMode}
      initialQuestion={entry ? null : question}
      entry={shown}
      history={past}
      strictLineBreaks={settings.strictLineBreaks}
      dataviewJsKeyword={settings.dataviewJsKeyword}
    />
  );
}
