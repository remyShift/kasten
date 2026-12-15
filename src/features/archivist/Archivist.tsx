'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import type { Source } from '@/archivist/sources';
import { NoteBody } from '@/features/note/NoteBody';
import { wikilinksToMarkdown } from '@/features/note/wikilink-markdown';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { MAX_CAPTURE_LENGTH, MAX_QUESTION_LENGTH, MAX_TITLE_LENGTH } from '@/shared/limits';
import { noteHref } from '@/shared/routes';
import { draftFrom, type Draft } from './draft';
import { readEvents } from './events';

export interface ShownAnswer {
  id: number;
  question: string;
  answer: string;
  mode: string;
  sources: Source[];
  links: Record<string, string>;
  createdAt: string;
}

export interface PastQuestion {
  id: number;
  question: string;
  mode: string;
  when: string;
}

type Status = 'idle' | 'searching' | 'writing' | 'done' | 'error' | 'stopped';
type Filing =
  | { state: 'editing' }
  | { state: 'sending' }
  | { state: 'filed'; path: string; href: string }
  | { state: 'failed'; status: number | null };

interface Props {
  modes: string[];
  defaultMode: string;
  initialQuestion: string | null;
  entry: ShownAnswer | null;
  history: PastQuestion[];
  strictLineBreaks: boolean;
  dataviewJsKeyword: string;
}

/** Wikilinks of the answer become links to notes: resolved by the server once done, by source title meanwhile. */
function answerMarkdown(answer: string, links: Record<string, string>, sources: Source[]): string {
  const byTitle = new Map(sources.map((s) => [s.title.toLowerCase(), s.path]));
  const resolveNote = (target: string) => links[target.toLowerCase()] ?? byTitle.get(target.toLowerCase()) ?? null;
  return wikilinksToMarkdown(answer, { resolveNote, resolveAttachment: () => null });
}

