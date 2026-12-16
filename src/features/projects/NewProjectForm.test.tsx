// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { renderOnSite } from '@/testing/on-site';
import { NewProjectForm } from './NewProjectForm';

const push = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push, prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  push.mockReset();
  refresh.mockReset();
});

const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('NewProjectForm', () => {
  it('creates the project and opens its board', async () => {
    fetchMock.mockResolvedValueOnce(
      answer(201, { name: 'Garden', folder: 'Projects/Garden', href: '/projects/Garden' }),
    );
    const user = userEvent.setup();
    renderOnSite(<NewProjectForm />);
    expect((screen.getByRole('button', { name: fr.projects.createProject }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText(fr.projects.projectName), 'Garden{Enter}');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/projects');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ name: 'Garden' });
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/projects/Garden'));
  });

  it.each([
    [409, fr.projects.projectExists],
    [400, fr.projects.invalidProjectName],
    [500, fr.projects.createProjectFailed],
  ])('keeps the name and says why the project was not created (%i)', async (status, message) => {
    fetchMock.mockResolvedValueOnce(answer(status));
    const user = userEvent.setup();
    renderOnSite(<NewProjectForm />);
    await user.type(screen.getByLabelText(fr.projects.projectName), 'Garden{Enter}');
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect((screen.getByLabelText(fr.projects.projectName) as HTMLInputElement).value).toBe('Garden');
    expect(push).not.toHaveBeenCalled();
  });
});
