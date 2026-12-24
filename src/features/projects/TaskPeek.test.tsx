// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
import { useLayoutEffect, type ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditableBody } from '@/authoring/properties';
import { fr } from '@/shared/i18n/fr';
import { renderOnSite } from '@/testing/on-site';
import type { CardView } from './projects-data';
import { TaskPeek } from './TaskPeek';

const refresh = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push, prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();

beforeAll(() => {
  // jsdom lays nothing out: CodeMirror measures text ranges, which here have no size.
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
  push.mockReset();
});

const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const task: CardView = {
  path: 'Projects/Site/Design.md',
  title: 'Design',
  status: 'In progress',
  rawStatus: 'In progress',
  properties: {
    status: 'In progress',
    priority: 'high',
    size: 3,
    due: '2026-12-20',
    urgent: false,
    tags: ['web', 'ui'],
    history: ['2026-12-01 To do', '2026-12-02 In progress'],
  },
  parent: null,
  subtasks: null,
};

const written: EditableBody = { body: 'Draft the hero.\n', version: 'b1' };

/** Keyed by the task alone, as the board page does, so a refresh only changes its props. */
const panel = (card: CardView, body: EditableBody | null) => (
  <TaskPeek
    key={card.path}
    place={{ project: 'Site', view: 'board' }}
    card={card}
    columns={['To do', 'In progress', 'Done']}
    text={body && { rendered: <p>Rendered body</p>, blank: false, editable: body }}
  />
);

let rerender: (ui: React.ReactNode) => void;

function show(card: CardView = task, body: EditableBody | null = written, dateFormat = 'YYYY-MM-DD') {
  ({ rerender } = renderOnSite(panel(card, body), { dateNotation: { format: dateFormat, locale: 'en' } }));
  return screen.getByRole('complementary', { name: fr.projects.taskPanel(card.title) });
}

function refreshedWith(properties: CardView['properties'], body: EditableBody | null = written) {
  act(() =>
    rerender(panel({ ...task, status: String(properties.status), rawStatus: properties.status!, properties }, body)),
  );
}

function open() {
  const user = userEvent.setup();
  const dialog = show();
  return { user, dialog, field: (name: string) => within(dialog).getByLabelText(name) as HTMLInputElement };
}

/** A layout effect runs with what it wraps on screen, and before any `useEffect` below it. */
function EscapeOnceShown({ children }: { children: ReactNode }) {
  useLayoutEffect(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), []);
  return children;
}

const editor = () => screen.findByRole('textbox', { name: fr.projects.contentLabel });
/** Through CodeMirror's input transaction: jsdom has no layout to type into. */
async function typeAtEnd(text: string) {
  const view = EditorView.findFromDOM(await editor())!;
  act(() => view.dispatch({ changes: { from: view.state.doc.length, insert: text }, userEvent: 'input.type' }));
}
const sent = () => JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
const PROPERTIES = /^▸?\s*PROPRIÉTÉS · \d+$/;

