// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { givenHost, otherWindowDocument, shadowContainer } from '@/testing/given-host';
import { renderOnSite } from '@/testing/on-site';
import { TimelineChart, type ChartBar, type ChartView } from './TimelineChart';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }) }));
const scrollTo = vi.fn();
/** Tells the observers that something changed size: jsdom lays nothing out, and has no ResizeObserver. */
let resize = () => {};
beforeEach(() => {
  const watching = new Set<() => void>();
  resize = () => watching.forEach((changed) => changed());
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private changed: () => void) {}
      observe = () => void watching.add(this.changed);
      disconnect = () => void watching.delete(this.changed);
    },
  );
  Element.prototype.scrollTo = scrollTo as unknown as Element['scrollTo'];
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  scrollTo.mockReset();
});

/** Offset and length in days. */
const bar = (title: string, [offset, length]: [number, number], extra: Partial<ChartBar> = {}): ChartBar => ({
  path: `Projects/Site/${title}.md`,
  title,
  status: 'In progress',
  offset,
  length,
  parentTitle: null,
  done: false,
  progress: null,
  color: null,
  href: `/projects/Site/timeline?peek=Projects%2FSite%2F${title}.md`,
  label: `${title}, du 1 au 2`,
  ...extra,
});
const axis = Array.from({ length: 30 }, (_, index) => ({ day: index + 1, weekend: index % 7 >= 5 }));

const thirtyDays: ChartView = {
  days: 30,
  today: 10,
  months: [{ label: 'décembre 2026', offset: 0, length: 30 }],
  axis,
};

function chart(
  bars: ChartBar[],
  extra: { opened?: string; unscheduled?: number; farOff?: number; view?: ChartView; empty?: string | null } = {},
) {
  return (
    <TimelineChart
      label="Frise du projet Site"
      view={extra.view ?? thirtyDays}
      bars={bars}
      unscheduled={Array.from({ length: extra.unscheduled ?? 0 }, (_, index) => ({
        path: `Projects/Site/U${index}.md`,
        title: `Undated ${index}`,
        status: 'To do',
        href: `/projects/Site/timeline?peek=U${index}`,
      }))}
      farOff={Array.from({ length: extra.farOff ?? 0 }, (_, index) => ({
        path: `Projects/Site/F${index}.md`,
        title: `Far ${index}`,
        status: 'To do',
        href: `/projects/Site/timeline?peek=F${index}`,
      }))}
      opened={extra.opened ?? null}
      empty={extra.empty ?? null}
    />
  );
}

function show(
  bars: ChartBar[],
  extra: { opened?: string; unscheduled?: number; farOff?: number; view?: ChartView; empty?: string | null } = {},
) {
  renderOnSite(chart(bars, extra));
  return screen.getByRole('region', { name: 'Frise du projet Site' });
}

/** The scroller as a browser lays it out (jsdom lays nothing out): its content 200px tall, a scrollbar below. */
function laidOut(scroller: HTMLElement): HTMLElement {
  vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 215));
  Object.defineProperty(scroller, 'clientHeight', { value: 200 });
  Object.defineProperty(scroller, 'setPointerCapture', { value: vi.fn() });
  return scroller;
}

