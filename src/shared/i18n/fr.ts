import { archivist } from './fr/archivist';
import { capture } from './fr/capture';
import { corkboard } from './fr/corkboard';
import { desk } from './fr/desk';
import { drawer, pinned } from './fr/drawer';
import { editor } from './fr/editor';
import { note, checkboxes } from './fr/note';
import { pluginTab } from './fr/plugin-tab';
import { projects } from './fr/projects';
import { registers } from './fr/registers';
import { search } from './fr/search';
import { settings } from './fr/settings';
import { shell } from './fr/shell';
import { setup, vaultSetup } from './fr/vault-setup';

/** Every text of the site, by page (ADR 0008). */
export const fr = {
  ...shell,
  desk,
  projects,
  corkboard,
  note,
  checkboxes,
  editor,
  drawer,
  pinned,
  registers,
  archivist,
  capture,
  search,
  settings,
  pluginTab,
  setup,
  vaultSetup,
};

export type Messages = typeof fr;
