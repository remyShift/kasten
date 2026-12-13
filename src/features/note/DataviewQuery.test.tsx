import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { en } from '@/shared/i18n/en';
import { fr } from '@/shared/i18n/fr';
import { DataviewQuery } from './DataviewQuery';

const QUERY = 'LIST FROM #projet\nSORT file.mtime DESC';
const OBSIDIAN_HREF = 'obsidian://open?vault=v&file=Sommaire';

describe('DataviewQuery', () => {
  it('says the block is computed in Obsidian, and keeps the query folded', () => {
    const html = renderToStaticMarkup(<DataviewQuery query={QUERY} text={fr.note.dataview} />);
    expect(html).toContain(`aria-label="${fr.note.dataview.label}"`);
    expect(html).toContain(fr.note.dataview.stamp);
    expect(html).toContain('<details');
    expect(html).not.toContain('<details open');
    expect(html).toMatch(/<summary[^>]*>Voir la requête<\/summary>/);
    expect(html).toContain('<code>LIST FROM #projet\nSORT file.mtime DESC</code>');
  });

  it('offers to open the note in Obsidian when it is given the link', () => {
    const html = renderToStaticMarkup(
      <DataviewQuery query={QUERY} text={en.note.dataview} obsidianHref={OBSIDIAN_HREF} />,
    );
    expect(html).toContain(`href="obsidian://open?vault=v&amp;file=Sommaire"`);
    expect(html).toContain(en.note.dataview.openInObsidian);
  });

  it('offers no link when there is no note to open, as in an answer of the archivist', () => {
    const html = renderToStaticMarkup(<DataviewQuery query={QUERY} text={fr.note.dataview} />);
    expect(html).not.toContain('href=');
    expect(html).not.toContain(fr.note.dataview.openInObsidian);
  });
});
