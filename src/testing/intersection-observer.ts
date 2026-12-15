import { vi } from 'vitest';

/** jsdom lays nothing out, so it has no `IntersectionObserver`: this one never sees anything move. */
export function stubIntersectionObserver() {
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(function () {
      return { observe: vi.fn(), disconnect: vi.fn() };
    }),
  );
}
