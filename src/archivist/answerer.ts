import type { ArchivistSettings } from '@/settings/settings';
import { createClaudeAnswerer, type Workplace } from './claude-answerer';
import type { ArchivistContext } from './context';
import { createLocalAnswerer } from './local-answerer';

/** Writes the answer to a question from its context, chunk by chunk. Aborting the signal stops the model and throws. */
export interface Answerer {
  answer(context: ArchivistContext, signal: AbortSignal): AsyncIterable<string>;
}

/** The answerer of a mode, or null for `search` (no model) and for a mode that is not configured. */
export function answererFor(
  mode: string,
  { local, claude, instructions }: ArchivistSettings,
  enter: () => Promise<Workplace>,
): Answerer | null {
  if (mode === 'local' && local) return createLocalAnswerer({ ...local, instructions });
  if (mode === 'claude' && claude) return createClaudeAnswerer({ ...claude, instructions }, enter);
  return null;
}
