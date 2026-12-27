import { useSyncExternalStore } from 'react';

export function useSearchParams(): URLSearchParams {
  return new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search));
}

const readers = new Set<() => void>();

function subscribe(reader: () => void) {
  if (readers.size === 0) tellReadersOfReplaceState();
  readers.add(reader);
  return () => {
    readers.delete(reader);
    if (readers.size === 0) Reflect.deleteProperty(window.history, 'replaceState');
  };
}

function tellReadersOfReplaceState() {
  window.history.replaceState = (...args) => {
    History.prototype.replaceState.apply(window.history, args);
    for (const read of readers) read();
  };
}
