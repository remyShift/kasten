import { issuesAt, type ConfigIssue } from './config-fields';
import type { FieldKey } from './fields';

/** Where the settings page shows each key of the config: one of its tabs and, in General, a section. */

export const SETTINGS_TABS = ['general', 'plugins', 'advanced'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export type Kind = 'text' | 'folder' | 'long' | 'lines' | 'json' | 'mode' | 'activity' | 'templateMode' | 'dateFormat';
type FieldSection = 'projects' | 'archivist' | 'vault';
export type Section = FieldSection | 'cabinet' | 'tabs';

export interface Place {
  tab: SettingsTab;
  /** Null in the tabs that fold nothing. */
  section: Section | null;
}

/** In the order General shows them. Lists of objects come with their own editors. */
export const GENERAL_FIELDS: { section: FieldSection; fields: [FieldKey, Kind][] }[] = [
  {
    section: 'projects',
    fields: [
      ['projects.folder', 'text'],
      ['projects.tasksFolder', 'folder'],
      ['projects.templateMode', 'templateMode'],
      ['projects.template', 'text'],
      ['projects.columns', 'lines'],
    ],
  },
  {
    section: 'archivist',
    fields: [
      ['archivist.defaultMode', 'mode'],
      ['archivist.instructions', 'long'],
      ['archivist.claude.model', 'text'],
      ['archivist.local.model', 'text'],
    ],
  },
  {
    section: 'vault',
    fields: [
      ['owner', 'text'],
      ['locale', 'text'],
      ['dateFormat', 'dateFormat'],
      ['captureFolder', 'text'],
      ['captureTemplate', 'text'],
      ['daily.folder', 'text'],
    ],
  },
];

/** What a default suits in most vaults. */
export const ADVANCED_FIELDS: [FieldKey, Kind][] = [
  ['vaultDir', 'text'],
  ['activity', 'activity'],
  ['exclude', 'lines'],
  ['archivist.local.options', 'json'],
  ['projects.timeline.start', 'text'],
  ['projects.timeline.end', 'text'],
  ['daily.pathFormat', 'text'],
];

const PLACES: [string, Place][] = [
  ...GENERAL_FIELDS.flatMap(({ section, fields }) =>
    fields.map(([name]): [string, Place] => [name, { tab: 'general', section }]),
  ),
  ['projects.pinned', { tab: 'general', section: 'projects' }],
  ['drawers', { tab: 'general', section: 'cabinet' }],
  ['shelves', { tab: 'general', section: 'cabinet' }],
  ['tabs', { tab: 'general', section: 'tabs' }],
  ...ADVANCED_FIELDS.map(([name]): [string, Place] => [name, { tab: 'advanced', section: null }]),
];

/** Null for an issue at a key the page has no field for. */
export function placeOf(issue: ConfigIssue, pluginIds: string[]): Place | null {
  const plugins = pluginIds.map((id): [string, Place] => [`plugins.${id}`, { tab: 'plugins', section: null }]);
  const found = [...PLACES, ...plugins].find(([name]) => issuesAt([issue], name).length > 0);
  return found?.[1] ?? null;
}

/** The tab an address names in `?tab=`, General by default. */
export function settingsTabOf(param: string | null): SettingsTab {
  return SETTINGS_TABS.find((tab) => tab === param) ?? 'general';
}
