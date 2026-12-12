// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { TimelineChart, type ChartBar, type ChartView } from './TimelineChart';

const scrollTo = vi.fn();
beforeEach(() => {
  Element.prototype.scrollTo = scrollTo as unknown as Element['scrollTo'];
});
afterEach(() => {
  cleanup();
  scrollTo.mockReset();
});

/** A task's bar, `span` its offset and its length in days. */
const bar = (title: string, [offset, length]: [number, number], extra: Partial<ChartBar> = {}): ChartBar => ({
  path: `Projects/Site/${title}.md`,
  title,
  status: 'In progress',
  offset,
  length,
  parentTitle: null,
  done: false,
  progress: null,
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
  extra: { opened?: string; unscheduled?: number; farOff?: number; view?: ChartView } = {},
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
    />
  );
}

function show(
  bars: ChartBar[],
  extra: { opened?: string; unscheduled?: number; farOff?: number; view?: ChartView } = {},
) {
  render(chart(bars, extra));
  return screen.getByRole('region', { name: 'Frise du projet Site' });
}

describe('TimelineChart', () => {
  it('draws each task as a link to its panel, its title, status and sub-tasks inside the bar', () => {
    const chart = show([bar('Design', [2, 12], { progress: { done: 1, total: 3 } })]);
    const design = within(chart).getByRole('link', { name: 'Design, du 1 au 2' });
    expect(design.getAttribute('href')).toBe('/projects/Site/timeline?peek=Projects%2FSite%2FDesign.md');
    expect(design.textContent).toContain('Design');
    expect(design.textContent).toContain('In progress');
    expect(design.textContent).toContain('1/3');
    expect(design.style.left).toBe('88px');
    expect((design.querySelector('[data-bar]') as HTMLElement).style.width).toBe('528px');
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
    expect(cells[5].getAttribute('data-weekend')).toBe('true');
    expect(cells[10].getAttribute('aria-current')).toBe('date');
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
    const { rerender } = render(chart([bar('Design', [2, 12])]));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    rerender(chart([bar('Design', [5, 12])], { view: { ...thirtyDays, today: 13 } }));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Mois' }));
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('offers no scale and no way to today when no task has a date, only the undated tasks', () => {
    const chart = show([], { view: { days: 0, today: null, months: [], axis: [] }, unscheduled: 2 });
    expect(within(chart).queryByRole('group', { name: fr.projects.scaleLabel })).toBeNull();
    expect(within(chart).queryByRole('button', { name: fr.projects.todayButton })).toBeNull();
    expect(within(chart).getByText(fr.projects.unscheduledCount(2))).toBeTruthy();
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
