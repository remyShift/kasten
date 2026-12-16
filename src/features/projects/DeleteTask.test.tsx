// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { renderOnSite } from '@/testing/on-site';
import { DeleteTask } from './DeleteTask';

const refresh = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push, prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();
const confirm = vi.fn<(question: string) => boolean>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('confirm', confirm);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  confirm.mockReset();
  refresh.mockReset();
  push.mockReset();
});

const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function show(trash: 'system' | 'local' | 'none' = 'system') {
  renderOnSite(<DeleteTask path="Projects/Site/Draft.md" title="Draft" place={{ project: 'Site', view: 'board' }} />, {
    deletion: { version: 'v1', trash },
  });
  return { user: userEvent.setup(), button: screen.getByRole('button', { name: fr.projects.deleteTask }) };
}

describe('DeleteTask', () => {
  it('asks first, naming the task and where it goes, then deletes it from the version read and closes the panel', async () => {
    confirm.mockReturnValue(true);
    fetchMock.mockResolvedValueOnce(answer(200));
    const { user, button } = show('local');
    await user.click(button);
    expect(confirm).toHaveBeenCalledWith(fr.projects.deleteConfirm.local('Draft'));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect([url, init?.method]).toEqual(['/api/tasks', 'DELETE']);
    expect(JSON.parse(String(init?.body))).toEqual({ path: 'Projects/Site/Draft.md', version: 'v1', trash: 'local' });
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/projects/Site', { scroll: false }));
  });

  it('says a deletion is for good when Obsidian keeps no trash, and does nothing when the answer is no', async () => {
    confirm.mockReturnValue(false);
    const { user, button } = show('none');
    await user.click(button);
    expect(confirm).toHaveBeenCalledWith(fr.projects.deleteConfirm.none('Draft'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says why a deletion was refused: sub-tasks left, a change made meanwhile, another trash setting, the task gone', async () => {
    confirm.mockReturnValue(true);
    const { user, button } = show();
    fetchMock.mockResolvedValueOnce(answer(409, { code: 'has-subtasks' }));
    await user.click(button);
    expect((await screen.findByRole('alert')).textContent).toBe(fr.projects.deleteHasSubtasks);
    fetchMock.mockResolvedValueOnce(answer(409, {}));
    await user.click(button);
    await vi.waitFor(() => expect(screen.getByRole('alert').textContent).toBe(fr.projects.deleteConflict));
    expect(refresh).toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(answer(409, { code: 'trash-changed' }));
    await user.click(button);
    await vi.waitFor(() => expect(screen.getByRole('alert').textContent).toBe(fr.projects.deleteTrashChanged));
    fetchMock.mockResolvedValueOnce(answer(404));
    await user.click(button);
    await vi.waitFor(() => expect(screen.getByRole('alert').textContent).toBe(fr.projects.taskGone));
    expect(push).not.toHaveBeenCalled();
  });
});