describe('TaskPeek', () => {
  it('names the parent of a sub-task by an arrow and its title, spelled out for screen readers', () => {
    const dialog = show({ ...task, parent: { path: 'Projects/Site/Ship.md', title: 'Ship' } });
    expect(within(dialog).getByText('↳ /Ship').getAttribute('aria-hidden')).toBe('true');
    expect(within(dialog).getByText('sous-tâche de Ship').className).toContain('sr-only');
  });

  it('folds the properties away under their heading, a chevron that turns once they are open', async () => {
    const { user, dialog } = open();
    const fields = () => within(dialog).getByLabelText('priority').closest('[inert]');
    const heading = within(dialog).getByRole('button', { name: PROPERTIES });
    expect(heading.textContent).toContain('▸');
    expect(heading.textContent).not.toContain('+');
    expect(heading.getAttribute('aria-expanded')).toBe('false');
    expect(fields()).not.toBeNull();
    await user.click(heading);
    expect(heading.getAttribute('aria-expanded')).toBe('true');
    expect(fields()).toBeNull();
    await user.click(heading);
    expect(fields()).not.toBeNull();
  });

  it('folds the new property away, opened by a + and folded again by a ✕', async () => {
    const { user, dialog } = open();
    const fresh = within(dialog).getByRole('group', { name: fr.projects.newProperty });
    expect(fresh.closest('[inert]')).not.toBeNull();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.showNewProperty }));
    expect(fresh.closest('[inert]')).toBeNull();
    expect(within(dialog).getByRole('button', { name: fr.projects.hideNewProperty })).toBeTruthy();
  });

  it('keeps the properties open while one of them is changed, and once a property is added', async () => {
    const { user, dialog, field } = open();
    await user.click(within(dialog).getByRole('button', { name: PROPERTIES }));
    await user.type(field('priority'), '!');
    expect(within(dialog).queryByRole('button', { name: PROPERTIES })).toBeNull();
    expect(field('priority').closest('[inert]')).toBeNull();
    cleanup();

    const again = open();
    await again.user.click(within(again.dialog).getByRole('button', { name: fr.projects.showNewProperty }));
    const fresh = within(again.dialog).getByRole('group', { name: fr.projects.newProperty });
    await again.user.type(within(fresh).getByLabelText(fr.projects.propertyName), 'start{Enter}');
    expect(again.field('start').closest('[inert]')).toBeNull();
  });

  it('shows each property in a field fit for its kind, the history apart', () => {
    const { dialog, field } = open();
    expect(field('priority').type).toBe('text');
    expect(field('size').type).toBe('number');
    expect(field('due').type).toBe('date');
    expect(field('urgent').type).toBe('checkbox');
    expect(field('tags').tagName).toBe('TEXTAREA');
    expect((within(dialog).getByLabelText(fr.projects.status) as HTMLSelectElement).value).toBe('In progress');
    expect(within(dialog).getByText('2026-12-02 In progress')).toBeTruthy();
    expect(within(dialog).queryByLabelText('history')).toBeNull();
  });

  it('saves only what changed, each with the value it had, then reloads the board', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2' }));
    const { user, dialog, field } = open();
    await user.clear(field('size'));
    await user.type(field('size'), '5');
    await user.click(field('urgent'));
    await user.click(within(dialog).getByRole('button', { name: fr.projects.removeProperty('priority') }));
    await user.selectOptions(within(dialog).getByLabelText(fr.projects.status), 'Done');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/tasks');
    expect(sent()).toEqual({
      path: 'Projects/Site/Design.md',
      set: { status: 'Done', size: 5, urgent: true, priority: null },
      expect: { status: 'In progress', size: 3, urgent: false, priority: 'high' },
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('adds a property of the kind chosen', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, dialog } = open();
    const fresh = within(dialog).getByRole('group', { name: fr.projects.newProperty });
    await user.type(within(fresh).getByLabelText(fr.projects.propertyName), 'start');
    await user.selectOptions(within(fresh).getByLabelText(fr.projects.propertyKind), 'date');
    await user.click(within(fresh).getByRole('button', { name: fr.projects.addProperty }));
    const start = within(dialog).getByLabelText('start') as HTMLInputElement;
    expect(start.type).toBe('date');
    await user.type(start, '2026-12-01');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(sent()).toEqual({ path: 'Projects/Site/Design.md', set: { start: '2026-12-01' }, expect: { start: null } });
  });

  describe('in a vault that writes the day first (ADR 0048)', () => {
    const dayFirst: CardView = {
      ...task,
      properties: { status: 'In progress', start: '01-12-2026', due: '2026-12-20', priority: 'high' },
    };
    const save = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: fr.projects.save });

    it('shows its dates in date fields, and leaves them as written when something else changes', async () => {
      fetchMock.mockResolvedValueOnce(answer(200));
      const user = userEvent.setup();
      const dialog = show(dayFirst, written, 'DD-MM-YYYY');
      const start = within(dialog).getByLabelText<HTMLInputElement>('start');
      expect([start.type, start.value]).toEqual(['date', '2026-12-01']);
      await user.type(within(dialog).getByLabelText('priority'), 'er');
      await user.click(save(dialog));
      expect(sent()).toMatchObject({ set: { priority: 'higher' }, expect: { priority: 'high' } });
      expect(Object.keys((sent() as { set: object }).set)).toEqual(['priority']);
    });

    it('writes a changed date in the format it had', async () => {
      fetchMock.mockResolvedValueOnce(answer(200));
      const user = userEvent.setup();
      const dialog = show(dayFirst, written, 'DD-MM-YYYY');
      fireEvent.change(within(dialog).getByLabelText('start'), { target: { value: '2026-12-05' } });
      fireEvent.change(within(dialog).getByLabelText('due'), { target: { value: '2026-12-24' } });
      await user.click(save(dialog));
      expect(sent()).toMatchObject({
        set: { start: '05-12-2026', due: '2026-12-24' },
        expect: { start: '01-12-2026', due: '2026-12-20' },
      });
    });

    it("writes a new date in the vault's format", async () => {
      fetchMock.mockResolvedValueOnce(answer(200));
      const user = userEvent.setup();
      const dialog = show(dayFirst, written, 'DD-MM-YYYY');
      const fresh = within(dialog).getByRole('group', { name: fr.projects.newProperty });
      await user.type(within(fresh).getByLabelText(fr.projects.propertyName), 'review');
      await user.selectOptions(within(fresh).getByLabelText(fr.projects.propertyKind), 'date');
      await user.click(within(fresh).getByRole('button', { name: fr.projects.addProperty }));
      fireEvent.change(within(dialog).getByLabelText('review'), { target: { value: '2026-12-24' } });
      await user.click(save(dialog));
      expect(sent()).toMatchObject({ set: { review: '24-12-2026' }, expect: { review: null } });
    });
  });

  it('refuses a property name YAML would not read back, or one already there', async () => {
    const { user, dialog } = open();
    const fresh = within(dialog).getByRole('group', { name: fr.projects.newProperty });
    await user.type(within(fresh).getByLabelText(fr.projects.propertyName), 'a: b');
    await user.click(within(fresh).getByRole('button', { name: fr.projects.addProperty }));
    expect(within(fresh).getByRole('alert').textContent).toBe(fr.projects.invalidPropertyName);
    await user.clear(within(fresh).getByLabelText(fr.projects.propertyName));
    await user.type(within(fresh).getByLabelText(fr.projects.propertyName), 'size');
    await user.click(within(fresh).getByRole('button', { name: fr.projects.addProperty }));
    expect(within(fresh).getByRole('alert').textContent).toBe(fr.projects.propertyTaken);
  });

  it('leaves the properties nobody touched as they are, whatever their values', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const user = userEvent.setup();
    const odd: CardView = {
      ...task,
      status: 'To do',
      rawStatus: 'To do',
      properties: {
        status: 'To do',
        priority: 'high',
        estimates: [3, 5],
        reviewed: [true, false],
        related: [['Brand guide']],
      },
    };
    const dialog = show(odd);
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(within(dialog).getByRole('status').textContent).toBe(fr.projects.nothingToSave);
    expect(fetchMock).not.toHaveBeenCalled();
    await user.clear(within(dialog).getByLabelText('priority'));
    await user.type(within(dialog).getByLabelText('priority'), 'low');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(sent()).toEqual({ path: 'Projects/Site/Design.md', set: { priority: 'low' }, expect: { priority: 'high' } });
  });

  it('sends the value an edited property had as written, even one the server could not take as a new value', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const user = userEvent.setup();
    const linked: CardView = {
      ...task,
      status: 'To do',
      rawStatus: 'To do',
      properties: { status: 'To do', related: [['Brand guide']] },
    };
    const dialog = show(linked);
    const related = within(dialog).getByLabelText('related') as HTMLTextAreaElement;
    expect(related.value).toBe('[[Brand guide]]');
    // `[[` is how user-event types a single `[`.
    await user.type(related, '{Enter}[[[[Logo]]');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(sent()).toEqual({
      path: 'Projects/Site/Design.md',
      set: { related: ['[[Brand guide]]', '[[Logo]]'] },
      expect: { related: [['Brand guide']] },
    });
  });

  it('says when there is nothing to save, and removes a property left empty', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, dialog, field } = open();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(within(dialog).getByRole('status').textContent).toBe(fr.projects.nothingToSave);
    await user.clear(field('due'));
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(sent()).toEqual({ path: 'Projects/Site/Design.md', set: { due: null }, expect: { due: '2026-12-20' } });
  });

  it('shows the properties as they are now when the task changed meanwhile, and reloads the board', async () => {
    fetchMock.mockResolvedValueOnce(answer(409, { properties: { status: 'Done', priority: 'low' } }));
    const { user, dialog, field } = open();
    await user.clear(field('priority'));
    await user.type(field('priority'), 'medium');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe(fr.projects.taskConflict);
    expect(field('priority').value).toBe('low');
    expect(within(dialog).queryByLabelText('size')).toBeNull();
    expect((within(dialog).getByLabelText(fr.projects.status) as HTMLSelectElement).value).toBe('Done');
    expect(refresh).toHaveBeenCalled();
  });

  it('keeps the changes and says so when saving failed', async () => {
    fetchMock.mockResolvedValueOnce(answer(500));
    const { user, dialog, field } = open();
    await user.type(field('priority'), '!');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe(fr.projects.saveFailed);
    expect(field('priority').value).toBe('high!');
  });

  it('creates a sub-task in the column of its parent', async () => {
    fetchMock.mockResolvedValueOnce(answer(201, { path: 'Projects/Site/Hero.md', href: '/notes/Projects/Site/Hero' }));
    const { user, dialog } = open();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.addSubtask }));
    await user.type(within(dialog).getByLabelText(fr.projects.subtaskTitle), 'Hero{Enter}');
    expect(sent()).toEqual({
      project: 'Site',
      title: 'Hero',
      status: 'In progress',
      parent: 'Projects/Site/Design.md',
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('shows the body rendered, and edits it as markdown without its frontmatter', async () => {
    const { user, dialog } = open();
    expect(within(dialog).getByText('Rendered body')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.editContent }));
    expect(EditorView.findFromDOM(await editor())!.state.sliceDoc()).toBe('Draft the hero.\n');
  });

  it('saves the edited body with the properties, in one request', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2' }));
    const { user, dialog, field } = open();
    await user.type(field('priority'), '!');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.editContent }));
    await typeAtEnd('Then the footer.\n');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(sent()).toEqual({
      path: 'Projects/Site/Design.md',
      set: { priority: 'high!' },
      expect: { priority: 'high' },
      body: { text: 'Draft the hero.\nThen the footer.\n', version: 'b1' },
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('saves the body alone, and sends no body that was opened but not changed', async () => {
    fetchMock.mockResolvedValue(answer(200, { version: 'v2' }));
    const { user, dialog } = open();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.editContent }));
    await editor();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(within(dialog).getByRole('status').textContent).toBe(fr.projects.nothingToSave);
    await typeAtEnd('More.');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(sent()).toEqual({
      path: 'Projects/Site/Design.md',
      set: {},
      expect: {},
      body: { text: 'Draft the hero.\nMore.', version: 'b1' },
    });
  });

  it('keeps the text typed when the body changed meanwhile, and reloads the body from the disk on demand', async () => {
    fetchMock.mockResolvedValueOnce(answer(409, { body: 'Theirs.\n', bodyVersion: 'b2' }));
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v3' }));
    const { user, dialog } = open();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.editContent }));
    await typeAtEnd('Mine.');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    const conflict = await within(dialog).findByRole('alert');
    expect(conflict.textContent).toContain(fr.projects.contentConflict);
    expect(EditorView.findFromDOM(await editor())!.state.sliceDoc()).toBe('Draft the hero.\nMine.');
    await user.click(within(conflict).getByRole('button', { name: fr.projects.reloadContent }));
    expect(EditorView.findFromDOM(await editor())!.state.sliceDoc()).toBe('Theirs.\n');
    await typeAtEnd('Again.');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)).body).toEqual({
      text: 'Theirs.\nAgain.',
      version: 'b2',
    });
  });

  it('never edits a body that is not text', () => {
    const dialog = show(task, null);
    expect(within(dialog).getByText(fr.projects.contentNotText)).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: fr.projects.editContent })).toBeNull();
  });

  it('closes on Escape, and asks first when there are changes not saved yet', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    const { user, dialog, field } = open();
    await user.keyboard('{Escape}');
    expect(push).toHaveBeenCalledWith('/projects/Site', { scroll: false });
    expect(confirm).not.toHaveBeenCalled();
    push.mockReset();
    await user.type(field('priority'), '!');
    await user.click(within(dialog).getByRole('heading', { name: 'Design' }));
    await user.keyboard('{Escape}');
    expect(confirm).toHaveBeenCalledWith(fr.projects.leaveUnsaved);
    expect(push).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await user.keyboard('{Escape}');
    expect(push).toHaveBeenCalledWith('/projects/Site', { scroll: false });
  });

  it('closes on an Escape pressed as soon as it shows', () => {
    renderOnSite(<EscapeOnceShown>{panel(task, written)}</EscapeOnceShown>);
    expect(push).toHaveBeenCalledWith('/projects/Site', { scroll: false });
  });

  it('asks before a link leaves changes not saved yet, and stays when the user says no', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    const { user, field } = open();
    const elsewhere = document.body.appendChild(
      Object.assign(document.createElement('a'), { href: '/projects/Site?peek=x' }),
    );
    expect(fireEvent.click(elsewhere)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    await user.type(field('priority'), '!');
    expect(fireEvent.click(elsewhere)).toBe(false);
    expect(confirm).toHaveBeenCalledWith(fr.projects.leaveUnsaved);
    confirm.mockReturnValue(true);
    expect(fireEvent.click(elsewhere)).toBe(true);
    elsewhere.remove();
  });

  it('leaves ⌘S alone when it is typed outside the panel', async () => {
    const { user, field } = open();
    await user.type(field('priority'), '!');
    const outside = document.body.appendChild(document.createElement('input'));
    outside.focus();
    await user.keyboard('{Meta>}s{/Meta}');
    expect(fetchMock).not.toHaveBeenCalled();
    outside.remove();
  });

  it('says why a body that would read as properties is refused', async () => {
    fetchMock.mockResolvedValueOnce(answer(422, { error: 'x', code: 'body-reads-as-properties' }));
    const { user, dialog } = open();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.editContent }));
    await typeAtEnd('More.');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe(fr.projects.bodyReadsAsProperties);
  });

  it('saves on ⌘S', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, field } = open();
    await user.type(field('priority'), '!');
    await user.keyboard('{Meta>}s{/Meta}');
    expect(sent()).toEqual({
      path: 'Projects/Site/Design.md',
      set: { priority: 'high!' },
      expect: { priority: 'high' },
    });
  });

  it('links back to the board without the panel', () => {
    const dialog = show();
    expect(within(dialog).getByRole('link', { name: fr.projects.closePanel }).getAttribute('href')).toBe(
      '/projects/Site',
    );
  });

  it('keeps the text typed and the conflict when the board reloads after a body conflict', async () => {
    fetchMock.mockResolvedValueOnce(answer(409, { body: 'Theirs.\n', bodyVersion: 'b2' }));
    const { user, dialog } = open();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.editContent }));
    await typeAtEnd('Mine.');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    await within(dialog).findByRole('alert');
    refreshedWith(task.properties, { body: 'Theirs.\n', version: 'b2' });
    expect(within(dialog).getByRole('alert').textContent).toContain(fr.projects.contentConflict);
    expect(EditorView.findFromDOM(await editor())!.state.sliceDoc()).toBe('Draft the hero.\nMine.');
  });

  it('keeps the body typed and says so when the board reloads after a property conflict', async () => {
    fetchMock.mockResolvedValueOnce(answer(409, { properties: { status: 'Done', priority: 'low' } }));
    const { user, dialog, field } = open();
    await user.type(field('priority'), '!');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.editContent }));
    await typeAtEnd('Mine.');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    await within(dialog).findByRole('alert');
    refreshedWith({ status: 'Done', priority: 'low' });
    expect(within(dialog).getByRole('alert').textContent).toBe(fr.projects.taskConflict);
    expect(field('priority').value).toBe('low');
    expect(EditorView.findFromDOM(await editor())!.state.sliceDoc()).toBe('Draft the hero.\nMine.');
  });

  it('starts again from the task as saved once the board reloads after a save', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2' }));
    const { user, dialog, field } = open();
    await user.clear(field('priority'));
    await user.type(field('priority'), 'low');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.editContent }));
    await typeAtEnd('More.');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    const save = await within(dialog).findByRole<HTMLButtonElement>('button', { name: fr.projects.save });
    expect(refresh).toHaveBeenCalled();
    expect(save.disabled).toBe(false);
    refreshedWith({ ...task.properties, priority: 'low' }, { body: 'Draft the hero.\nMore.', version: 'b2' });
    expect(field('priority').value).toBe('low');
    expect(within(dialog).queryByRole('textbox', { name: fr.projects.contentLabel })).toBeNull();
    expect(within(dialog).getByRole('button', { name: fr.projects.editContent })).toBeTruthy();
  });

  it('follows a task changed elsewhere while nothing is being edited in the panel', () => {
    const dialog = show();
    refreshedWith({ ...task.properties, status: 'Done' });
    expect((within(dialog).getByLabelText(fr.projects.status) as HTMLSelectElement).value).toBe('Done');
  });

  it('leaves Escape to the field or the dialog it was pressed in', async () => {
    const { user, dialog } = open();
    await user.click(within(dialog).getByRole('button', { name: fr.projects.addSubtask }));
    await user.type(within(dialog).getByLabelText(fr.projects.subtaskTitle), 'Hero');
    await user.keyboard('{Escape}');
    expect(push).not.toHaveBeenCalled();
  });
});
