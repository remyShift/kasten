// @vitest-environment jsdom
import { EditorView } from '@codemirror/view';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { EditableNote } from './EditableNote';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

beforeAll(() => {
  // jsdom lays nothing out: CodeMirror measures text ranges, which here have no size.
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

/**
 * The notes API, faked over one note on disk: GET reads it with its version, PUT saves only if the
 * version sent is still the one on disk (409 with the disk content otherwise). `hold` keeps PUTs
 * waiting until released, to act while a save is under way.
 */
function fakeNotesApi(body: string) {
  const disk = { body, version: 'v1' };
  let versions = 1;
  let held: (() => void)[] | null = null;
  const puts: { body: string; version: string }[] = [];
  const api = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    if (init?.method !== 'PUT') return Response.json(disk);
    const sent = JSON.parse(String(init.body)) as { body: string; version: string };
    puts.push(sent);
    if (held) await new Promise<void>((resolve) => held!.push(resolve));
    if (sent.version !== disk.version) return Response.json(disk, { status: 409 });
    Object.assign(disk, { body: sent.body, version: `v${++versions}` });
    return Response.json({ version: disk.version });
  });
  vi.stubGlobal('fetch', api);
  return {
    api,
    disk,
    puts,
    /** Someone else saves the note, as Obsidian would. */
    changeOnDisk(text: string) {
      Object.assign(disk, { body: text, version: `v${++versions}` });
    },
    hold() {
      held = [];
    },
    async release() {
      const waiting = held ?? [];
      held = null;
      await act(async () => waiting.forEach((resolve) => resolve()));
    },
  };
}

beforeEach(() => refresh.mockReset());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const editor = () => screen.findByRole('textbox', { name: fr.editor.label });
const editorText = async () => EditorView.findFromDOM(await editor())!.state.sliceDoc();
/**
 * Text typed at the end of the note, through CodeMirror's input transaction: jsdom has no layout,
 * so keystrokes sent by user-event land at wrong offsets (real typing is covered by e2e).
 */
async function typeAtEnd(text: string) {
  const view = EditorView.findFromDOM(await editor())!;
  act(() => view.dispatch({ changes: { from: view.state.doc.length, insert: text }, userEvent: 'input.type' }));
}

async function openEditor(note = '# Note\n\nOn disk') {
  const api = fakeNotesApi(note);
  const user = userEvent.setup();
  render(
    <EditableNote path="Knowledge/Note.md">
      <p>Rendered note</p>
    </EditableNote>,
  );
  await user.click(screen.getByRole('button', { name: fr.editor.edit }));
  return { user, ...api };
}

const saveButton = () => screen.getByRole('button', { name: fr.editor.save });

