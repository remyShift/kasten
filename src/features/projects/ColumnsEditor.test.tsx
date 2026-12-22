// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import type { StatusColor } from '@/settings/config-values';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { renderOnSite } from '@/testing/on-site';
import { ColumnsEditor } from './ColumnsEditor';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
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

const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

async function openEditor(
  setting: string[] | null = null,
  colors: { picked: Record<string, StatusColor>; setting: PropertyValue[] | null } = { picked: {}, setting: null },
) {
  const user = userEvent.setup();
  renderOnSite(
    <ColumnsEditor
      project="Site"
      columns={['To do', 'Doing', 'Done']}
      setting={setting}
      colors={colors.picked}
      colorsSetting={colors.setting}
    />,
  );
  await user.click(screen.getByRole('button', { name: fr.projects.editColumns }));
  const dialog = screen.getByRole('dialog', { name: fr.projects.columnsDialog });
  const names = () =>
    within(dialog)
      .getAllByRole('textbox')
      .map((input) => (input as HTMLInputElement).value);
  return {
    user,
    dialog,
    names,
    handle: (name: string) => within(dialog).getByRole('button', { name: fr.projects.moveColumn(name) }),
    colour: (name: string) => within(dialog).getByRole('combobox', { name: fr.projects.columnColor(name) }),
    sent: () => JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)),
    save: () => user.click(within(dialog).getByRole('button', { name: fr.projects.save })),
  };
}

