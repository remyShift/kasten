import type { corkboard as french } from '../fr/corkboard';
import { plural } from './numbers';

export const corkboard: typeof french = {
  centre: 'PINNED IN THE MIDDLE',
  openNote: 'Open the card →',
  modeLabel: 'Follow the strings',
  mode: { links: 'By links', folders: 'By folders' },
  reachLabel: 'Reach',
  reach: {
    links: (depth: number) =>
      (({ 1: 'Direct links', 2: 'Links of links' }) as Record<number, string>)[depth] ?? `Up to ${depth} links away`,
    folder: (folder: string) => `The ${folder} folder`,
    vault: 'The whole vault',
  },
  wider: 'Wider',
  narrower: 'Closer',
  wholeVault: 'Whole vault',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'See the whole board',
  keys: 'Arrows: slide the board. + and −: zoom in and out. 0: see the whole board.',
  hidden: (count: number) => `+ ${count} more ${plural(count, 'card', 'cards')}, left in the drawer for lack of room.`,
  hint: 'Click: center on the card. Double-click: open it. Drag the cork: wander around. Wheel: zoom.',
  legend: 'DRAWERS',
  noDrawer: 'no drawer',
  board: (title: string) => `Corkboard centered on ${title}`,
  card: (title: string, backlinks: number) => `${title}, ${backlinks} ${plural(backlinks, 'backlink', 'backlinks')}`,
  citations: (count: number) => `${count} ${plural(count, 'backlink', 'backlinks')}`,
  alone: 'No link leaves this card, none comes in. Nothing to pin around it, for now.',
  emptyVault: 'No card points to another: the corkboard is waiting for its first link.',
};
