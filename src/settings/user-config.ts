import { z } from 'zod';
import { isDayFormat } from '@/shared/dates';
import { MAX_COLUMNS } from '@/shared/limits';
import { isAllowedAddress } from '@/plugins/downloads';
import { PLUGIN_ID } from '@/plugins/manifest';
import { vaultSegments } from '@/shared/vault-path';
import { ARCHIVIST_MODES, TEMPLATE_MODES } from './config-values';

export { ARCHIVIST_MODES };
export type { ArchivistMode } from './config-values';

const drawerSchema = z.object({
  label: z.string().min(1),
  folder: z.string().min(1),
  key: z.string().length(1).optional(),
});

const shelfSchema = z.object({
  label: z.string().min(1),
  folder: z.string().min(1),
  dateFormat: z.string().optional(),
});

const mcpSearchSchema = z.object({
  command: z.string().min(1),
  args: z.array(z.string()).default([]),
  tool: z.string().min(1),
  queryArgument: z.string().min(1).default('query'),
  limitArgument: z.string().min(1).default('limit'),
});

/** What a pinned tab's project note holds now (ADR 0021): the config refuses it on a tab, never drops it unseen. */
const movedToProjectNote = (key: string) =>
  z.undefined({
    error: `${key} now lives in the project note of the pinned folder (<folder>/<name>.md), see ADR 0021`,
  });

const pinnedSchema = z.object({
  label: z.string().trim().min(1),
  folder: z.string().refine((folder) => vaultSegments(folder.trim().replace(/^\/+|\/+$/g, '')) !== null, {
    message: 'folder names no folder the vault index reads (empty, hidden, or with a . or .. segment)',
  }),
  view: movedToProjectNote('view').optional(),
  followUp: movedToProjectNote('followUp').optional(),
  colors: movedToProjectNote('colors').optional(),
});

const pluginSchema = z.object({
  tabLabel: z.string().trim().min(1),
  folder: z.string().refine((folder) => vaultSegments(folder.trim().replace(/^\/+|\/+$/g, '')) !== null, {
    message: 'folder names no folder the vault index reads (empty, hidden, or with a . or .. segment)',
  }),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  settings: z.record(z.string(), z.string()).default({}),
});

const projectsSchema = z.object({
  folder: z.string().min(1).optional(),
  columns: z.array(z.string().trim().min(1)).min(1).max(MAX_COLUMNS).optional(),
  template: z.string().min(1).optional(),
  templateMode: z.enum(TEMPLATE_MODES).default('merged'),
  timeline: z.object({ start: z.string().min(1).default('start'), end: z.string().min(1).default('due') }).prefault({}),
  tasksFolder: z
    .string()
    .refine(
      (folder) =>
        folder.trim() === '/' ||
        folder.trim() === '' ||
        vaultSegments(folder.trim().replace(/^\/+|\/+$/g, '')) !== null,
      {
        message: 'tasksFolder names no folder the vault index reads (hidden, or with a . or .. segment)',
      },
    )
    .optional(),
  pinned: z.array(pinnedSchema).default([]),
});

const archivistSchema = z
  .object({
    defaultMode: z.enum(ARCHIVIST_MODES).default('search'),
    instructions: z.string().default(''),
    local: z
      .object({
        url: z.url().default('http://127.0.0.1:8080/v1/chat/completions'),
        model: z.string().default(''),
        options: z.record(z.string(), z.unknown()).default({}),
      })
      .optional(),
    claude: z
      .object({
        model: z.string().min(1).default('sonnet'),
        command: z.string().min(1).default('claude'),
      })
      .optional(),
  })
  .refine((a) => a.defaultMode === 'search' || a[a.defaultMode] !== undefined, {
    message: 'archivist.defaultMode names a mode without its config block (add "local" or "claude")',
    path: ['defaultMode'],
  });

const tabsSchema = z.object({
  order: z.array(z.string()).default([]),
  hidden: z.array(z.string()).default([]),
});

export const userConfigSchema = z.object({
  vaultDir: z.string().min(1),
  owner: z.string().default(''),
  locale: z.string().default('en'),
  drawers: z.union([z.literal('auto'), z.array(drawerSchema)]).default('auto'),
  exclude: z.array(z.string()).default([]),
  daily: z.object({ folder: z.string().optional(), pathFormat: z.string().optional() }).default({}),
  dateFormat: z
    .string()
    .trim()
    .refine(isDayFormat, {
      message: 'dateFormat must write a whole day and nothing else, such as DD-MM-YYYY (day, month and year, no time)',
    })
    .optional(),
  captureFolder: z.string().optional(),
  captureTemplate: z.string().optional(),
  shelves: z.array(shelfSchema).default([]),
  activity: z.enum(['auto', 'git', 'mtime']).default('auto'),
  semanticSearch: mcpSearchSchema.optional(),
  archivist: archivistSchema.optional(),
  // `prefault`: the default goes through the schema, so the timeline's own defaults fill in.
  projects: projectsSchema.prefault({}),
  plugins: z.record(z.string().regex(PLUGIN_ID), pluginSchema).default({}),
  pluginRegistry: z
    .url()
    .refine(isAllowedAddress, 'pluginRegistry is an https address, or plain http to this machine')
    .optional(),
  tabs: tabsSchema.prefault({}),
});

export type UserConfig = z.infer<typeof userConfigSchema>;
export type Shelf = z.infer<typeof shelfSchema>;
export type McpSearch = z.infer<typeof mcpSearchSchema>;
export type ArchivistConfig = z.infer<typeof archivistSchema>;
