import { useSyncExternalStore } from 'react';

/**
 * For a mock of `next/navigation`: the address's search params, read again after each
 * `history.replaceState`, as Next's router does with the calls a page makes.
 */
export function useSearchParams(): URLSearchParams {
  return new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search));
}

const readers = new Set<() => void>();

function subscribe(reader: () => void) {
  if (readers.size === 0) tellReadersOfReplaceState();
  readers.add(reader);
  return () => {
    readers.delete(reader);
    // The own property goes, and the prototype's `replaceState` shows again.
    if (readers.size === 0) Reflect.deleteProperty(window.history, 'replaceState');
  };
}

function tellReadersOfReplaceState() {
  window.history.replaceState = (...args) => {
    History.prototype.replaceState.apply(window.history, args);
    for (const read of readers) read();
  };
}