describe('TimelineChart', () => {
  it('draws each task as a link to its panel, its title, status and the share of its sub-tasks done inside the bar', () => {
    const chart = show([bar('Design', [2, 12], { progress: { done: 1, total: 3 } })]);
    const design = within(chart).getByRole('link', { name: 'Design, du 1 au 2' });
    expect(design.getAttribute('href')).toBe('/projects/Site/timeline?peek=Projects%2FSite%2FDesign.md');
    expect(design.textContent).toContain('Design');
    expect(design.textContent).toContain('In progress');
    expect(design.textContent).toContain(fr.projects.subtaskShare(33));
    expect(within(design).getByTitle(fr.projects.subtasks(1, 3))).toBeTruthy();
    expect(design.style.left).toBe('88px');
    expect((design.querySelector('[data-bar]') as HTMLElement).style.width).toBe('528px');
  });

  it("puts a bar in its column's colour, its status and its shadow, and leaves a bar of a plain column black", () => {
    const chart = show([
      bar('Coloured', [2, 12], { color: 'var(--color-drawer-3)' }),
      bar('Plain', [2, 12], { status: 'To do' }),
    ]);
    const link = (name: RegExp) => within(chart).getByRole('link', { name });
    const face = (name: RegExp) => link(name).querySelector<HTMLElement>('[data-bar]')!;
    // On the link, so the status beside a bar too short to hold it takes the colour as well.
    expect(link(/^Coloured/).style.getPropertyValue('--status')).toBe('var(--color-drawer-3)');
    expect(face(/^Coloured/).getAttribute('data-shadow')).toBe('status');
    expect(link(/^Plain/).style.getPropertyValue('--status')).toBe('');
    expect(face(/^Plain/).hasAttribute('data-shadow')).toBe(false);
  });

  it('shows the title beside a bar too short to hold it', () => {
    const chart = show([bar('A long task title', [3, 1])]);
    const link = within(chart).getByRole('link', { name: /^A long task title/ });
    expect(link.querySelector('[data-bar]')?.textContent).toBe('');
    expect(link.textContent).toContain('A long task title');
  });

  it('marks the task open in the panel, a done task, and a sub-task with its parent', () => {
    const chart = show([bar('Ship', [0, 4], { done: true }), bar('Copy', [5, 10], { parentTitle: 'Ship' })], {
      opened: 'Projects/Site/Copy.md',
    });
    expect(within(chart).getByRole('link', { name: /^Copy/ }).getAttribute('aria-current')).toBe('true');
    expect(within(chart).getByRole('link', { name: /^Ship/ }).querySelector('[data-done]')).not.toBeNull();
    expect(within(chart).getByRole('link', { name: /^Copy/ }).textContent).toContain('↳');
  });

  it('switches between a week and a month scale, a day narrower in a month', async () => {
    const user = userEvent.setup();
    const chart = show([bar('Design', [2, 12])]);
    const scale = within(chart).getByRole('group', { name: fr.projects.scaleLabel });
    expect(within(scale).getByRole('button', { name: 'Semaine' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(scale).getByRole('button', { name: 'Mois' }));
    expect(within(scale).getByRole('button', { name: 'Mois' }).getAttribute('aria-pressed')).toBe('true');
    const design = within(chart).getByRole('link', { name: /^Design/ });
    expect(design.style.left).toBe('44px');
    expect((design.querySelector('[data-bar]') as HTMLElement).style.width).toBe('264px');
  });

  it('numbers the days, shades the weekends and marks today', () => {
    const chart = show([bar('Design', [2, 12])]);
    const days = within(chart).getByRole('list', { name: fr.projects.timelineDays });
    const cells = within(days).getAllByRole('listitem');
    expect(cells).toHaveLength(30);
    expect(cells[5]?.getAttribute('data-weekend')).toBe('true');
    expect(cells[10]?.getAttribute('aria-current')).toBe('date');
  });

  it('lists the undated tasks behind a button, each a link to its panel, and hides it when there are none', async () => {
    const user = userEvent.setup();
    const chart = show([bar('Design', [2, 12])], { unscheduled: 2 });
    await user.click(within(chart).getByText(fr.projects.unscheduledCount(2)));
    expect(
      within(chart)
        .getByRole('link', { name: /Undated 1/ })
        .getAttribute('href'),
    ).toBe('/projects/Site/timeline?peek=U1');
    cleanup();
    expect(within(show([bar('Design', [2, 12])])).queryByText(fr.projects.unscheduledCount(0))).toBeNull();
  });

  it('brings today back into view', async () => {
    const user = userEvent.setup();
    const chart = show([bar('Design', [2, 12])]);
    scrollTo.mockReset();
    await user.click(within(chart).getByRole('button', { name: fr.projects.todayButton }));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: expect.any(Number) }));
    expect(chart).toBeTruthy();
  });

  it('opens on today and goes back there on a new scale, but stays put when a save moves the first day', async () => {
    const user = userEvent.setup();
    const { rerender } = renderOnSite(chart([bar('Design', [2, 12])]));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    rerender(chart([bar('Design', [5, 12])], { view: { ...thirtyDays, today: 13 } }));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Mois' }));
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('opens on today once it shows, when a panel had taken its place on a narrow page', () => {
    const chart = show([bar('Design', [2, 12])]);
    const scroller = chart.querySelector('[data-scroller]')!;
    scrollTo.mockReset();
    resize();
    expect(scrollTo).not.toHaveBeenCalled();
    Object.defineProperty(scroller, 'clientWidth', { value: 400 });
    resize();
    expect(scrollTo).toHaveBeenCalledWith({ left: 10 * 44 - 400 * 0.3, behavior: 'instant' });
    resize();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('keeps its days, today and scales without a dated task, and says how a task gets on it', () => {
    const chart = show([], { unscheduled: 2, empty: 'Give a task a start.' });
    expect(within(chart).getByRole('group', { name: fr.projects.scaleLabel })).toBeTruthy();
    expect(within(chart).getByRole('listitem', { current: 'date' }).textContent).toBe('11');
    expect(within(chart).getByText(fr.projects.emptyTimeline)).toBeTruthy();
    expect(within(chart).getByText('Give a task a start.')).toBeTruthy();
    expect(within(chart).getByText(fr.projects.unscheduledCount(2))).toBeTruthy();
  });

  it('scrolls along the days when its background is dragged, empty or not, and leaves a drag on a bar alone', () => {
    const chart = show([bar('Design', [2, 12])], { empty: null });
    const scroller = laidOut(chart.querySelector<HTMLElement>('[data-scroller]')!);
    scrollTo.mockReset();
    fireEvent.pointerDown(scroller, { button: 0, clientX: 500, clientY: 150, pointerId: 1 });
    expect(scroller.hasAttribute('data-dragging')).toBe(true);
    fireEvent.pointerMove(scroller, { clientX: 380, pointerId: 1 });
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 120, behavior: 'instant' });
    fireEvent.pointerUp(scroller, { pointerId: 1 });
    expect(scroller.hasAttribute('data-dragging')).toBe(false);
    fireEvent.pointerMove(scroller, { clientX: 100, pointerId: 1 });
    expect(scrollTo).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(within(chart).getByRole('link', { name: 'Design, du 1 au 2' }), { button: 0, clientX: 500 });
    expect(scroller.hasAttribute('data-dragging')).toBe(false);
  });

  it('leaves a press on a bar alone in a window of its own, whose elements are of another kind', () => {
    const elsewhere = otherWindowDocument();
    (elsewhere.defaultView as unknown as typeof globalThis).Element.prototype.scrollTo = vi.fn();
    const container = shadowContainer(elsewhere);
    render(chart([bar('Design', [2, 12])]), { wrapper: givenHost().wrapper, container, baseElement: container });
    const scroller = laidOut(container.querySelector<HTMLElement>('[data-scroller]')!);
    fireEvent.pointerDown(within(container).getByRole('link', { name: /^Design/ }), { button: 0, clientX: 500 });
    expect(scroller.hasAttribute('data-dragging')).toBe(false);
  });

  it('leaves a press on its own scrollbar to the browser, so dragging the thumb is never fought', () => {
    const chart = show([bar('Design', [2, 12])], { empty: null });
    const scroller = laidOut(chart.querySelector<HTMLElement>('[data-scroller]')!);
    // The content ends 200px down; the scrollbar sits under it, inside the element's box.
    fireEvent.pointerDown(scroller, { button: 0, clientX: 500, clientY: 210, pointerId: 1 });
    expect(scroller.hasAttribute('data-dragging')).toBe(false);
    expect(scroller.setPointerCapture).not.toHaveBeenCalled();
  });

  it('lets the pointer through the note of an empty timeline, so it scrolls under it too', () => {
    const chart = show([], { empty: 'Give a task a start.' });
    expect(within(chart).getByText(fr.projects.emptyTimeline).closest('.pointer-events-auto')).toBeNull();
  });

  it('says nothing of an empty timeline once a task is on it', () => {
    const chart = show([bar('Design', [2, 12])]);
    expect(within(chart).queryByText(fr.projects.emptyTimeline)).toBeNull();
  });

  it('lists the tasks dated beyond its reach behind a button of their own, each a link to its panel', async () => {
    const user = userEvent.setup();
    const chart = show([bar('Design', [2, 12])], { farOff: 1 });
    await user.click(within(chart).getByText(fr.projects.farOffCount(1)));
    expect(within(chart).getByRole('link', { name: /Far 0/ }).getAttribute('href')).toBe(
      '/projects/Site/timeline?peek=F0',
    );
    expect(within(chart).queryByText(fr.projects.unscheduledCount(0))).toBeNull();
  });
});
