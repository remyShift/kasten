'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import type { Source } from '@/archivist/sources';
import { NoteBody } from '@/features/note/NoteBody';
import { wikilinksToMarkdown } from '@/features/note/wikilink-markdown';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { noteHref } from '@/shared/routes';
import { draftFrom, type Draft } from './draft';
import { readEvents } from './events';
import styles from './archivist.module.css';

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
type Filing = { state: 'editing' } | { state: 'sending' } | { state: 'filed'; path: string; href: string } | { state: 'failed'; status: number | null };

interface Props {
  modes: string[];
  defaultMode: string;
  initialQuestion: string | null;
  entry: ShownAnswer | null;
  history: PastQuestion[];
  strictLineBreaks: boolean;
}

/** Wikilinks of the answer become links to notes: resolved by the server once done, by source title meanwhile. */
function answerMarkdown(answer: string, links: Record<string, string>, sources: Source[]): string {
  const byTitle = new Map(sources.map((s) => [s.title.toLowerCase(), s.path]));
  const resolveNote = (target: string) => links[target.toLowerCase()] ?? byTitle.get(target.toLowerCase()) ?? null;
  return wikilinksToMarkdown(answer, { resolveNote, resolveAttachment: () => null });
}

export function Archivist({ modes, defaultMode, initialQuestion, entry, history: initialHistory, strictLineBreaks }: Props) {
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
  const history = [...askedHere.filter((a) => !initialHistory.some((h) => h.id === a.id)).map((a) => ({ ...a, when: t.archivist.justNow })), ...initialHistory];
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
    const response = await fetch('/api/drafts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(draft) }).catch(() => null);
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
    <main className={styles.page}>
      <div className={styles.layout}>
        <div className={styles.column}>
          <form className={styles.card} onSubmit={onSubmit}>
            <div className={styles.margin} aria-hidden="true" />
            <div className={styles.meta}>
              <span>{t.archivist.label}</span>
            </div>
            <label htmlFor="question" className={`grotesk ${styles.questionLabel}`}>
              {t.archivist.question}
            </label>
            <input
              id="question"
              className={styles.questionInput}
              value={question}
              placeholder={t.archivist.placeholder}
              onChange={(e) => setQuestion(e.target.value)}
              // A question in the URL is only prefilled: asking from a link would let any site make the archivist read the vault.
              autoFocus={initialQuestion !== null}
              autoComplete="off"
            />
            <div className={styles.controls}>
              <fieldset className={styles.modes}>
                <legend className={styles.label}>{t.archivist.modeLabel}</legend>
                {modes.map((m) => (
                  <label key={m} className={`${styles.mode} ${m === mode ? styles.modeCurrent : ''}`}>
                    <input type="radio" name="mode" value={m} checked={m === mode} onChange={() => setMode(m)} />
                    {t.archivist.modes[m] ?? m}
                  </label>
                ))}
              </fieldset>
              {/* Distinct keys: reusing the element would turn it into a submit button during the click, asking again. */}
              {busy ? (
                <button key="stop" type="button" className={`grotesk ${styles.button}`} onClick={() => running.current?.abort()}>
                  {t.archivist.stop}
                </button>
              ) : (
                <button key="ask" type="submit" className={`grotesk ${styles.button} ${styles.primary}`} disabled={!question.trim()}>
                  {t.archivist.ask}
                </button>
              )}
            </div>
          </form>

          {status !== 'idle' && (
            <article className={styles.answer} aria-label={asked} aria-busy={busy}>
              <h1 className={`grotesk ${styles.asked}`}>{asked}</h1>
              {status === 'searching' && <p className={styles.small}>{t.archivist.searching}</p>}
              {status === 'writing' && !answer && answeredMode !== 'search' && <p className={styles.small}>{t.archivist.writing}</p>}
              {answer && <NoteBody markdown={answerMarkdown(answer, links, sources)} strictLineBreaks={strictLineBreaks} missingLinkTitle={t.note.missingLink} imagesFromVaultOnly />}
              {status === 'done' && answeredMode === 'search' && (
                <p className={styles.small}>{sources.length > 0 ? t.archivist.searchOnly : t.archivist.noNotes}</p>
              )}
              {status === 'done' && answeredMode === 'search' && sources.length > 0 && (
                <ul className={styles.found}>
                  {sources.map((s) => (
                    <li key={s.path}>
                      <Link href={noteHref(s.path)} className="grotesk">
                        {s.title}
                      </Link>
                      <p>{s.snippet}</p>
                    </li>
                  ))}
                </ul>
              )}
              {status === 'error' && (
                <p role="alert" className={styles.error}>
                  {t.archivist.failed} {error}
                </p>
              )}
              {status === 'stopped' && <p className={styles.small}>{t.archivist.stopped}</p>}
              {status === 'done' && !draft && (
                <button
                  type="button"
                  className={`grotesk ${styles.button}`}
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
            <form className={styles.draft} onSubmit={file}>
              <div className={styles.meta}>
                <span>{t.archivist.draftLabel}</span>
              </div>
              <label className={styles.label} htmlFor="draft-title">
                {t.archivist.draftTitle}
              </label>
              <input id="draft-title" className={styles.draftTitle} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <label className={styles.label} htmlFor="draft-body">
                {t.archivist.draftBody}
              </label>
              <textarea id="draft-body" className={styles.draftBody} rows={12} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              {filing.state === 'filed' ? (
                <p role="status" className={styles.filed}>
                  {t.archivist.filed} <Link href={filing.href}>{filing.path}</Link>
                </p>
              ) : (
                <div className={styles.controls}>
                  <button type="submit" className={`grotesk ${styles.button} ${styles.primary}`} disabled={filing.state === 'sending' || !draft.title.trim()}>
                    {t.archivist.file}
                  </button>
                  <button type="button" className={`grotesk ${styles.button}`} onClick={() => setDraft(null)}>
                    {t.archivist.cancel}
                  </button>
                </div>
              )}
              {filing.state === 'failed' && (
                <p role="alert" className={styles.error}>
                  {filing.status === 409 ? t.archivist.exists : filing.status === 400 ? t.archivist.invalidTitle : t.archivist.fileFailed}
                </p>
              )}
            </form>
          )}
        </div>

        <aside className={styles.aside}>
          {sources.length > 0 && (
            <section aria-labelledby="sources-title">
              <h2 id="sources-title" className={styles.label}>
                {t.archivist.sources}
              </h2>
              <ul className={styles.refList}>
                {[...cited, ...consulted].map((s) => (
                  <li key={s.path} className={s.cited ? '' : styles.consulted}>
                    <Link href={noteHref(s.path)}>
                      {s.title} <span className={styles.badge}>{s.cited ? t.archivist.cited : t.archivist.consulted}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="history-title">
            <h2 id="history-title" className={styles.label}>
              {t.archivist.history}
            </h2>
            {history.length === 0 ? (
              <p className={styles.small}>{t.archivist.noHistory}</p>
            ) : (
              <ul className={styles.history}>
                {history.map((h) => (
                  <li key={h.id}>
                    <Link href={`/archivist?h=${h.id}`}>
                      <span>{h.question}</span>
                      <span className={styles.small}>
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
