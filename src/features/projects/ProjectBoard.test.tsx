// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { givenHost, otherWindowDocument, shadowContainer } from '@/testing/given-host';
import { openedNote } from './opened-note';
import { ProjectBoard } from './ProjectBoard';
import type { BoardView, CardView } from './projects-data';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

const card = (title: string, status: string): CardView => ({
  path: `Projects/Site/${title}.md`,
  title,
  status,
  rawStatus: status,
  properties: { status, priority: 'high' },
  parent: null,
  subtasks: null,
});
const boardOf = (...cards: CardView[]): BoardView => ({
  name: 'Site',
  folder: 'Projects/Site',
  columns: ['To do', 'Done'].map((name) => ({ name, cards: cards.filter(({ status }) => status === name) })),
  ownColumns: ['To do', 'Done'],
  doneColumn: 'Done',
  columnsSetting: null,
  columnColors: {},
  colorsSetting: null,
  templates: {
    mode: 'merged',
    general: null,
    generalSet: false,
    generalDefault: { path: 'Projects/Task template.md', name: 'Task template', folder: 'Projects' },
    own: null,
  },
  obsidianView: null,
  hidden: { columns: 0, tasks: 0 },
  tasks: [],
  notes: [],
});
const BOARD = boardOf(card('Docs', 'To do'), card('Ship', 'To do'));
const DOCS = 'Projects/Site/Docs.md';

/** Draws a board as a host other than the site does: in a shadow root, `Docs` open in its panel. */
function showBoard({
  given = givenHost(),
  container = shadowContainer(),
  board = BOARD,
  peek = null as string | null,
} = {}) {
  const page = (shown: BoardView) => (
    <ProjectBoard
      board={shown}
      opened={peek ? openedNote(shown, peek) : null}
      text={{ rendered: <p>Rendered by the host</p>, blank: false }}
    />
  );
  const { rerender, unmount } = render(page(board), { wrapper: given.wrapper, container, baseElement: container });
  return { ...given, board: within(container), container, unmount, redraw: (next: BoardView) => rerender(page(next)) };
}

type Shown = ReturnType<typeof showBoard>;
const column = ({ board }: Shown, name: string) => board.getByRole('region', { name: new RegExp(`^${name},`) });

const changePriority = ({ board }: Shown) => {
  const field = board.getByLabelText<HTMLInputElement>('priority');
  act(() => field.focus());
  fireEvent.change(field, { target: { value: 'low' } });
  return field;
};

describe.each([
  ['the main window', () => shadowContainer()],
  ['a window of its own', () => shadowContainer(otherWindowDocument())],
])('a panel drawn in a shadow root, in %s', (_window, containerIn) => {
  const showPanel = (given = givenHost()) => showBoard({ given, container: containerIn(), peek: DOCS });

  it('saves on the key its host gives it, from one of its fields', async () => {
    const shown = showPanel();
    changePriority(shown);
    let taken = false;
    await act(async () => (taken = shown.panel()!.save()) as unknown as void);
    expect(taken).toBe(true);
    expect(shown.host.actions.saveNote).toHaveBeenCalledWith({
      path: DOCS,
      set: { priority: 'low' },
      expect: { priority: 'high' },
    });
  });

  it('leaves the key alone while the focus is out of it', () => {
    const shown = showPanel();
    changePriority(shown);
    act(() => shown.board.getByRole('link', { name: fr.projects.details('Ship') }).focus());
    expect(shown.panel()!.save()).toBe(false);
    expect(shown.host.actions.saveNote).not.toHaveBeenCalled();
  });

  it('closes on Escape, but leaves the key to the field it was pressed in', () => {
    const shown = showPanel();
    const field = shown.board.getByLabelText('priority');
    act(() => field.focus());
    expect(shown.panel()!.close()).toBe(false);
    expect(shown.host.open).not.toHaveBeenCalled();
    act(() => field.blur());
    expect(shown.panel()!.close()).toBe(true);
    expect(shown.host.open).toHaveBeenCalledWith('#board/Site', { scroll: false });
  });

  it('leaves Escape to an editor its host draws in a shadow root of its own', () => {
    const shown = showPanel();
    const holder = shown.board.getByRole('complementary').appendChild(document.createElement('div'));
    const typed = holder.attachShadow({ mode: 'open' }).appendChild(document.createElement('textarea'));
    act(() => typed.focus());
    expect(shown.panel()!.close()).toBe(false);
    expect(shown.host.open).not.toHaveBeenCalled();
  });

  it('asks through its host before a link leaves changes not saved yet, and stays when the answer is no', () => {
    const confirm = vi.fn(() => false);
    const shown = showPanel(givenHost({ confirm }));
    const followed = vi.fn((event: Event) => event.preventDefault());
    shown.container.addEventListener('click', followed);
    const other = shown.board.getByRole('link', { name: fr.projects.details('Ship') });
    fireEvent.click(other);
    expect(confirm).not.toHaveBeenCalled();
    expect(followed).toHaveBeenCalledTimes(1);

    changePriority(shown);
    expect(shown.panel()!.unsaved).toBe(true);
    fireEvent.click(other);
    expect(confirm).toHaveBeenCalledWith(fr.projects.leaveUnsaved);
    expect(followed).toHaveBeenCalledTimes(1);
    confirm.mockReturnValue(true);
    fireEvent.click(other);
    expect(followed).toHaveBeenCalledTimes(2);
  });
});

