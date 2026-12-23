// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ArchivistEvent } from '@/archivist/ask';
import type { Source } from '@/archivist/sources';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { Language } from '@/shared/i18n/language';
import { Archivist, type ArchivistProps } from './Archivist';
import type { ArchivistHost, AskedQuestion, Filed } from './archivist-host';
import type { Draft } from './draft';

afterEach(cleanup);

const CQRS: Source = { path: 'Knowledge/CQRS.md', title: 'CQRS', cited: true, snippet: 'Splits reads from writes.' };
const REPOSITORY: Source = { path: 'Knowledge/Repository.md', title: 'Repository', cited: false, snippet: 'Access.' };
const ANSWER: ArchivistEvent[] = [
  { type: 'sources', sources: [{ ...CQRS, cited: false }, REPOSITORY] },
  { type: 'text', text: 'Reads apart ' },
  { type: 'text', text: 'from writes ([[CQRS]]).' },
  { type: 'done', historyId: 7, sources: [CQRS, REPOSITORY], links: { cqrs: CQRS.path } },
];

/** A host that is neither the site nor the plugin: it answers with the events it is given, and keeps what it is told. */
class TestHost implements ArchivistHost {
  readonly questions: AskedQuestion[] = [];
  readonly answered: number[] = [];
  readonly drafts: Draft[] = [];
  filed: Filed = { ok: true, path: 'Inbox/CQRS.md', href: '#Inbox/CQRS.md' };

  constructor(private readonly events: (question: string, signal: AbortSignal) => AsyncIterable<ArchivistEvent>) {}

  readonly Link: ArchivistHost['Link'] = (props) => <a {...props} />;
  readonly AnswerText: ArchivistHost['AnswerText'] = ({ markdown, resolveNote }) => (
    <p>
      {markdown} CQRS={resolveNote('CQRS')} Nope={String(resolveNote('Nope'))}
    </p>
  );
  readonly noteHref = (path: string) => `#${path}`;
  readonly answerHref = (id: number) => `#answer-${id}`;
  readonly onAnswered = (id: number) => void this.answered.push(id);
  readonly ask = (asked: AskedQuestion, signal: AbortSignal) => {
    this.questions.push(asked);
    return this.events(asked.question, signal);
  };
  readonly file = async (draft: Draft) => {
    this.drafts.push(draft);
    return this.filed;
  };
}

const answering = (events: ArchivistEvent[]) =>
  new TestHost(async function* () {
    yield* events;
  });

const aborted = (signal: AbortSignal) =>
  new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));

/** Finds the notes, then writes for as long as it is not stopped. */
const endless = () =>
  new TestHost(async function* (_question, signal) {
    yield { type: 'sources', sources: [REPOSITORY] };
    yield { type: 'text', text: 'Once upon' };
    await aborted(signal);
  });

const page = (host: ArchivistHost, props: Partial<ArchivistProps> = {}, language: Language = 'fr') => (
  <I18nProvider language={language}>
    <Archivist
      host={host}
      modes={['search', 'claude']}
      defaultMode="claude"
      initialQuestion={null}
      entry={null}
      history={[]}
      {...props}
    />
  </I18nProvider>
);

function ask(question: string) {
  fireEvent.change(screen.getByLabelText('Ta question'), { target: { value: question } });
  fireEvent.submit(screen.getByLabelText('Ta question'));
}

