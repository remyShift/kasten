import type { Source } from '@/archivist/sources';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { ArchivistHost } from './archivist-host';
import type { Asking } from './use-asking';

const NO_MODEL = 'search';

export interface AnswerSheetProps {
  asking: Asking;
  busy: boolean;
  host: Pick<ArchivistHost, 'AnswerText' | 'Link' | 'noteHref'>;
  /** Null when there is no draft to make, or one is open already. */
  makeDraft: (() => void) | null;
}

export function AnswerSheet({ asking, busy, host, makeDraft }: AnswerSheetProps) {
  const texts = useSharedMessages().archivist;
  const { question, mode, status, answer, sources, error } = asking;
  const { AnswerText } = host;
  return (
    <article
      className="paper ruled border-t-8 border-t-accent bg-position-[0_14px] pt-3.5 pr-9 pb-9 pl-19 max-md:pr-4.5 max-md:pb-7 max-md:pl-10"
      aria-label={question}
      aria-busy={busy}
    >
      <h1 className="mt-2 font-grotesk text-32 leading-12 font-bold wrap-anywhere">{question}</h1>
      {status === 'searching' && <Aside>{texts.searching}</Aside>}
      {status === 'writing' && !answer && mode !== NO_MODEL && <Aside>{texts.writing}</Aside>}
      {answer && <AnswerText markdown={answer} resolveNote={(target) => notePathOf(target, asking)} />}
      {status === 'done' && mode === NO_MODEL && <NotesFound sources={sources} host={host} />}
      {status === 'error' && (
        <p role="alert" className="mt-4 text-stamp">
          {texts.failed} {error}
        </p>
      )}
      {status === 'stopped' && <Aside>{texts.stopped}</Aside>}
      {makeDraft && (
        <button type="button" className="btn mt-7" onClick={makeDraft}>
          {texts.makeDraft}
        </button>
      )}
    </article>
  );
}

/** Among all the notes once the answer is done, by the title of its sources meanwhile. */
function notePathOf(target: string, { links, sources }: Asking): string | null {
  const wanted = target.toLowerCase();
  return links[wanted] ?? sources.findLast(({ title }) => title.toLowerCase() === wanted)?.path ?? null;
}

function Aside({ children }: { children: string }) {
  return <p className="mt-1.5 text-13 text-muted">{children}</p>;
}

function NotesFound({ sources, host: { Link, noteHref } }: { sources: Source[]; host: AnswerSheetProps['host'] }) {
  const texts = useSharedMessages().archivist;
  if (sources.length === 0) return <Aside>{texts.noNotes}</Aside>;
  return (
    <>
      <Aside>{texts.searchOnly}</Aside>
      <ul className="mt-4 flex flex-col gap-3.5">
        {sources.map(({ path, title, snippet }) => (
          <li key={path}>
            <Link href={noteHref(path)} className="font-grotesk text-18 font-bold">
              {title}
            </Link>
            <p className="mt-0.5 text-14 leading-normal text-muted">{snippet}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
