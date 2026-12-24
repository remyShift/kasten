import { archivist as englishArchivist } from './en/archivist';
import { capture as englishCapture } from './en/capture';
import { corkboard as englishCorkboard } from './en/corkboard';
import { desk as englishDesk } from './en/desk';
import { drawer as englishDrawer, pinned as englishPinned } from './en/drawer';
import { projects as englishProjects } from './en/projects';
import { registers as englishRegisters } from './en/registers';
import { shell as englishShell } from './en/shell';
import { archivist } from './fr/archivist';
import { capture } from './fr/capture';
import { corkboard } from './fr/corkboard';
import { desk } from './fr/desk';
import { drawer, pinned } from './fr/drawer';
import { projects } from './fr/projects';
import { registers } from './fr/registers';
import { shell } from './fr/shell';
import type { Language } from './language';

const fr = { ...shell, desk, projects, corkboard, drawer, pinned, registers, archivist, capture };

/** The texts of the pages the Obsidian plugin draws too: it bundles these, and none of the site's other pages (ADR 0008). */
export type SharedMessages = typeof fr;

const en: SharedMessages = {
  ...englishShell,
  desk: englishDesk,
  projects: englishProjects,
  corkboard: englishCorkboard,
  drawer: englishDrawer,
  pinned: englishPinned,
  registers: englishRegisters,
  archivist: englishArchivist,
  capture: englishCapture,
};

const MESSAGES: Record<Language, SharedMessages> = { fr, en };

export function sharedMessagesFor(language: Language): SharedMessages {
  return MESSAGES[language];
}