export function Archivist({
  modes,
  defaultMode,
  initialQuestion,
  entry,
  history: initialHistory,
  strictLineBreaks,
  dataviewJsKeyword,
}: Props) {
  const t = useMessages();
  const [question, setQuestion] = useState(entry?.question ?? initialQuestion ?? '');
  const [asked, setAsked] = useState(entry?.question ?? '');
  const [mode, setMode] = useState(entry?.mode ?? defaultMode);
  const [answeredMode, setAnsweredMode] = useState(entry?.mode ?? defaultMode);
  const [status, setStatus] = useState<Status>(entry ? 'done' : 'idle');
  const [answer, setAnswer] = useState(entry?.answer ?? '');
  const [sources, setSources] = useState<Source[]>(entry?.sources ?? []);
  const [links, setLinks] = useState<Record<string, string>>(entry?.links ?? {});
  const [error, setError] = useState('');
  // Questions asked here since the page came from the server; the server's list wins once it has them, in the current language.
  const [askedHere, setAskedHere] = useState<Omit<PastQuestion, 'when'>[]>([]);
  const history = [
    ...askedHere
      .filter((a) => !initialHistory.some((h) => h.id === a.id))
      .map((a) => ({ ...a, when: t.archivist.justNow })),
    ...initialHistory,
  ];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [filing, setFiling] = useState<Filing>({ state: 'editing' });
  const running = useRef<AbortController | null>(null);

  async function ask(text: string, withMode: string) {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setAsked(text);
    setAnsweredMode(withMode);
    setStatus('searching');
    setAnswer('');
    setSources([]);
    setLinks({});
    setError('');
    setDraft(null);
    try {
      const response = await fetch('/api/archivist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: text, mode: withMode }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error(`${response.status}`);
      for await (const event of readEvents(response.body)) {
        if (event.type === 'sources') {
          setSources(event.sources);
          setStatus('writing');
        } else if (event.type === 'text') {
          setAnswer((a) => a + event.text);
        } else if (event.type === 'done') {
          setSources(event.sources);
          setLinks(event.links);
          setStatus('done');
          setAskedHere((h) => [{ id: event.historyId, question: text, mode: withMode }, ...h]);
          // Rereading the page shows this answer instead of asking again.
          window.history.replaceState(null, '', `/archivist?h=${event.historyId}`);
        } else {
          setError(event.message);
          setStatus('error');
        }
      }
    } catch (e) {
      if (controller.signal.aborted) {
        setStatus('stopped');
      } else {
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      }
    }
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (question.trim()) void ask(question.trim(), mode);
  }

  async function file(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setFiling({ state: 'sending' });
    const response = await fetch('/api/drafts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(draft),
    }).catch(() => null);
    if (response?.status === 201) {
      const { path, href } = (await response.json()) as { path: string; href: string };
      setFiling({ state: 'filed', path, href });
    } else {
      setFiling({ state: 'failed', status: response?.status ?? null });
    }
  }

  const busy = status === 'searching' || status === 'writing';
  const cited = sources.filter((s) => s.cited);
  const consulted = sources.filter((s) => !s.cited);

  return (
    <main className="mx-auto max-w-page px-gutter pt-7 pb-16">
      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-8 max-xl:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-7">
          <form
            className="paper ruled margin-rule bg-position-[0_14px] pt-3.5 pr-9 pb-7 pl-19 max-md:pr-4.5 max-md:pl-10 max-md:[--margin-rule:24px]"
            onSubmit={onSubmit}
          >
            <div className="flex justify-between gap-2 text-13 leading-rule text-muted">
              <span>{t.archivist.label}</span>
            </div>
            <label htmlFor="question" className="mt-1 block font-grotesk text-28 leading-10 font-bold">
              {t.archivist.question}
            </label>
            <input
              id="question"
              className="line-input mt-2"
              maxLength={MAX_QUESTION_LENGTH}
              value={question}
              placeholder={t.archivist.placeholder}
              onChange={(e) => setQuestion(e.target.value)}
              // A question in the URL is only prefilled: asking from a link would let any site make the archivist read the vault.
              autoFocus={initialQuestion !== null}
              autoComplete="off"
            />
            <div className="mt-4.5 flex flex-wrap items-center justify-between gap-3">
              <fieldset className="flex flex-wrap items-center gap-2">
                <legend className="eyebrow float-left mr-1.5 px-0.5">{t.archivist.modeLabel}</legend>
                {modes.map((m) => (
                  <label
                    key={m}
                    className="inline-flex cursor-pointer items-center gap-1.5 border border-line bg-card px-2.5 py-1 text-14 has-checked:border-edge [&_input]:accent-accent"
                  >
                    <input type="radio" name="mode" value={m} checked={m === mode} onChange={() => setMode(m)} />
                    {t.archivist.modes[m] ?? m}
                  </label>
                ))}
              </fieldset>
              {/* Distinct keys: reusing the element would turn it into a submit button during the click, asking again. */}
              {busy ? (
                <button key="stop" type="button" className="btn" onClick={() => running.current?.abort()}>
                  {t.archivist.stop}
                </button>
              ) : (
                <button key="ask" type="submit" className="btn btn-primary" disabled={!question.trim()}>
                  {t.archivist.ask}
                </button>
              )}
            </div>
          </form>

          {status !== 'idle' && (
            <article
              className="paper ruled border-t-8 border-t-accent bg-position-[0_14px] pt-3.5 pr-9 pb-9 pl-19 max-md:pr-4.5 max-md:pb-7 max-md:pl-10"
              aria-label={asked}
              aria-busy={busy}
            >
              <h1 className="mt-2 font-grotesk text-32 leading-12 font-bold wrap-anywhere">{asked}</h1>
              {status === 'searching' && <p className="mt-1.5 text-13 text-muted">{t.archivist.searching}</p>}
              {status === 'writing' && !answer && answeredMode !== 'search' && (
                <p className="mt-1.5 text-13 text-muted">{t.archivist.writing}</p>
              )}
              {answer && (
                <NoteBody
                  markdown={answerMarkdown(answer, links, sources)}
                  strictLineBreaks={strictLineBreaks}
                  missingLinkTitle={t.note.missingLink}
                  dataview={{ text: t.note.dataview, jsKeyword: dataviewJsKeyword }}
                  imagesFromVaultOnly
                />
              )}
              {status === 'done' && answeredMode === 'search' && (
                <p className="mt-1.5 text-13 text-muted">
                  {sources.length > 0 ? t.archivist.searchOnly : t.archivist.noNotes}
                </p>
              )}
              {status === 'done' && answeredMode === 'search' && sources.length > 0 && (
                <ul className="mt-4 flex flex-col gap-3.5">
                  {sources.map((s) => (
                    <li key={s.path}>
                      <Link href={noteHref(s.path)} className="font-grotesk text-18 font-bold">
                        {s.title}
                      </Link>
                      <p className="mt-0.5 text-14 leading-normal text-muted">{s.snippet}</p>
                    </li>
                  ))}
                </ul>
              )}
              {status === 'error' && (
                <p role="alert" className="mt-4 text-stamp">
                  {t.archivist.failed} {error}
                </p>
              )}
              {status === 'stopped' && <p className="mt-1.5 text-13 text-muted">{t.archivist.stopped}</p>}
              {status === 'done' && !draft && (
                <button
                  type="button"
                  className="btn mt-7"
                  onClick={() => {
                    setDraft(draftFrom(asked, answer, sources));
                    setFiling({ state: 'editing' });
                  }}
                >
                  {t.archivist.makeDraft}
                </button>
              )}
            </article>
          )}

          {draft && (
            <form className="kraft flex flex-col gap-2 px-5.5 pt-4 pb-5" onSubmit={file}>
              <div className="flex justify-between gap-2 text-13 leading-rule">
                <span>{t.archivist.draftLabel}</span>
              </div>
              <label className="text-13" htmlFor="draft-title">
                {t.archivist.draftTitle}
              </label>
              <input
                id="draft-title"
                className="field border-kraft-line bg-card text-18 font-bold"
                maxLength={MAX_TITLE_LENGTH}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <label className="text-13" htmlFor="draft-body">
                {t.archivist.draftBody}
              </label>
              <textarea
                id="draft-body"
                className="field resize-y border-kraft-line bg-card font-code text-14 leading-code"
                rows={12}
                maxLength={MAX_CAPTURE_LENGTH}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
              {filing.state === 'filed' ? (
                <p role="status" className="mt-2 font-bold [&_a]:underline">
                  {t.archivist.filed} <Link href={filing.href}>{filing.path}</Link>
                </p>
              ) : (
                <div className="mt-4.5 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={filing.state === 'sending' || !draft.title.trim()}
                  >
                    {t.archivist.file}
                  </button>
                  <button type="button" className="btn" onClick={() => setDraft(null)}>
                    {t.archivist.cancel}
                  </button>
                </div>
              )}
              {filing.state === 'failed' && (
                <p role="alert" className="mt-4 text-stamp">
                  {filing.status === 409
                    ? t.archivist.exists
                    : filing.status === 400
                      ? t.archivist.invalidTitle
                      : t.archivist.fileFailed}
                </p>
              )}
            </form>
          )}
        </div>

        <aside className="flex flex-col gap-5.5">
          {sources.length > 0 && (
            <section aria-labelledby="sources-title">
              <h2 id="sources-title" className="eyebrow">
                {t.archivist.sources}
              </h2>
              <ul className="mt-2.5 *:-mt-px">
                {[...cited, ...consulted].map((s) => (
                  <li key={s.path}>
                    <Link
                      href={noteHref(s.path)}
                      className={`ref-link flex justify-between gap-2 ${s.cited ? '' : 'border-l-line'}`}
                    >
                      {s.title}{' '}
                      <span className="text-12 text-muted">{s.cited ? t.archivist.cited : t.archivist.consulted}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="history-title">
            <h2 id="history-title" className="eyebrow">
              {t.archivist.history}
            </h2>
            {history.length === 0 ? (
              <p className="mt-1.5 text-13 text-muted">{t.archivist.noHistory}</p>
            ) : (
              <ul className="mt-2.5 *:-mt-px">
                {history.map((h) => (
                  <li key={h.id}>
                    <Link
                      href={`/archivist?h=${h.id}`}
                      className="card flex flex-col border border-line px-2.5 py-1.5 text-14"
                    >
                      <span>{h.question}</span>
                      <span className="text-12 text-muted">
                        {h.when} · {t.archivist.modes[h.mode] ?? h.mode}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
