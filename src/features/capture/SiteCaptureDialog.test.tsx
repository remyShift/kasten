// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { fr } from '@/shared/i18n/fr';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import { SiteCaptureDialog } from './SiteCaptureDialog';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), prefetch: vi.fn() }) }));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  // jsdom has no modal dialogs: opening one only needs to show it.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
});

async function openDialog() {
  const user = userEvent.setup();
  render(<SiteCaptureDialog className="new" />);
  await user.click(screen.getByRole('button', { name: fr.header.newNote }));
  return {
    user,
    title: screen.getByLabelText(fr.capture.title) as HTMLInputElement,
    text: screen.getByLabelText(fr.capture.text) as HTMLTextAreaElement,
    submit: screen.getByRole('button', { name: fr.capture.file, hidden: true }) as HTMLButtonElement,
  };
}

const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('SiteCaptureDialog', () => {
  it('cannot file a note without a title', async () => {
    const { user, title, submit } = await openDialog();
    expect(submit.disabled).toBe(true);
    await user.type(title, '   ');
    expect(submit.disabled).toBe(true);
    await user.type(title, 'Idea');
    expect(submit.disabled).toBe(false);
  });

  it('stops the title and the text at the length a capture accepts', async () => {
    const { user, title, text } = await openDialog();
    await user.click(title);
    await user.paste('x'.repeat(600));
    expect(title.value).toHaveLength(500);
    expect(text.maxLength).toBe(200_000);
  });

  it('files the title and text, links to the new note and clears the fields', async () => {
    fetchMock.mockResolvedValueOnce(answer(201, { path: 'Inbox/Idea.md', href: '/notes/Inbox/Idea' }));
    const { user, title, text, submit } = await openDialog();
    await user.type(title, 'Idea');
    await user.type(text, 'Some text');
    await user.click(submit);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/capture');
    expect(JSON.parse(String(init?.body))).toEqual({ title: 'Idea', text: 'Some text' });
    expect((await screen.findByRole('status', { hidden: true })).textContent).toContain(fr.capture.filed);
    expect(screen.getByRole('link', { name: 'Inbox/Idea.md', hidden: true }).getAttribute('href')).toBe(
      '/notes/Inbox/Idea',
    );
    expect(title.value).toBe('');
    expect(text.value).toBe('');
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ['a name already taken', () => Promise.resolve(answer(409)), fr.capture.exists],
    ['a title that gives no usable file name', () => Promise.resolve(answer(400)), fr.capture.invalidTitle],
    ['a server error', () => Promise.resolve(answer(500)), fr.capture.failed],
    ['no answer at all', () => Promise.reject(new TypeError('offline')), fr.capture.failed],
  ])('says why the note was not filed on %s, keeping what was typed', async (_case, respond, message) => {
    fetchMock.mockImplementationOnce(respond);
    const { user, title, text, submit } = await openDialog();
    await user.type(title, 'Idea');
    await user.type(text, 'Some text');
    await user.click(submit);

    expect((await screen.findByRole('alert', { hidden: true })).textContent).toBe(message);
    expect(title.value).toBe('Idea');
    expect(text.value).toBe('Some text');
  });

  it('words a failure in the language now shown, after a switch', async () => {
    fetchMock.mockResolvedValueOnce(answer(409));
    const user = userEvent.setup();
    const dialog = (language: 'fr' | 'en') => (
      <I18nProvider language={language}>
        <SiteCaptureDialog className="new" />
      </I18nProvider>
    );
    const { rerender } = render(dialog('fr'));
    await user.click(screen.getByRole('button', { name: fr.header.newNote }));
    await user.type(screen.getByLabelText(fr.capture.title), 'Idea');
    await user.click(screen.getByRole('button', { name: fr.capture.file, hidden: true }));
    expect((await screen.findByRole('alert', { hidden: true })).textContent).toBe(fr.capture.exists);

    rerender(dialog('en'));
    expect(screen.getByRole('alert', { hidden: true }).textContent).toBe(en.capture.exists);
  });
});
