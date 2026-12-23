// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { startTransition, Suspense, use, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectsHost, type ProjectActions } from './projects-host';
import { SiteProjectsHost } from './SiteProjectsHost';

const router = vi.hoisted(() => ({ refresh: vi.fn<() => void>(), push: vi.fn(), prefetch: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

beforeEach(() => vi.stubGlobal('fetch', vi.fn<typeof fetch>()));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

/** A page Next draws again when asked to: it keeps the one on screen until the new one has come, as its router does. */
function ReloadingPage({ children }: { children: (status: string) => React.ReactNode }) {
  const [page, setPage] = useState<string | Promise<string>>('To do');
  useEffect(() => {
    router.refresh.mockImplementation(() => {
      const next = new Promise<string>((resolve) => (arrive = resolve));
      startTransition(() => setPage(next));
    });
  }, []);
  return children(typeof page === 'string' ? page : use(page));
}
let arrive: (status: string) => void;

const ISO = { format: 'YYYY-MM-DD', locale: 'en' };

function Status({ status }: { status: string }) {
  const host = useProjectsHost();
  useEffect(() => void ({ actions } = host), [host]);
  return <p role="status">{status}</p>;
}
let actions: ProjectActions;

async function showPage() {
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <ReloadingPage>
          {(status) => (
            <SiteProjectsHost vaultName="Vault" dateNotation={ISO}>
              <Status status={status} />
            </SiteProjectsHost>
          )}
        </ReloadingPage>
      </Suspense>,
    );
  });
}

const shown = () => screen.getByRole('status').textContent;
const moved = { path: 'Projects/Site/Docs.md', from: 'To do', to: 'Done' };

describe("the site's actions", () => {
  it.each([
    ['done', answer(200), { ok: true }],
    ['refused as the task changed meanwhile', answer(409), { ok: false, refused: 'conflict' }],
    ['refused as the task is gone', answer(404), { ok: false, refused: 'gone' }],
  ])('answer once the page drawn again is on screen: %s', async (_case, response, outcome) => {
    vi.mocked(fetch).mockResolvedValueOnce(response);
    await showPage();
    const answered = vi.fn(() => shown());
    let move: Promise<unknown>;
    await act(async () => {
      move = actions.moveTask(moved);
      void move.then(answered);
    });
    expect(shown()).toBe('To do');
    expect(answered).not.toHaveBeenCalled();
    await act(async () => arrive('Done'));
    expect(answered).toHaveReturnedWith('Done');
    expect(await move!).toEqual(outcome);
  });

  it('answer at once when nothing changed, the server out of reach included', async () => {
    await showPage();
    vi.mocked(fetch).mockResolvedValueOnce(answer(422));
    expect(await actions.moveTask(moved)).toEqual({ ok: false, refused: 'unreadable' });
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('fetch failed'));
    expect(await actions.moveTask(moved)).toEqual({ ok: false, refused: 'failed' });
  });

  it('offer no deletion on a page that gives none', async () => {
    await showPage();
    expect(actions.deleteTask).toBeNull();
  });
});
