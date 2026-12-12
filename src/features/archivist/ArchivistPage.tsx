import { connection } from 'next/server';
import { answerLinks } from '@/archivist/ask';
import { latestAnswers, openHistory, readAnswer } from '@/archivist/history';
import { availableModes } from '@/archivist/modes';
import { formatDate } from '@/shared/dates';
import { getMessages } from '@/shared/i18n/server';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { getIndex } from '@/vault-index/index-service';
import { Archivist, type PastQuestion, type ShownAnswer } from './Archivist';

/** `q` prefills a question (never asked without the user's click); `h` rereads an answer from the history. */
export async function ArchivistPage({ question, historyId }: { question: string | null; historyId: number | null }) {
  const t = await getMessages();
  const when = (date: Date) => formatDate(date, t.dates.stamp, t.locale);
  await connection();
  let index;
  try {
    index = getIndex();
  } catch {
    return (
      <main className="mx-auto max-w-page px-gutter pt-7 pb-16">
        <h1 className="my-[0.67em] font-grotesk text-[2em] font-bold">{t.setup.title}</h1>
      </main>
    );
  }
  const { db, settings } = index;
  const history = openHistory();
  const entry = historyId !== null ? readAnswer(history, historyId) : null;
  let shown: ShownAnswer | null = null;
  if (entry) {
    const resolve = createLinkResolver(db.prepare('SELECT path FROM notes').pluck().all() as string[]);
    shown = { ...entry, createdAt: when(entry.createdAt), links: answerLinks(entry.answer, (t) => resolve(t)) };
  }
  const past: PastQuestion[] = latestAnswers(history).map((e) => ({
    id: e.id,
    question: e.question,
    mode: e.mode,
    when: when(e.createdAt),
  }));

  return (
    <Archivist
      key={entry ? `h${entry.id}` : `q${question ?? ''}`}
      modes={availableModes(settings.archivist)}
      defaultMode={settings.archivist.defaultMode}
      initialQuestion={entry ? null : question}
      entry={shown}
      history={past}
      strictLineBreaks={settings.strictLineBreaks}
    />
  );
}
