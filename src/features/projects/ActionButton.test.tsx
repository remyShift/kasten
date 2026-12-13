// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionButton } from './ActionButton';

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

describe('ActionButton', () => {
  it('posts its request and reloads the page once it was done', async () => {
    fetchMock.mockResolvedValueOnce(answer(201));
    render(
      <ActionButton
        url="/api/projects/obsidian-view"
        body={{ project: 'Site' }}
        label="Create"
        conflict="Exists"
        failed="Failed"
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Create' }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/projects/obsidian-view');
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ project: 'Site' });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it.each([
    [409, 'Exists'],
    [500, 'Failed'],
  ])('says why it was refused (%i)', async (status, message) => {
    fetchMock.mockResolvedValueOnce(answer(status));
    render(<ActionButton url="/api/x" body={{}} label="Create" conflict="Exists" failed="Failed" />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Create' }));
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(refresh).not.toHaveBeenCalled();
  });
});