describe('a panel drawn by a host without an editor', () => {
  it('shows the text its host rendered on the ruled sheet, and sends to the note to edit it', () => {
    const { board } = showBoard({ peek: DOCS });
    expect(board.getByText('Rendered by the host').closest('.ruled')).not.toBeNull();
    expect(board.getByRole('link', { name: fr.projects.editContent }).getAttribute('href')).toBe(`#note/${DOCS}`);
    expect(board.queryByRole('button', { name: fr.projects.editContent })).toBeNull();
  });

  it('offers nothing to save on a note that is not a task, whose properties are only read', () => {
    const note = { path: 'Projects/Site/Hosting.md', title: 'Hosting', properties: { owner: 'me' } };
    const { board } = showBoard({ board: { ...BOARD, notes: [note] }, peek: note.path });
    expect(board.getByRole('complementary', { name: fr.projects.notePanel('Hosting') })).toBeTruthy();
    expect(board.queryByRole('button', { name: fr.projects.save })).toBeNull();
  });

  it('starts over from the note as saved once its host answers', async () => {
    const shown = showBoard({
      peek: DOCS,
      given: givenHost({
        actions: {
          saveNote: async () => {
            shown.redraw(boardOf({ ...card('Docs', 'To do'), properties: { status: 'To do', priority: 'low' } }));
            return { ok: true };
          },
        },
      }),
    });
    const field = changePriority(shown);
    await act(async () => void shown.panel()!.save());
    expect(field.value).toBe('low');
    expect(shown.panel()!.unsaved).toBe(false);
  });

  it('lets its host ask before a deletion, says nothing when the user changed their mind, then closes', async () => {
    const deleteTask = vi.fn(
      async () => ({ ok: false, refused: 'cancelled' }) as { ok: false; refused: 'cancelled' } | { ok: true },
    );
    const { board, host } = showBoard({ peek: DOCS, given: givenHost({ actions: { deleteTask } }) });
    const button = board.getByRole('button', { name: fr.projects.deleteTask });
    await act(async () => void fireEvent.click(button));
    expect(deleteTask).toHaveBeenCalledWith({ path: DOCS, title: 'Docs' });
    expect(host.confirm).not.toHaveBeenCalled();
    expect(board.queryByRole('alert')).toBeNull();
    expect(host.open).not.toHaveBeenCalled();
    deleteTask.mockResolvedValueOnce({ ok: true });
    await act(async () => void fireEvent.click(button));
    expect(host.open).toHaveBeenCalledWith('#board/Site', { scroll: false });
  });

  it('offers no deletion when its host gives none', () => {
    expect(showBoard({ peek: DOCS }).board.queryByRole('button', { name: fr.projects.deleteTask })).toBeNull();
  });
});

/** What a drag carries, as a browser hands it from one event to the next. */
function dragged() {
  const carried = new Map<string, string>();
  return {
    types: carried,
    setData: (type: string, value: string) => void carried.set(type, value),
    getData: (type: string) => carried.get(type) ?? '',
  };
}

function drag(shown: Shown, title: string, to: string) {
  const dataTransfer = dragged();
  const start = createEvent.dragStart(shown.board.getByRole('article', { name: title }), { dataTransfer });
  fireEvent(shown.board.getByRole('article', { name: title }), start);
  fireEvent.drop(column(shown, to), { dataTransfer });
  return dataTransfer;
}

describe('a card moved on a board', () => {
  it('carries nothing a note open beside the board would take as text', async () => {
    const shown = showBoard();
    const { types } = drag(shown, 'Docs', 'Done');
    expect([...types.keys()]).toEqual(['application/x-kasten-card']);
    await vi.waitFor(() =>
      expect(shown.host.actions.moveTask).toHaveBeenCalledWith({ path: DOCS, from: 'To do', to: 'Done' }),
    );
  });

  it('is held where it was dropped until its host answers, so a second move expects the new status', async () => {
    let written = () => {};
    const moveTask = vi.fn(() => new Promise<{ ok: true }>((resolve) => (written = () => resolve({ ok: true }))));
    const shown = showBoard({ given: givenHost({ actions: { moveTask } }) });
    drag(shown, 'Docs', 'Done');
    expect(within(column(shown, 'Done')).getByRole('article', { name: 'Docs' })).toBeTruthy();
    drag(shown, 'Docs', 'To do');
    expect(moveTask).toHaveBeenCalledTimes(1);

    shown.redraw(boardOf(card('Docs', 'Done'), card('Ship', 'To do')));
    await act(async () => written());
    expect(within(column(shown, 'Done')).getByRole('article', { name: 'Docs' })).toBeTruthy();
    drag(shown, 'Docs', 'To do');
    expect(moveTask).toHaveBeenLastCalledWith({ path: DOCS, from: 'Done', to: 'To do' });
  });
});

describe('the columns dialog', () => {
  it('tells its host when it opens, and once it is closed, whatever closes it', () => {
    const closed = vi.fn();
    const followDialog = vi.fn(() => closed);
    const { board, unmount } = showBoard({ given: givenHost({ followDialog }) });
    const open = () => fireEvent.click(board.getByRole('button', { name: fr.projects.editColumns }));
    expect(followDialog).not.toHaveBeenCalled();
    open();
    expect(followDialog).toHaveBeenCalledTimes(1);
    expect(closed).not.toHaveBeenCalled();
    fireEvent.click(board.getByRole('button', { name: fr.projects.cancel }));
    expect(closed).toHaveBeenCalledTimes(1);

    open();
    expect(followDialog).toHaveBeenCalledTimes(2);
    unmount();
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
