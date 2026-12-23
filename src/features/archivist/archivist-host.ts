import type { ComponentType } from 'react';
import type { ArchivistEvent } from '@/archivist/ask';
import type { LinkComponent } from '@/features/shell/link';
import type { Draft } from './draft';

/** What the archivist's page asks of what draws it: Kasten's site, or the Obsidian plugin (ADR 0047). */
export interface ArchivistHost {
  Link: LinkComponent;
  noteHref: (path: string) => string;
  /** Where an answer of the history is read again. */
  answerHref: (id: number) => string;
  /** The text a model wrote: nothing in it may run, nor load anything from outside the vault. */
  AnswerText: ComponentType<AnswerTextProps>;
  /** Ends, or throws, once the signal is aborted. */
  ask: (question: AskedQuestion, signal: AbortSignal) => AsyncIterable<ArchivistEvent>;
  /** Called with the number an answer was kept under, when the page still shows it. */
  onAnswered: (id: number) => void;
  /** Makes a note of a draft, never over another one. */
  file: (draft: Draft) => Promise<Filed>;
}

export interface AskedQuestion {
  question: string;
  mode: string;
}

export interface AnswerTextProps {
  markdown: string;
  /** The path of the note a wikilink opens, or null when there is none. */
  resolveNote: (target: string) => string | null;
}

export type Filed = { ok: true; path: string; href: string } | { ok: false; refused: FilingRefusal };
export type FilingRefusal = 'exists' | 'invalid-title' | 'failed';
