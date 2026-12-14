// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { statusColorToken } from '@/shared/ui/status-colors';
import { Board, type BoardColumn } from './Board';
import type { CardView } from './projects-data';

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
const card = (title: string, status: string, extra: Partial<CardView> = {}): CardView => ({
  path: `Projects/Site/${title}.md`,
  title,
  href: `/notes/Projects/Site/${title}`,
  status,
  rawStatus: status,
  properties: { status },
  parent: null,
  subtasks: null,
  ...extra,
});
const columns = (): BoardColumn[] => [
  {
    name: 'To do',
    cards: [
      card('Docs', 'To do', {
        rawStatus: ' To do ',
        parent: { path: 'Projects/Site/Ship.md', title: 'Ship' },
        properties: { status: ' To do ', priority: 'high' },
      }),
    ],
  },
  { name: 'In progress', cards: [card('Ship', 'In progress', { subtasks: { done: 1, total: 2 } })] },
  { name: 'Done', cards: [] },
];

const column = (name: string) => screen.getByRole('region', { name: new RegExp(`^${name},`) });
const titlesIn = (name: string) =>
  within(column(name))
    .queryAllByRole('article')
    .map((article) => article.getAttribute('aria-label'));

function drag(title: string, to: string) {
  fireEvent.dragStart(screen.getByRole('article', { name: title }));
  fireEvent.dragOver(column(to));
  fireEvent.drop(column(to));
}

