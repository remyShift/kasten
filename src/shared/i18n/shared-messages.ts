import { corkboard as englishCorkboard } from './en/corkboard';
import { desk as englishDesk } from './en/desk';
import { projects as englishProjects } from './en/projects';
import { shell as englishShell } from './en/shell';
import { corkboard } from './fr/corkboard';
import { desk } from './fr/desk';
import { projects } from './fr/projects';
import { shell } from './fr/shell';
import type { Language } from './language';

const fr = { ...shell, desk, projects, corkboard };

/** The texts of the pages the Obsidian plugin draws too: it bundles these, and none of the site's other pages (ADR 0008). */
export type SharedMessages = typeof fr;

const en: SharedMessages = {
  ...englishShell,
  desk: englishDesk,
  projects: englishProjects,
  corkboard: englishCorkboard,
};

const MESSAGES: Record<Language, SharedMessages> = { fr, en };

export function sharedMessagesFor(language: Language): SharedMessages {
  return MESSAGES[language];
}
