import type * as french from '../fr/drawer';
import { plural } from './numbers';

export const drawer: typeof french.drawer = {
  drawersLabel: 'Drawers',
  pathLabel: 'Card path',
  root: 'The whole vault',
  subfolders: 'SUBFOLDERS',
  notes: (count: number) => `${count} ${plural(count, 'card', 'cards')}`,
  empty: 'No card right in here.',
  notFound: "This folder isn't in the drawer.",
};

export const pinned: typeof french.pinned = {
  folder: (folder: string) => `FOLDER · ${folder}`,
  empty: (folder: string) => `The folder ${folder} holds no note yet.`,
};