describe('Board', () => {
  it('shows a column per status, a sub-task with its parent and a parent with its progress', () => {
    render(<Board project="Site" columns={columns()} />);
    expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual([
      'To do, 1 carte',
      'In progress, 1 carte',
      'Done, 0 carte',
    ]);
    const docs = within(screen.getByRole('article', { name: 'Docs' }));
    expect(docs.getByText('↳ /Ship').getAttribute('aria-hidden')).toBe('true');
    expect(docs.getByText('sous-tâche de Ship').className).toContain('sr-only');
    expect(docs.getByText('high')).toBeTruthy();
    expect(within(screen.getByRole('article', { name: 'Ship' })).getByText(fr.projects.subtasks(1, 2))).toBeTruthy();
  });

  it('edges a column with the colour the project picks for it, and leaves the others kraft', () => {
    render(<Board project="Site" columns={columns()} colors={{ Done: 'green' }} />);
    expect(column('Done').getAttribute('data-color')).toBe('green');
    expect(column('Done').style.getPropertyValue('--status')).toBe(statusColorToken('green'));
    expect(column('To do').hasAttribute('data-color')).toBe(false);
    expect(column('To do').style.getPropertyValue('--status')).toBe('');
  });

  it("casts each card's shadow in its column's colour, and the design system's own shadow without one", () => {
    render(<Board project="Site" columns={columns()} colors={{ 'In progress': 'blue' }} />);
    const coloured = within(column('In progress')).getByRole('article');
    const plain = within(column('To do')).getByRole('article');
    expect(coloured.getAttribute('data-shadow')).toBe('column');
    expect(coloured.className).toContain('[--press-shadow:var(--status)]');
    expect(plain.hasAttribute('data-shadow')).toBe(false);
    expect(plain.className).not.toContain('--status');
  });

  it('moves a dropped card at once, sends the status it had as written, then reloads the board', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2' }));
    render(<Board project="Site" columns={columns()} />);
    drag('Docs', 'Done');
    expect(titlesIn('Done')).toEqual(['Docs']);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/tasks');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({
      path: 'Projects/Site/Docs.md',
      set: { status: 'Done' },
      expect: { status: ' To do ' },
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('holds a moved card until the reloaded board brings its new status, so a second move sends that status', async () => {
    fetchMock.mockResolvedValue(answer(200, { version: 'v2' }));
    const { rerender } = render(<Board project="Site" columns={columns()} />);
    drag('Docs', 'In progress');
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    drag('Docs', 'Done');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const moved = columns();
    moved[1]!.cards.push({ ...moved[0]!.cards.pop()!, status: 'In progress', rawStatus: 'In progress' });
    rerender(<Board project="Site" columns={moved} />);
    drag('Docs', 'Done');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      path: 'Projects/Site/Docs.md',
      set: { status: 'Done' },
      expect: { status: 'In progress' },
    });
  });

  it('places a moved card where the reloaded board will, by title whatever its case', () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => {}));
    render(
      <Board
        project="Site"
        columns={[
          { name: 'To do', cards: [card('Mid', 'To do'), card('Zeta', 'To do')] },
          { name: 'Done', cards: [card('alpha', 'Done'), card('Omega', 'Done')] },
        ]}
      />,
    );
    drag('Zeta', 'Done');
    drag('Mid', 'Done');
    expect(titlesIn('Done')).toEqual(['alpha', 'Mid', 'Omega', 'Zeta']);
  });

  it('puts the card back, says why and reloads when the task changed in Obsidian meanwhile', async () => {
    fetchMock.mockResolvedValueOnce(answer(409, { properties: { status: 'Blocked' } }));
    render(<Board project="Site" columns={columns()} />);
    drag('Docs', 'Done');
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', fr.projects.moveConflict);
    expect(titlesIn('To do')).toEqual(['Docs']);
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    [404, fr.projects.taskGone],
    [422, fr.projects.unreadable],
    [500, fr.projects.moveFailed],
  ])('says why a move was refused (%i)', async (status, message) => {
    fetchMock.mockResolvedValueOnce(answer(status));
    render(<Board project="Site" columns={columns()} />);
    drag('Ship', 'Done');
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', message);
    expect(titlesIn('In progress')).toEqual(['Ship']);
  });

  it('does nothing when a card is dropped back in its own column', () => {
    render(<Board project="Site" columns={columns()} />);
    drag('Docs', 'To do');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates a task in the column it was asked from', async () => {
    fetchMock.mockResolvedValueOnce(
      answer(201, { path: 'Projects/Site/Deploy.md', href: '/notes/Projects/Site/Deploy' }),
    );
    const user = userEvent.setup();
    render(<Board project="Site" columns={columns()} />);
    await user.click(within(column('Done')).getByRole('button', { name: fr.projects.addTask }));
    await user.type(within(column('Done')).getByLabelText(fr.projects.newTaskIn('Done')), 'Deploy{Enter}');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      project: 'Site',
      title: 'Deploy',
      status: 'Done',
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(within(column('Done')).queryByLabelText(fr.projects.newTaskIn('Done'))).toBeNull();
  });

  it.each([
    [409, fr.projects.taskExists],
    [400, fr.projects.invalidTaskTitle],
    [422, fr.projects.templateBroken],
    [500, fr.projects.createTaskFailed],
  ])('keeps the title and says why a task was not created (%i)', async (status, message) => {
    fetchMock.mockResolvedValueOnce(answer(status));
    const user = userEvent.setup();
    render(<Board project="Site" columns={columns()} />);
    await user.click(within(column('To do')).getByRole('button', { name: fr.projects.addTask }));
    const field = within(column('To do')).getByLabelText(fr.projects.newTaskIn('To do'));
    await user.type(field, 'Docs{Enter}');
    expect(await within(column('To do')).findByRole('alert')).toHaveProperty('textContent', message);
    expect(field).toHaveProperty('value', 'Docs');
  });

  it('links each task to the board with that task open in its panel, and marks the one open', () => {
    render(<Board project="Site" columns={columns()} opened="Projects/Site/Ship.md" />);
    const link = screen.getByRole('link', { name: fr.projects.details('Ship') });
    expect(link.getAttribute('href')).toBe('/projects/Site?peek=Projects%2FSite%2FShip.md');
    expect(screen.getByRole('article', { name: 'Ship' }).getAttribute('aria-current')).toBe('true');
  });

  it('keeps a move still under way when the board comes back without it, as when a card opens in the panel', () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => {}));
    const { rerender } = render(<Board project="Site" columns={columns()} />);
    drag('Docs', 'Done');
    rerender(<Board project="Site" columns={columns()} />);
    expect(titlesIn('Done')).toEqual(['Docs']);
    drag('Docs', 'In progress');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('lets go of a written move once the board comes back, whatever status it brings', async () => {
    fetchMock.mockResolvedValue(answer(200, { version: 'v2' }));
    const { rerender } = render(<Board project="Site" columns={columns()} />);
    drag('Docs', 'Done');
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    rerender(<Board project="Site" columns={columns()} />);
    expect(titlesIn('To do')).toEqual(['Docs']);
    drag('Docs', 'Done');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
