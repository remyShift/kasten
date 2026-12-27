import type { ComponentType } from 'react';
import type { ArchivistEvent } from '@/archivist/ask';
import type { LinkComponent } from '@/features/shell/link';
import type { Draft } from './draft';

export interface ArchivistHost {
  Link: LinkComponent;
  noteHref: (path: string) => string;
  answerHref: (id: number) => string;
  /** The text a model wrote: nothing in it may run, nor load anything from outside the vault. */
  AnswerText: ComponentType<AnswerTextProps>;
  ask: (question: AskedQuestion, signal: AbortSignal) => AsyncIterable<ArchivistEvent>;
  onAnswered: (id: number) => void;
  file: (draft: Draft) => Promise<Filed>;
}

export interface AskedQuestion {
  question: string;
  mode: string;
}

export interface AnswerTextProps {
  markdown: string;
  resolveNote: (target: string) => string | null;
}

export type Filed = { ok: true; path: string; href: string } | { ok: false; refused: FilingRefusal };
export type FilingRefusal = 'exists' | 'invalid-title' | 'failed';