describe('EditableNote', () => {
  it('edits the note as read from disk, saves it against the version read, then shows the note again', async () => {
    const { user, puts, api } = await openEditor();
    expect(String(api.mock.calls[0][0])).toBe('/api/notes?path=Knowledge%2FNote.md');
    expect(await editorText()).toBe('# Note\n\nOn disk');

    await typeAtEnd(', typed');
    await user.click(saveButton());

    expect(puts).toEqual([{ body: '# Note\n\nOn disk, typed', version: 'v1' }]);
    expect(await screen.findByText('Rendered note')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: fr.editor.label })).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it("writes back the note's own Windows line breaks, in the lines the user adds too", async () => {
    const { user, puts } = await openEditor('one\r\ntwo');
    const view = EditorView.findFromDOM(await editor())!;
    act(() => view.dispatch({ selection: { anchor: view.state.doc.length } }));
    await user.keyboard('{Enter}');
    await typeAtEnd('three');
    await user.click(saveButton());
    expect(puts[0].body).toBe('one\r\ntwo\r\nthree');
  });

  it('saves with ⌘S or Ctrl+S', async () => {
    const { user, puts } = await openEditor();
    await editor();
    await user.keyboard('{Meta>}s{/Meta}');
    await waitFor(() => expect(puts).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: fr.editor.edit }));
    await editor();
    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => expect(puts).toHaveLength(2));
  });

  it('runs one save at a time, and nothing can be typed while it runs', async () => {
    const { user, puts, hold, release } = await openEditor();
    await editor();
    hold();
    await user.click(saveButton());
    await user.keyboard('{Meta>}s{/Meta}');
    expect(puts).toHaveLength(1);
    expect(screen.getByRole('button', { name: fr.editor.saving })).toHaveProperty('disabled', true);
    expect((await editor()).getAttribute('contenteditable')).toBe('false');
    await release();
    expect(puts).toHaveLength(1);
  });

  it('keeps text that reached the editor during a save, and saves it next from the version just saved', async () => {
    const { user, puts, hold, release } = await openEditor('Draft');
    await editor();
    hold();
    await user.click(saveButton());
    await typeAtEnd(', more');
    await release();

    expect(await editorText()).toBe('Draft, more');
    await user.click(saveButton());
    await waitFor(() =>
      expect(puts).toEqual([
        { body: 'Draft', version: 'v1' },
        { body: 'Draft, more', version: 'v2' },
      ]),
    );
  });

  it('on a conflict keeps the text of the user and offers to copy it or to reload the disk, then saves from the disk version', async () => {
    const { user, puts, changeOnDisk } = await openEditor('Draft');
    await editor();
    changeOnDisk('Theirs');
    await typeAtEnd(', mine');
    await user.click(saveButton());

    expect((await screen.findByRole('alert')).textContent).toContain(fr.editor.conflict);
    expect(await editorText()).toBe('Draft, mine');
    await user.click(screen.getByRole('button', { name: fr.editor.copy }));
    expect(await screen.findByRole('status')).toHaveProperty('textContent', fr.editor.copied);
    expect(await navigator.clipboard.readText()).toBe('Draft, mine');

    await user.click(screen.getByRole('button', { name: fr.editor.reload }));
    expect(await editorText()).toBe('Theirs');
    expect(screen.queryByRole('alert')).toBeNull();
    await typeAtEnd(' and mine');
    await user.click(saveButton());
    await waitFor(() => expect(puts.at(-1)).toEqual({ body: 'Theirs and mine', version: 'v2' }));
  });

  it.each([
    ['the note was deleted', () => Promise.resolve(Response.json({}, { status: 404 })), fr.editor.deleted],
    ['the server failed', () => Promise.resolve(Response.json({}, { status: 500 })), fr.editor.failed],
    ['the server did not answer', () => Promise.reject(new TypeError('offline')), fr.editor.failed],
  ])('when %s, keeps the text in the editor and says nothing was saved', async (_case, answer, message) => {
    const { user, api } = await openEditor('Draft');
    await editor();
    await typeAtEnd(', mine');
    api.mockImplementationOnce(answer);
    await user.click(saveButton());

    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(await editorText()).toBe('Draft, mine');
  });

  it('does not open the editor on a note that is not UTF-8 text, or that cannot be read', async () => {
    for (const [status, message] of [
      [422, fr.editor.notText],
      [404, fr.editor.loadFailed],
      [500, fr.editor.loadFailed],
    ] as const) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({}, { status })),
      );
      const user = userEvent.setup();
      render(
        <EditableNote path="Images/scan.md">
          <p>Rendered note</p>
        </EditableNote>,
      );
      await user.click(screen.getByRole('button', { name: fr.editor.edit }));
      expect((await screen.findByRole('alert')).textContent).toBe(message);
      expect(screen.queryByRole('textbox', { name: fr.editor.label })).toBeNull();
      expect(screen.getByText('Rendered note')).toBeTruthy();
      cleanup();
    }
  });

  it('cancelling drops the edit without saving', async () => {
    const { user, puts } = await openEditor();
    await typeAtEnd(' changed');
    await user.click(screen.getByRole('button', { name: fr.editor.cancel }));
    expect(screen.getByText('Rendered note')).toBeTruthy();
    expect(puts).toEqual([]);
  });
});
