import { useEffect, useRef, useState } from 'react';
import type { ArchivistEvent } from '@/archivist/ask';
import type { Source } from '@/archivist/sources';
import type { ArchivistHost, AskedQuestion } from './archivist-host';

export type Status = 'idle' | 'searching' | 'writing' | 'done' | 'error' | 'stopped';

/** The question on the page and how far its answer is. */
export interface Asking extends AskedQuestion {
  status: Status;
  answer: string;
  sources: Source[];
  /** The path of the note each wikilink of the answer opens, by its target in lower case: known once it is done. */
  links: Record<string, string>;
  error: string;
}

export interface Answered extends AskedQuestion {
  id: number;
}

export const NOT_ASKED: Asking = {
  question: '',
  mode: '',
  status: 'idle',
  answer: '',
  sources: [],
  links: {},
  error: '',
};

/** Asks the host one question at a time: a new one takes the place of the one still running. */
export function useAsking(host: Pick<ArchivistHost, 'ask' | 'onAnswered'>, first: Asking) {
  const [asking, setAsking] = useState(first);
  const [answeredHere, setAnsweredHere] = useState<Answered[]>([]);
  const running = useRef<AbortController | null>(null);
  // Once the page is left, the answer still being written is kept in the history, and nothing more.
  useEffect(() => () => void (running.current = null), []);

  function keep(answered: Answered) {
    setAnsweredHere((others) => [answered, ...others]);
    host.onAnswered(answered.id);
  }

  async function ask(asked: AskedQuestion) {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const update = (change: (now: Asking) => Asking) => running.current === controller && setAsking(change);
    const take = (event: ArchivistEvent) => {
      update((now) => afterEvent(now, event));
      if (event.type === 'done' && running.current === controller) keep({ id: event.historyId, ...asked });
    };
    setAsking({ ...NOT_ASKED, ...asked, status: 'searching' });
    try {
      for await (const event of host.ask(asked, controller.signal)) take(event);
      if (controller.signal.aborted) update(stopped);
    } catch (error) {
      update((now) => (controller.signal.aborted ? stopped(now) : failed(now, error)));
    }
  }

  return { asking, answeredHere, ask, stop: () => running.current?.abort() };
}

function afterEvent(now: Asking, event: ArchivistEvent): Asking {
  if (event.type === 'sources') return { ...now, status: 'writing', sources: event.sources };
  if (event.type === 'text') return { ...now, answer: now.answer + event.text };
  if (event.type === 'done') return { ...now, status: 'done', sources: event.sources, links: event.links };
  return failed(now, event.message);
}

const stopped = (now: Asking): Asking => ({ ...now, status: 'stopped' });
const failed = (now: Asking, error: unknown): Asking => ({
  ...now,
  status: 'error',
  error: error instanceof Error ? error.message : String(error),
});
