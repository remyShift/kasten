// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import type { CardView } from './projects-data';
import { TaskDialog } from './TaskDialog';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();
const onClose = vi.fn();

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
  onClose.mockReset();
});

const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const task: CardView = {
  path: 'Projects/Site/Design.md',
  title: 'Design',
  href: '/notes/Projects/Site/Design',
  status: 'In progress',
  rawStatus: 'In progress',
  properties: { status: 'In progress', priority: 'high', size: 3, due: '2026-12-20', urgent: false, tags: ['web', 'ui'], history: ['2026-12-01 To do', '2026-12-02 In progress'] },
  parent: null,
  subtasks: null,
};

function open() {
  const user = userEvent.setup();
  render(<TaskDialog project="Site" card={task} columns={['To do', 'In progress', 'Done']} onClose={onClose} />);
  const dialog = screen.getByRole('dialog', { name: fr.projects.taskDialog('Design') });
  return { user, dialog, field: (name: string) => within(dialog).getByLabelText(name) as HTMLInputElement };
}
const sent = () => JSON.parse(String(fetchMock.mock.calls[0][1]?.body));

describe('TaskDialog', () => {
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

  it('saves only what changed, each with the value it had, then reloads the board and closes', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2' }));
    const { user, dialog, field } = open();
    await user.clear(field('size'));
    await user.type(field('size'), '5');
    await user.click(field('urgent'));
    await user.click(within(dialog).getByRole('button', { name: fr.projects.removeProperty('priority') }));
    await user.selectOptions(within(dialog).getByLabelText(fr.projects.status), 'Done');
    await user.click(within(dialog).getByRole('button', { name: fr.projects.save }));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/tasks');
    expect(sent()).toEqual({
      path: 'Projects/Site/Design.md',
      set: { status: 'Done', size: 5, urgent: true, priority: null },
      expect: { status: 'In progress', size: 3, urgent: false, priority: 'high' },
    });
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(refresh).toHaveBeenCalled();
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
    expect(onClose).not.toHaveBeenCalled();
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
    expect(sent()).toEqual({ project: 'Site', title: 'Hero', status: 'In progress', parent: 'Projects/Site/Design.md' });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});
