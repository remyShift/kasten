// @vitest-environment jsdom
import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditableBody } from '@/authoring/properties';
import { fr } from '@/shared/i18n/fr';
import { renderOnSite } from '@/testing/on-site';
import { NotePeek } from './NotePeek';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();

beforeAll(() => {
  // jsdom lays nothing out: CodeMirror measures text ranges, which here have no size.
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
});

const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const hosting = {
  path: 'Projects/Site/Hosting.md',
  title: 'Hosting',
  properties: { owner: 'me', tags: ['ops', 'web'] },
};
const written: EditableBody = { body: 'Where it runs.\n', version: 'b1' };

function show({ projectNote = false }: { projectNote?: boolean } = {}) {
  renderOnSite(
    <NotePeek
      place={{ project: 'Site', view: 'board' }}
      note={hosting}
      projectNote={projectNote}
      text={{ rendered: <p>Rendered body</p>, blank: false, editable: written }}
    />,
  );
  return screen.getByRole('complementary', { name: fr.projects.notePanel('Hosting') });
}

const editor = () => screen.findByRole('textbox', { name: fr.projects.contentLabel });

describe('NotePeek', () => {
  it('shows the note, its properties to read, its body rendered, and no status', () => {
    const panel = show();
    expect(within(panel).getByRole('heading', { name: 'Hosting' })).toBeTruthy();
    expect(within(panel).getByRole('link', { name: fr.projects.openNote }).getAttribute('href')).toBe(
      '/notes/Projects/Site/Hosting',
    );
    expect(within(panel).getByText('owner')).toBeTruthy();
    expect(within(panel).getByText('ops, web')).toBeTruthy();
    expect(within(panel).queryByRole('textbox', { name: 'owner' })).toBeNull();
    expect(within(panel).queryByLabelText(fr.projects.status)).toBeNull();
    expect(within(panel).getByText('Rendered body')).toBeTruthy();
    expect(within(panel).queryByText(fr.projects.projectNote)).toBeNull();
  });

  it('marks the project note as such', () => {
    expect(within(show({ projectNote: true })).getByText(fr.projects.projectNote)).toBeTruthy();
  });

  it('saves its edited body alone, against the version it was read at', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2' }));
    const user = userEvent.setup();
    const panel = show();
    await user.click(within(panel).getByRole('button', { name: fr.projects.editContent }));
    const view = EditorView.findFromDOM(await editor())!;
    act(() =>
      view.dispatch({ changes: { from: view.state.doc.length, insert: 'On a VPS.' }, userEvent: 'input.type' }),
    );
    await user.click(within(panel).getByRole('button', { name: fr.projects.save }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/tasks');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      path: 'Projects/Site/Hosting.md',
      set: {},
      expect: {},
      body: { text: 'Where it runs.\nOn a VPS.', version: 'b1' },
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('says the note is gone when it is no longer on disk', async () => {
    fetchMock.mockResolvedValueOnce(answer(404));
    const user = userEvent.setup();
    const panel = show();
    await user.click(within(panel).getByRole('button', { name: fr.projects.editContent }));
    const view = EditorView.findFromDOM(await editor())!;
    act(() => view.dispatch({ changes: { from: 0, insert: 'x' }, userEvent: 'input.type' }));
    await user.click(within(panel).getByRole('button', { name: fr.projects.save }));
    expect((await within(panel).findByRole('alert')).textContent).toBe(fr.projects.noteGone);
  });
});
