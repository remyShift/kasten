// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useFolder, type Folder } from './App';
import type { Answer, Kasten } from './kasten';
import type { Listing } from './model';

const listing = (status: string): Listing => ({
  statuses: ['Found', 'Applied'],
  notes: [{ path: 'Jobs/Acme.md', title: 'Acme', properties: { status }, modified: 0 }],
});

/** A port whose `listNotes` answers wait until the test settles them, in any order. */
function slowKasten() {
  const waiting: ((answer: Answer) => void)[] = [];
  const request = () => new Promise<Answer>((resolve) => waiting.push(resolve));
  return { kasten: { init: { locale: 'fr', settings: {} }, request } as unknown as Kasten, waiting };
}

const statusOf = (folder: Folder) => (folder.state === 'read' ? folder.listing.notes[0]?.properties.status : null);

describe('useFolder', () => {
  it('keeps the answer to the latest read, even when an earlier one arrives after it', async () => {
    const { kasten, waiting } = slowKasten();
    const { result } = renderHook(() => useFolder(kasten, { state: 'read', listing: listing('Found') }));
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.reload();
      second = result.current.reload();
    });
    await act(async () => {
      waiting[1]!({ status: 200, body: listing('Applied') });
      await second;
      waiting[0]!({ status: 200, body: listing('Found') });
      await first;
    });
    expect(statusOf(result.current.folder)).toBe('Applied');
  });

  it('keeps the last folder it read when a later read fails, as the pinned tab keeps its page', async () => {
    const { kasten, waiting } = slowKasten();
    const { result } = renderHook(() => useFolder(kasten, { state: 'read', listing: listing('Found') }));
    let read!: Promise<void>;
    act(() => {
      read = result.current.reload();
    });
    await act(async () => {
      waiting[0]!({ status: 503, body: { error: 'Kasten did not answer' } });
      await read;
    });
    expect(statusOf(result.current.folder)).toBe('Found');
  });
});
