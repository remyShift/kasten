// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { renderOnSite } from '@/testing/on-site';
import { NewTaskForm } from './NewTaskForm';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
});

const answer = (status: number) => new Response('{}', { status, headers: { 'content-type': 'application/json' } });

describe('NewTaskForm', () => {
  it('opens on demand, sends the status and the parent it was given, then closes and reloads', async () => {
    fetchMock.mockResolvedValueOnce(answer(201));
    const user = userEvent.setup();
    renderOnSite(
      <NewTaskForm
        project="Site"
        status="Doing"
        parent="Projects/Site/Ship.md"
        openLabel="+ sub"
        fieldLabel="Sub title"
      />,
    );
    expect(screen.queryByLabelText('Sub title')).toBeNull();
    await user.click(screen.getByRole('button', { name: '+ sub' }));
    expect((screen.getByRole('button', { name: fr.projects.add }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText('Sub title'), 'Hero{Enter}');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      project: 'Site',
      title: 'Hero',
      status: 'Doing',
      parent: 'Projects/Site/Ship.md',
    });
    await vi.waitFor(() => expect(screen.queryByLabelText('Sub title')).toBeNull());
    expect(refresh).toHaveBeenCalled();
  });

  it('forgets what was typed when cancelled, and sends nothing', async () => {
    const user = userEvent.setup();
    renderOnSite(<NewTaskForm project="Site" status="Doing" openLabel="+ task" fieldLabel="Title" />);
    await user.click(screen.getByRole('button', { name: '+ task' }));
    await user.type(screen.getByLabelText('Title'), 'Draft');
    await user.click(screen.getByRole('button', { name: fr.projects.cancel }));
    await user.click(screen.getByRole('button', { name: '+ task' }));
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
