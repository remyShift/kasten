import type { ArchivistSettings } from '@/settings/settings';
import { createClaudeAnswerer, type Workplace } from './claude-answerer';
import type { ArchivistContext } from './context';
import { createLocalAnswerer } from './local-answerer';

export interface Answerer {
  answer(context: ArchivistContext, signal: AbortSignal): AsyncIterable<string>;
}

export function answererFor(
  mode: string,
  { local, claude, instructions }: ArchivistSettings,
  enter: () => Promise<Workplace>,
): Answerer | null {
  if (mode === 'local' && local) return createLocalAnswerer({ ...local, instructions });
  if (mode === 'claude' && claude) return createClaudeAnswerer({ ...claude, instructions }, enter);
  return null;
}
