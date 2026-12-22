import type * as french from '../fr/note';
import { number, plural } from './numbers';

export const note: typeof french.note = {
  pathLabel: 'Card path',
  meta: (words: number, date: string) => `${number(words)} ${plural(words, 'word', 'words')} · edited ${date}`,
  openInObsidian: 'Open in Obsidian ↗',
  backlinks: (count: number) =>
    count === 0 ? 'BACKLINKS' : `BACKLINKS · ${count} ${plural(count, 'card cites', 'cards cite')} this one`,
  noBacklinks: 'Nobody cites this card. Not yet.',
  outgoing: 'THIS CARD POINTS TO',
  unresolved: 'LINKS TO MISSING CARDS',
  missingLink: "This card doesn't exist (yet)",
  neighbours: 'UNLINKED NEIGHBORS',
  neighboursHint: 'They talk about the same thing, but no link ties them together.',
  neighboursLoading: 'Rummaging…',
  noNeighbours: 'No neighbors found.',
  notFound: "This card isn't in the drawer.",
  seeOnCorkboard: 'See it on the corkboard',
  dataview: {
    label: 'Dataview query',
    stamp: 'DATAVIEW',
    explain:
      'Obsidian’s Dataview plugin works this block out. The drawer reads your cards but doesn’t run their queries: the answer lives on the Obsidian side.',
    showQuery: 'Peek at the query',
    openInObsidian: 'Open in Obsidian ↗',
  },
};

export const checkboxes: typeof french.checkboxes = {
  conflict: 'This card changed on disk since you opened it. Nothing got ticked: reload it, then try again.',
  deleted: 'This card was deleted from disk. Nothing got ticked.',
  failed: "This box can't be ticked from here. Nothing was written: open the card in Obsidian.",
  reload: 'Reload',
};
