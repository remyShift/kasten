import type { Source } from '@/archivist/sources';
import { MAX_TITLE_LENGTH } from '@/shared/limits';

export interface Draft {
  title: string;
  body: string;
}

/** The Draft proposed for an answer: the answer itself, with the notes it came from as wikilinks. */
export function draftFrom(question: string, answer: string, sources: Source[]): Draft {
  const cited = sources.filter((s) => s.cited);
  const listed = cited.length > 0 ? cited : sources;
  const shared = (title: string) => sources.filter((s) => s.title.toLowerCase() === title.toLowerCase()).length > 1;
  const link = (s: Source) => (shared(s.title) ? `[[${s.path.replace(/\.md$/, '')}|${s.title}]]` : `[[${s.title}]]`);
  const parts = [
    answer.trim(),
    listed.length > 0 ? `## Sources\n\n${listed.map((s) => `- ${link(s)}`).join('\n')}` : '',
  ].filter(Boolean);
  return {
    // `maxLength` stops typing, not a value set here: the title must still be one `/api/drafts` accepts.
    title: question
      .trim()
      .replace(/[?!.]+$/, '')
      .trim()
      .slice(0, MAX_TITLE_LENGTH),
    body: `${parts.join('\n\n')}\n`,
  };
}
