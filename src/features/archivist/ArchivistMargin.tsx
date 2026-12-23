import type { Source } from '@/archivist/sources';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { ArchivistHost } from './archivist-host';
import type { Answered } from './use-asking';

export interface PastQuestion extends Answered {
  when: string;
}

export interface ArchivistMarginProps {
  sources: Source[];
  history: PastQuestion[];
  host: Pick<ArchivistHost, 'Link' | 'noteHref' | 'answerHref'>;
}

/** Beside the answer: the notes it comes from, and the questions asked before. */
export function ArchivistMargin({ sources, history, host }: ArchivistMarginProps) {
  return (
    <aside className="flex flex-col gap-5.5">
      {sources.length > 0 && <Sources sources={sources} host={host} />}
      <History history={history} host={host} />
    </aside>
  );
}

function Sources({ sources, host: { Link, noteHref } }: Omit<ArchivistMarginProps, 'history'>) {
  const texts = useSharedMessages().archivist;
  return (
    <section aria-labelledby="sources-title">
      <h2 id="sources-title" className="eyebrow">
        {texts.sources}
      </h2>
      <ul className="mt-2.5 *:-mt-px">
        {sources.map(({ path, title, cited }) => (
          <li key={path}>
            <Link
              href={noteHref(path)}
              className={`ref-link flex justify-between gap-2 ${cited ? '' : 'border-l-line'}`}
            >
              {title} <span className="text-12 text-muted">{cited ? texts.cited : texts.consulted}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function History({ history, host: { Link, answerHref } }: Omit<ArchivistMarginProps, 'sources'>) {
  const texts = useSharedMessages().archivist;
  return (
    <section aria-labelledby="history-title">
      <h2 id="history-title" className="eyebrow">
        {texts.history}
      </h2>
      {history.length === 0 ? (
        <p className="mt-1.5 text-13 text-muted">{texts.noHistory}</p>
      ) : (
        <ul className="mt-2.5 *:-mt-px">
          {history.map(({ id, question, when, mode }) => (
            <li key={id}>
              <Link href={answerHref(id)} className="card flex flex-col border border-line px-2.5 py-1.5 text-14">
                <span>{question}</span>
                <span className="text-12 text-muted">
                  {when} · {texts.modes[mode] ?? mode}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
