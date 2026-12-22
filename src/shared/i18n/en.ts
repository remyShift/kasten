import { archivist } from './en/archivist';
import { capture } from './en/capture';
import { corkboard } from './en/corkboard';
import { desk } from './en/desk';
import { drawer, pinned } from './en/drawer';
import { editor } from './en/editor';
import { note, checkboxes } from './en/note';
import { pluginTab } from './en/plugin-tab';
import { projects } from './en/projects';
import { registers } from './en/registers';
import { search } from './en/search';
import { settings } from './en/settings';
import { shell } from './en/shell';
import { setup, vaultSetup } from './en/vault-setup';
import type { Messages } from './fr';

export const en: Messages = {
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