describe('ColumnsEditor', () => {
  it('renames, reorders, removes and adds columns, then writes them to the project note against what it had', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, dialog, names, handle, save } = await openEditor(['To do', 'Doing', 'Done']);
    handle('Done').focus();
    await user.keyboard('{ArrowUp}');
    expect(names()).toEqual(['To do', 'Done', 'Doing']);
    await user.click(within(dialog).getByRole('button', { name: fr.projects.removeColumn('To do') }));
    await user.click(within(dialog).getByRole('button', { name: fr.projects.addColumn }));
    await user.type(within(dialog).getByLabelText(fr.projects.columnName(3)), 'Shipped');
    await user.clear(within(dialog).getByLabelText(fr.projects.columnName(2)));
    await user.type(within(dialog).getByLabelText(fr.projects.columnName(2)), 'In review');
    await save();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/projects');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({
      project: 'Site',
      set: { columns: ['Done', 'In review', 'Shipped'] },
      expect: { columns: ['To do', 'Doing', 'Done'] },
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('expects no columns in the project note when the board shows the defaults', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, handle, save } = await openEditor(null);
    handle('To do').focus();
    await user.keyboard('{ArrowDown}');
    await save();
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      project: 'Site',
      set: { columns: ['Doing', 'To do', 'Done'] },
      expect: { columns: null },
    });
  });

  it('moves a column with the arrow keys on its handle, keeps the focus on it and says where it went', async () => {
    const { user, dialog, names, handle } = await openEditor();
    handle('Done').focus();
    await user.keyboard('{ArrowUp}');
    expect(names()).toEqual(['To do', 'Done', 'Doing']);
    expect(handle('Done')).toBe(document.activeElement);
    expect(within(dialog).getByRole('status').textContent).toBe(fr.projects.columnMoved('Done', 2));
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(names()).toEqual(['Done', 'To do', 'Doing']);
  });

  it('moves a column dragged by its handle onto another row, its colour with it', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { dialog, names, handle, colour, sent, save } = await openEditor(null, {
      picked: { Done: 'green' },
      setting: ['Done: green'],
    });
    const rows = within(dialog).getAllByRole('listitem');
    fireEvent.pointerDown(handle('Done'));
    expect(rows[2]?.getAttribute('draggable')).toBe('true');
    fireEvent.dragStart(rows[2]!);
    fireEvent.dragOver(rows[0]!);
    fireEvent.drop(rows[0]!);
    expect(names()).toEqual(['Done', 'To do', 'Doing']);
    expect((colour('Done') as HTMLSelectElement).value).toBe('green');
    await save();
    // The colours did not change: the note's `colors` is left as it is.
    expect(sent()).toEqual({
      project: 'Site',
      set: { columns: ['Done', 'To do', 'Doing'] },
      expect: { columns: null },
    });
  });

  it('leaves a row in place when a text dragged from its field is dropped on another row', async () => {
    const { dialog, names } = await openEditor();
    const rows = within(dialog).getAllByRole('listitem');
    fireEvent.dragStart(within(rows[2]!).getByRole('textbox'));
    fireEvent.dragOver(rows[0]!);
    // Not cancelled: the browser drops the text into the field as it would without the dialog's rows.
    expect(fireEvent.drop(within(rows[0]!).getByRole('textbox'))).toBe(true);
    expect(names()).toEqual(['To do', 'Doing', 'Done']);
  });

  it('keeps the colours it cannot read as they are written when a colour changes', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, colour, sent, save } = await openEditor(null, {
      picked: { Done: 'green' },
      setting: ['Done: green', 'Lost: pink', 3],
    });
    await user.selectOptions(colour('Done'), fr.projects.colors.blue);
    await save();
    expect(sent()).toEqual({
      project: 'Site',
      set: { colors: ['Done: blue', 'Lost: pink', 3] },
      expect: { colors: ['Done: green', 'Lost: pink', 3] },
    });
  });

  it('writes the colour picked for a column next to the columns, checked against the colours the note had', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, colour, sent, save } = await openEditor(['To do', 'Doing', 'Done']);
    expect((colour('Done') as HTMLSelectElement).value).toBe('');
    await user.selectOptions(colour('Done'), fr.projects.colors.green);
    await save();
    expect(sent()).toEqual({
      project: 'Site',
      set: { colors: ['Done: green'] },
      expect: { colors: null },
    });
  });

  it('keeps a colour with its column when it is renamed, and removes the colours once none is left', async () => {
    fetchMock.mockResolvedValue(answer(200));
    const colors = { picked: { 'To do': 'blue' as const }, setting: ['To do: blue'] };
    const first = await openEditor(null, colors);
    await first.user.clear(within(first.dialog).getByLabelText(fr.projects.columnName(1)));
    await first.user.type(within(first.dialog).getByLabelText(fr.projects.columnName(1)), 'Backlog');
    await first.save();
    expect(first.sent().set).toEqual({ columns: ['Backlog', 'Doing', 'Done'], colors: ['Backlog: blue'] });
    cleanup();
    fetchMock.mockClear();

    const again = await openEditor(null, colors);
    await again.user.selectOptions(again.colour('To do'), fr.projects.noColor);
    await again.save();
    expect(again.sent()).toEqual({
      project: 'Site',
      set: { colors: null },
      expect: { colors: ['To do: blue'] },
    });
  });

  it("carries over the colour of a status outside the board's own columns, which the dialog does not list", async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, dialog, sent, save } = await openEditor(null, {
      picked: { Archived: 'grey', 'To do': 'blue' },
      setting: ['Archived: grey', 'To do: blue'],
    });
    await user.clear(within(dialog).getByLabelText(fr.projects.columnName(1)));
    await user.type(within(dialog).getByLabelText(fr.projects.columnName(1)), 'Backlog');
    await save();
    expect(sent().set).toEqual({ columns: ['Backlog', 'Doing', 'Done'], colors: ['Backlog: blue', 'Archived: grey'] });
  });

  it('writes nothing when neither the columns nor their colours changed, and closes', async () => {
    const { dialog, save } = await openEditor(null);
    await save();
    expect(fetchMock).not.toHaveBeenCalled();
    expect((dialog as HTMLDialogElement).open).toBe(false);
  });

  it('refuses an empty or repeated name without writing anything', async () => {
    const { user, dialog, save } = await openEditor();
    await user.clear(within(dialog).getByLabelText(fr.projects.columnName(1)));
    await user.type(within(dialog).getByLabelText(fr.projects.columnName(1)), 'Done ');
    await save();
    expect(within(dialog).getByRole('alert').textContent).toBe(fr.projects.columnsInvalid);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('adds columns up to ten, then says why it adds no more', async () => {
    const { user, dialog, names } = await openEditor();
    const add = within(dialog).getByRole('button', { name: fr.projects.addColumn });
    for (let added = 0; added < 7; added++) await user.click(add);
    expect(names()).toHaveLength(10);
    expect((add as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByText(fr.projects.columnsFull(10))).toBeTruthy();
  });

  it('lists every column of a note that names more than ten, and saves only once ten are left', async () => {
    const user = userEvent.setup();
    const names = Array.from({ length: 12 }, (_, at) => `C${at + 1}`);
    renderOnSite(<ColumnsEditor project="Site" columns={names} setting={names} colors={{}} colorsSetting={null} />);
    await user.click(screen.getByRole('button', { name: fr.projects.editColumns }));
    const dialog = screen.getByRole('dialog', { name: fr.projects.columnsDialog });
    expect(within(dialog).getAllByRole('textbox')).toHaveLength(12);
    await user.click(within(dialog).getByRole('button', { name: fr.projects.removeColumn('C3') }));
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(within(dialog).getByRole('alert').textContent).toBe(fr.projects.columnsTooMany(10, 1));
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(answer(200));
    await user.click(within(dialog).getByRole('button', { name: fr.projects.removeColumn('C4') }));
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).set.columns).toEqual(
      names.filter((name) => name !== 'C3' && name !== 'C4'),
    );
  });

  it('stops a column name at the length a save accepts', async () => {
    const { user, dialog, names } = await openEditor();
    await user.type(within(dialog).getByLabelText(fr.projects.columnName(1)), 'x'.repeat(205));
    expect(names()[0]).toHaveLength(200);
  });

  it('reloads the board and says why when the columns changed in Obsidian meanwhile', async () => {
    fetchMock.mockResolvedValueOnce(answer(409, { properties: { columns: ['A'] } }));
    const { user, dialog, handle, save } = await openEditor();
    handle('Done').focus();
    await user.keyboard('{ArrowUp}');
    await save();
    expect((await within(dialog).findByRole('alert')).textContent).toBe(fr.projects.columnsConflict);
    expect(refresh).toHaveBeenCalled();
  });
});