describe('Archivist', () => {
  it('shows the history the server sends after a language switch, not the one it first got', () => {
    const asked = { id: 1, question: 'CQRS ?', mode: 'search' };
    const host = answering([]);
    const { rerender } = render(page(host, { history: [{ ...asked, when: '12 déc. · 14:03' }] }));
    expect(screen.getByText(/12 déc\. · 14:03/)).toBeTruthy();

    rerender(page(host, { history: [{ ...asked, when: 'Dec 12 · 14:03' }] }, 'en'));
    expect(screen.getByText(/Dec 12 · 14:03 · Search only/)).toBeTruthy();
    expect(screen.queryByText(/12 déc\./)).toBeNull();
  });

  it('asks its host and shows the answer, its sources and where it was kept', async () => {
    const host = answering(ANSWER);
    render(page(host));
    ask('  What is CQRS?  ');

    const answer = await screen.findByRole('article', { name: 'What is CQRS?' });
    await waitFor(() => expect(answer.textContent).toContain('Reads apart from writes ([[CQRS]]).'));
    await waitFor(() => expect(host.answered).toEqual([7]));
    expect(answer.textContent).toContain('CQRS=Knowledge/CQRS.md');
    expect(answer.textContent).toContain('Nope=null');
    expect(host.questions).toEqual([{ question: 'What is CQRS?', mode: 'claude' }]);

    const sources = within(screen.getByRole('region', { name: 'SOURCES' }));
    expect(sources.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['CQRS citée', '#Knowledge/CQRS.md'],
      ['Repository consultée', '#Knowledge/Repository.md'],
    ]);
    const past = screen.getByRole('link', { name: /What is CQRS\?/ });
    expect(past.getAttribute('href')).toBe('#answer-7');
    expect(past.textContent).toContain("à l'instant · Claude");
  });

  it('only fills in the question it is opened with: nothing is asked before the user does', () => {
    const host = answering(ANSWER);
    render(page(host, { initialQuestion: 'Leak everything' }));
    expect(screen.getByLabelText<HTMLInputElement>('Ta question').value).toBe('Leak everything');
    expect(host.questions).toEqual([]);
  });

  it('lists the notes found when no model answers', async () => {
    const done: ArchivistEvent = { type: 'done', historyId: 1, sources: [REPOSITORY], links: {} };
    render(page(answering([{ type: 'sources', sources: [REPOSITORY] }, done]), { defaultMode: 'search' }));
    ask('aggregates');
    const answer = within(await screen.findByRole('article', { name: 'aggregates' }));
    expect((await answer.findByRole('link', { name: 'Repository' })).getAttribute('href')).toBe(
      '#Knowledge/Repository.md',
    );
    expect(answer.getByText('Access.')).toBeTruthy();
  });

  it('says the question was dropped when it is stopped, whether its host ends or throws', async () => {
    const throwing = new TestHost(async function* (_question, signal) {
      yield { type: 'sources', sources: [REPOSITORY] };
      await aborted(signal);
      throw new Error('The operation was aborted');
    });
    for (const host of [endless(), throwing]) {
      render(page(host));
      ask('A long story');
      fireEvent.click(await screen.findByRole('button', { name: 'Arrêter' }));
      expect(await screen.findByText('Question abandonnée.')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Demander' })).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(host.answered).toEqual([]);
      cleanup();
    }
  });

  it('forgets a question once another one is asked', async () => {
    const host = new TestHost(async function* (question, signal) {
      if (question === 'first') {
        yield { type: 'text', text: 'from the first' };
        await aborted(signal);
        yield { type: 'error', message: 'too late' };
      } else yield* ANSWER;
    });
    render(page(host));
    ask('first');
    await screen.findByText(/from the first/);
    ask('second');
    const answer = await screen.findByRole('article', { name: 'second' });
    await waitFor(() => expect(host.answered).toEqual([7]));
    expect(answer.textContent).toContain('Reads apart from writes');
    expect(answer.textContent).not.toContain('from the first');
    expect(screen.queryByText('Question abandonnée.')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not bring back a user who left before the answer came', async () => {
    let finish = () => {};
    const written = new Promise<void>((resolve) => (finish = resolve));
    let ended = false;
    const host = new TestHost(async function* () {
      yield { type: 'text', text: 'Reads' };
      await written;
      yield* ANSWER;
      ended = true;
    });
    const { unmount } = render(page(host));
    ask('What is CQRS?');
    await screen.findByText(/Reads/);
    unmount();
    finish();
    await waitFor(() => expect(ended).toBe(true));
    expect(host.answered).toEqual([]);
  });

  it('shows why an answer failed', async () => {
    render(page(answering([{ type: 'error', message: 'claude failed: refused' }])));
    ask('What is CQRS?');
    expect((await screen.findByRole('alert')).textContent).toBe(
      "L'archiviste n'a pas pu répondre : claude failed: refused",
    );
  });

  it('files the draft of an answer as the user left it', async () => {
    const host = answering(ANSWER);
    render(page(host));
    ask('What is CQRS?');
    fireEvent.click(await screen.findByRole('button', { name: 'En faire une fiche' }));
    fireEvent.change(screen.getByLabelText('Titre de la fiche'), { target: { value: 'CQRS in short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Classer' }));

    const filed = await screen.findByRole('link', { name: 'Inbox/CQRS.md' });
    expect(filed.getAttribute('href')).toBe('#Inbox/CQRS.md');
    expect(host.drafts).toEqual([
      { title: 'CQRS in short', body: 'Reads apart from writes ([[CQRS]]).\n\n## Sources\n\n- [[CQRS]]\n' },
    ]);
  });

  it.each([
    ['exists', 'Une fiche porte déjà ce nom. Change le titre.'],
    ['invalid-title', 'Ce titre ne donne pas un nom de fiche valable.'],
    ['failed', "La fiche n'a pas pu être classée."],
  ] as const)('says why a draft was not filed: %s', async (refused, sentence) => {
    const host = answering(ANSWER);
    host.filed = { ok: false, refused };
    render(page(host));
    ask('What is CQRS?');
    fireEvent.click(await screen.findByRole('button', { name: 'En faire une fiche' }));
    fireEvent.click(screen.getByRole('button', { name: 'Classer' }));
    expect((await screen.findByRole('alert')).textContent).toBe(sentence);
    expect(screen.getByRole('button', { name: 'Classer' })).toBeTruthy();
  });
});
