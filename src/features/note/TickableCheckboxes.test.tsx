// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { Checkbox, TickableCheckboxes } from './TickableCheckboxes';

const refresh = vi.fn();
const box = (element: HTMLElement) => element as HTMLInputElement;
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

interface Sent {
  url: string;
  tick: { version: string; line: number; checked: boolean };
}

/**
 * The notes API's PATCH, faked: each tick answers with the next of `answers`, an error status or the
 * version written (a new one by default). `hold` keeps answers waiting until released.
 */
function fakeTicks(...answers: (number | string)[]) {
  const sent: Sent[] = [];
  let held: (() => void)[] | null = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, tick: JSON.parse(String(init.body)) as Sent['tick'] });
      if (held) await new Promise<void>((resolve) => held!.push(resolve));
      const answer = answers.shift() ?? `v${sent.length + 1}`;
      return typeof answer === 'string'
        ? Response.json({ version: answer })
        : Response.json({ error: 'no' }, { status: answer });
    }),
  );
  return {
    sent,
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

const page = (boxes: { line: number; checked: boolean; label: string }[], version = 'v1') => (
  <TickableCheckboxes path="Inbox/TODO.md" version={version}>
    {boxes.map((box) => (
      <Checkbox key={box.line} {...box} />
    ))}
  </TickableCheckboxes>
);

beforeEach(() => refresh.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Checkbox', () => {
  it('stays read-only outside a note page (an answer of the archivist, the task panel)', () => {
    render(<Checkbox line={1} checked label="read" />);
    expect(box(screen.getByRole('checkbox', { name: 'read' })).disabled).toBe(true);
    expect(box(screen.getByRole('checkbox', { name: 'read' })).checked).toBe(true);
  });
});

