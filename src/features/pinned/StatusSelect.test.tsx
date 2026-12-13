// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StatusSelect } from './StatusSelect';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  refresh.mockReset();
  vi.unstubAllGlobals();
});

const answer = (status: number, body: unknown = {}) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const sent = (call: number) => JSON.parse(String(fetchMock.mock.calls[call]?.[1]?.body));
const COLUMNS = ['Found', 'Applied', 'Interview'];
const COLORS = {
  Found: 'var(--color-drawer-5)',
  Applied: 'var(--color-drawer-2)',
  Interview: 'var(--color-drawer-3)',
  Rejected: 'var(--color-alarm)',
};

function renderSelect(rawStatus: string | number = 'Found') {
  return render(
    <StatusSelect
      path="Jobs/Acme.md"
      title="Acme"
      status={String(rawStatus)}
      rawStatus={rawStatus}
      columns={COLUMNS}
      colors={COLORS}
    />,
  );
}

describe('StatusSelect', () => {
  it('offers the columns and sends a change with the status as the note writes it, then refreshes the page', async () => {
    fetchMock.mockReturnValueOnce(answer(200, { version: 'v2' }));
    renderSelect(2);
    const select = screen.getByRole('combobox', { name: 'Statut de Acme' });
    expect([...select.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
      'Found',
      'Applied',
      'Interview',
      '2',
    ]);
    await userEvent.setup().selectOptions(select, 'Applied');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/tasks');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('PATCH');
    expect(sent(0)).toEqual({ path: 'Jobs/Acme.md', set: { status: 'Applied' }, expect: { status: 2 } });
    expect(refresh).toHaveBeenCalledOnce();
    expect((select as HTMLSelectElement).value).toBe('Applied');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the status found on disk after a conflict, without a refresh that could move the task away from its notice, and expects that one next time', async () => {
    fetchMock.mockReturnValueOnce(answer(409, { properties: { status: 'Rejected', company: 'Acme' } }));
    fetchMock.mockReturnValueOnce(answer(200));
    renderSelect();
    const select = screen.getByRole('combobox', { name: 'Statut de Acme' }) as HTMLSelectElement;
    const user = userEvent.setup();
    await user.selectOptions(select, 'Applied');
    expect(screen.getByRole('alert').textContent).toContain('« Rejected »');
    expect(select.value).toBe('Rejected');
    expect(select.style.getPropertyValue('--status')).toBe('var(--color-alarm)');
    expect(refresh).not.toHaveBeenCalled();

    await user.selectOptions(select, 'Interview');
    expect(sent(1)).toEqual({ path: 'Jobs/Acme.md', set: { status: 'Interview' }, expect: { status: 'Rejected' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is stamped in the colour of the status it shows, the line colour for one without a colour', async () => {
    fetchMock.mockReturnValueOnce(answer(200));
    renderSelect();
    const select = screen.getByRole('combobox', { name: 'Statut de Acme' }) as HTMLSelectElement;
    expect(select.style.getPropertyValue('--status')).toBe('var(--color-drawer-5)');
    await userEvent.setup().selectOptions(select, 'Applied');
    expect(select.style.getPropertyValue('--status')).toBe('var(--color-drawer-2)');
    cleanup();
    renderSelect('constructor');
    expect(screen.getByRole('combobox').style.getPropertyValue('--status')).toBe('var(--color-line)');
  });

  it('says so when the note lost its status meanwhile, and expects none next time', async () => {
    fetchMock.mockReturnValueOnce(answer(409, { properties: { company: 'Acme' } })).mockReturnValueOnce(answer(200));
    renderSelect();
    const user = userEvent.setup();
    const select = screen.getByRole('combobox', { name: 'Statut de Acme' });
    await user.selectOptions(select, 'Applied');
    expect(screen.getByRole('alert').textContent).toBe('Cette fiche n’a plus de statut. Rien n’a été écrasé.');
    await user.selectOptions(select, 'Applied');
    expect(sent(1)).toEqual({ path: 'Jobs/Acme.md', set: { status: 'Applied' }, expect: { status: null } });
  });

  it('puts the status back and says so when the change fails or the note is gone', async () => {
    fetchMock
      .mockReturnValueOnce(answer(500))
      .mockReturnValueOnce(answer(404))
      .mockRejectedValueOnce(new TypeError('offline'));
    renderSelect();
    const select = screen.getByRole('combobox', { name: 'Statut de Acme' }) as HTMLSelectElement;
    const user = userEvent.setup();
    await user.selectOptions(select, 'Applied');
    expect(screen.getByRole('alert').textContent).toBe('Le statut n’a pas pu être changé.');
    expect(select.value).toBe('Found');
    await user.selectOptions(select, 'Applied');
    expect(screen.getByRole('alert').textContent).toBe('Cette fiche n’est plus sur le disque.');
    await user.selectOptions(select, 'Interview');
    expect(screen.getByRole('alert').textContent).toBe('Le statut n’a pas pu être changé.');
    expect(select.value).toBe('Found');
    expect(refresh).not.toHaveBeenCalled();
  });

  describe('after the page refreshes', () => {
    const rerendered = (rerender: (ui: ReactElement) => void, status: string) =>
      rerender(
        <StatusSelect
          path="Jobs/Acme.md"
          title="Acme"
          status={status}
          rawStatus={status}
          columns={COLUMNS}
          colors={COLORS}
        />,
      );

    it('expects the status the refreshed page brings', async () => {
      fetchMock.mockReturnValueOnce(answer(200)).mockReturnValueOnce(answer(200));
      const { rerender } = renderSelect();
      const select = screen.getByRole('combobox', { name: 'Statut de Acme' });
      const user = userEvent.setup();
      await user.selectOptions(select, 'Applied');
      rerendered(rerender, 'Applied');
      await user.selectOptions(select, 'Interview');
      expect(sent(1)).toEqual({ path: 'Jobs/Acme.md', set: { status: 'Interview' }, expect: { status: 'Applied' } });
    });

    it('keeps the status found on disk when the refresh still brings the old one, then follows a newer one', async () => {
      fetchMock.mockReturnValueOnce(answer(409, { properties: { status: 'Rejected' } }));
      const { rerender } = renderSelect();
      const select = screen.getByRole('combobox', { name: 'Statut de Acme' }) as HTMLSelectElement;
      await userEvent.setup().selectOptions(select, 'Applied');
      // The index has not seen the change on disk yet: the page still says Found.
      rerendered(rerender, 'Found');
      expect(select.value).toBe('Rejected');
      expect(screen.getByRole('alert').textContent).toContain('« Rejected »');
      rerendered(rerender, 'Interview');
      expect(select.value).toBe('Interview');
      // The notice named a status the page no longer shows.
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });
});
