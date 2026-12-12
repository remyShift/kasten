// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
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

async function openEditor(setting: string[] | null = null) {
  const user = userEvent.setup();
  render(<ColumnsEditor project="Site" columns={['To do', 'Doing', 'Done']} setting={setting} />);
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
    save: () => user.click(within(dialog).getByRole('button', { name: fr.projects.save })),
  };
}

describe('ColumnsEditor', () => {
  it('renames, reorders, removes and adds columns, then writes them to the project note against what it had', async () => {
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, dialog, names, save } = await openEditor(['To do', 'Doing', 'Done']);
    await user.click(within(dialog).getByRole('button', { name: fr.projects.moveColumnUp('Done') }));
    expect(names()).toEqual(['To do', 'Done', 'Doing']);
    await user.click(within(dialog).getByRole('button', { name: fr.projects.removeColumn('To do') }));
    await user.click(within(dialog).getByRole('button', { name: fr.projects.addColumn }));
    await user.type(within(dialog).getByLabelText(fr.projects.columnName(3)), 'Shipped');
    await user.clear(within(dialog).getByLabelText(fr.projects.columnName(2)));
    await user.type(within(dialog).getByLabelText(fr.projects.columnName(2)), 'In review');
    await save();
    const [url, init] = fetchMock.mock.calls[0];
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
    const { user, dialog, save } = await openEditor(null);
    await user.click(within(dialog).getByRole('button', { name: fr.projects.moveColumnDown('To do') }));
    await save();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      project: 'Site',
      set: { columns: ['Doing', 'To do', 'Done'] },
      expect: { columns: null },
    });
  });

  it('refuses an empty or repeated name without writing anything', async () => {
    const { user, dialog, save } = await openEditor();
    await user.clear(within(dialog).getByLabelText(fr.projects.columnName(1)));
    await user.type(within(dialog).getByLabelText(fr.projects.columnName(1)), 'Done ');
    await save();
    expect(within(dialog).getByRole('alert').textContent).toBe(fr.projects.columnsInvalid);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reloads the board and says why when the columns changed in Obsidian meanwhile', async () => {
    fetchMock.mockResolvedValueOnce(answer(409, { properties: { columns: ['A'] } }));
    const { dialog, save } = await openEditor();
    await save();
    expect((await within(dialog).findByRole('alert')).textContent).toBe(fr.projects.columnsConflict);
    expect(refresh).toHaveBeenCalled();
  });
});