describe('TickableCheckboxes', () => {
  it('sends the line, the state wanted and the version read, shows it ticked, then refreshes the page', async () => {
    const api = fakeTicks();
    api.hold();
    render(page([{ line: 3, checked: false, label: 'buy milk' }]));
    await userEvent.click(screen.getByRole('checkbox', { name: 'buy milk' }));
    expect(box(screen.getByRole('checkbox', { name: 'buy milk' })).checked).toBe(true);
    await api.release();
    expect(api.sent).toEqual([
      { url: '/api/notes?path=Inbox%2FTODO.md', tick: { version: 'v1', line: 3, checked: true } },
    ]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('ticks from the keyboard', async () => {
    const api = fakeTicks();
    render(page([{ line: 1, checked: true, label: 'done' }]));
    screen.getByRole('checkbox', { name: 'done' }).focus();
    await userEvent.keyboard(' ');
    expect(api.sent[0]?.tick).toEqual({ version: 'v1', line: 1, checked: false });
  });

  it('sends each tick with the version the previous one returned', async () => {
    const api = fakeTicks();
    render(
      page([
        { line: 1, checked: false, label: 'one' },
        { line: 2, checked: false, label: 'two' },
      ]),
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'two' }));
    expect(api.sent.map((sent) => sent.tick.version)).toEqual(['v1', 'v2']);
  });

  it('ignores a tick while another one is under way, without taking the focus away', async () => {
    const api = fakeTicks();
    api.hold();
    render(
      page([
        { line: 1, checked: false, label: 'one' },
        { line: 2, checked: false, label: 'two' },
      ]),
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'two' }));
    expect(box(screen.getByRole('checkbox', { name: 'two' })).checked).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'two' }));
    await api.release();
    expect(api.sent).toHaveLength(1);
  });

  it('takes the version of a refreshed page, as when the note changed in Obsidian', async () => {
    const api = fakeTicks();
    const { rerender } = render(page([{ line: 1, checked: false, label: 'one' }]));
    rerender(page([{ line: 1, checked: false, label: 'one' }], 'from-obsidian'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    expect(api.sent[0]?.tick.version).toBe('from-obsidian');
  });

  it('keeps its own last version when an older refresh of its own arrives late', async () => {
    const api = fakeTicks();
    const { rerender } = render(
      page([
        { line: 1, checked: false, label: 'one' },
        { line: 2, checked: false, label: 'two' },
      ]),
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'two' }));
    rerender(
      page(
        [
          { line: 1, checked: true, label: 'one' },
          { line: 2, checked: false, label: 'two' },
        ],
        'v2',
      ),
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    expect(api.sent.map((sent) => sent.tick.version)).toEqual(['v1', 'v2', 'v3']);
  });

  it('puts the box back and says the note changed, with a way to reload it, on a conflict', async () => {
    fakeTicks(409);
    render(page([{ line: 1, checked: false, label: 'one' }]));
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    expect(box(screen.getByRole('checkbox', { name: 'one' })).checked).toBe(false);
    expect(screen.getByRole('alert').textContent).toContain(fr.checkboxes.conflict);
    expect(refresh).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: fr.checkboxes.reload }));
    expect(refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says so when the note was deleted, or when the tick failed', async () => {
    fakeTicks(404, 422);
    render(page([{ line: 1, checked: false, label: 'one' }]));
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    expect(screen.getByRole('alert').textContent).toContain(fr.checkboxes.deleted);
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    expect(screen.getByRole('alert').textContent).toContain(fr.checkboxes.failed);
    expect(box(screen.getByRole('checkbox', { name: 'one' })).checked).toBe(false);
  });

  it('says the tick failed when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    render(page([{ line: 1, checked: false, label: 'one' }]));
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    expect(screen.getByRole('alert').textContent).toContain(fr.checkboxes.failed);
  });

  it('shows the state on disk once the page refreshed, even when the disk goes back to the state it was ticked from', async () => {
    const api = fakeTicks();
    const { rerender } = render(page([{ line: 1, checked: false, label: 'one' }]));
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    rerender(page([{ line: 1, checked: true, label: 'one' }], 'v2'));
    // Unticked in Obsidian, then the page reloaded.
    rerender(page([{ line: 1, checked: false, label: 'one' }], 'from-obsidian'));
    expect(box(screen.getByRole('checkbox', { name: 'one' })).checked).toBe(false);
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    expect(api.sent[1]?.tick).toEqual({ version: 'from-obsidian', line: 1, checked: true });
  });

  it('takes the Version a reload brings, even one this page wrote before', async () => {
    const api = fakeTicks('v2', 'v1', 409);
    const unticked = [
      { line: 1, checked: false, label: 'one' },
      { line: 2, checked: false, label: 'two' },
    ];
    const ticked = [{ ...unticked[0]!, checked: true }, unticked[1]!];
    const { rerender } = render(page(unticked, 'v1'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    rerender(page(ticked, 'v2'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'one' }));
    rerender(page(unticked, 'v1'));
    // Ticked again in Obsidian: the disk holds the bytes of v2 once more.
    await userEvent.click(screen.getByRole('checkbox', { name: 'two' }));
    await userEvent.click(screen.getByRole('button', { name: fr.checkboxes.reload }));
    rerender(page(ticked, 'v2'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'two' }));
    expect(api.sent.map((sent) => sent.tick.version)).toEqual(['v1', 'v2', 'v1', 'v2']);
  });

  it("takes the page's Version after a reload, even when the reload brings the one the page already shows", async () => {
    const api = fakeTicks('v2', 'v3', 409);
    const three = [1, 2, 3].map((line) => ({ line, checked: false, label: `box ${line}` }));
    const { rerender } = render(page(three, 'v1'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'box 1' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'box 2' }));
    // The refresh of the first tick lands late, and the disk goes back to those bytes in Obsidian.
    rerender(page(three, 'v2'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'box 3' }));
    await userEvent.click(screen.getByRole('button', { name: fr.checkboxes.reload }));
    rerender(page(three, 'v2'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'box 3' }));
    expect(api.sent.map((sent) => sent.tick.version)).toEqual(['v1', 'v2', 'v3', 'v2']);
  });
});
