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
  /** When set, a note whose name starts with a date in this format is flagged once that date has passed. */
  dateFormat: z.string().optional(),
});

const mcpSearchSchema = z.object({
  command: z.string().min(1),
  args: z.array(z.string()).default([]),
  /** Name of the MCP tool that searches; it must return text mentioning the paths of the notes it found. */
  tool: z.string().min(1),
  /** Names of the tool's arguments for the query text and the number of results. */
  queryArgument: z.string().min(1).default('query'),
  limitArgument: z.string().min(1).default('limit'),
});

/** What a pinned tab's project note holds now (ADR 0021): the config refuses it on a tab, never drops it unseen. */
const movedToProjectNote = (key: string) =>
  z.undefined({
    error: `${key} now lives in the project note of the pinned folder (<folder>/<name>.md), see ADR 0021`,
  });

/** A folder given a header tab of its own, a drawer of that folder (ADR 0012, 0031). */
const pinnedSchema = z.object({
  label: z.string().trim().min(1),
  folder: z.string().refine((folder) => vaultSegments(folder.trim().replace(/^\/+|\/+$/g, '')) !== null, {
    message: 'folder names no folder the vault index reads (empty, hidden, or with a . or .. segment)',
  }),
  view: movedToProjectNote('view').optional(),
  followUp: movedToProjectNote('followUp').optional(),
  colors: movedToProjectNote('colors').optional(),
});

/** An activated plugin (ADR 0031), under its id; its folder is the only one it reads and writes. */
const pluginSchema = z.object({
  tabLabel: z.string().trim().min(1),
  folder: z.string().refine((folder) => vaultSegments(folder.trim().replace(/^\/+|\/+$/g, '')) !== null, {
    message: 'folder names no folder the vault index reads (empty, hidden, or with a . or .. segment)',
  }),
  /** The hash of the plugin's files when the user activated it: other files are not served. */
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  settings: z.record(z.string(), z.string()).default({}),
});

const projectsSchema = z.object({
  /** Vault folder whose subfolders are projects; found by name (projects, projets) when not set. */
  folder: z.string().min(1).optional(),
  /** Columns of every project board, unless a project note names its own. */
  columns: z.array(z.string().trim().min(1)).min(1).max(MAX_COLUMNS).optional(),
  /**
   * Vault path of the general template every new task starts from (ADR 0022); when not set, the
   * note named after the task template in the vault's language at the root of the projects folder.
   */
  template: z.string().min(1).optional(),
  /** `merged`: the general template completed by the one a project note links to; `single`: the general one alone. */
  templateMode: z.enum(TEMPLATE_MODES).default('merged'),
  /** Names of the date properties that place a task on the timeline. */
  timeline: z.object({ start: z.string().min(1).default('start'), end: z.string().min(1).default('due') }).prefault({}),
  /**
   * Folder of each project new tasks are written into (ADR 0017), named in the vault's language
   * when not set; empty keeps them at the root of the project.
   */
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
    /** Mode selected when a question comes without one; `search` launches no model. */
    defaultMode: z.enum(ARCHIVIST_MODES).default('search'),
    /** The user's own instructions, added to the system prompt of every mode (tone, form of address...). */
    instructions: z.string().default(''),
    /** Any OpenAI-compatible chat completions endpoint (llama.cpp, Ollama, LM Studio...). */
    local: z
      .object({
        url: z.url().default('http://127.0.0.1:8080/v1/chat/completions'),
        model: z.string().default(''),
        /**
         * Extra fields sent with every request, e.g. `{ "reasoning_effort": "none" }` to skip a model's thinking.
         * They may change `temperature` (0.2 by default); `model`, `stream` and `messages` are always the app's.
         */
        options: z.record(z.string(), z.unknown()).default({}),
      })
      .optional(),
    /** `claude -p` on the user's own subscription. */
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

/** The header tabs' order and the ones left out, by id (ADR 0032); an id no tab has is kept and skipped. */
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
  /** How the vault writes the dates of its properties, in Obsidian's tokens; deduced from the notes when not set (ADR 0048). */
  dateFormat: z
    .string()
    .trim()
    .refine(isDayFormat, {
      message: 'dateFormat must write a whole day and nothing else, such as DD-MM-YYYY (day, month and year, no time)',
    })
    .optional(),
  captureFolder: z.string().optional(),
  /** Vault path of a template (Obsidian's syntax) that captures and accepted Drafts start from. */
  captureTemplate: z.string().optional(),
  shelves: z.array(shelfSchema).default([]),
  activity: z.enum(['auto', 'git', 'mtime']).default('auto'),
  semanticSearch: mcpSearchSchema.optional(),
  archivist: archivistSchema.optional(),
  // `prefault`: the default goes through the schema, so the timeline's own defaults fill in.
  projects: projectsSchema.prefault({}),
  plugins: z.record(z.string().regex(PLUGIN_ID), pluginSchema).default({}),
  /** The index of the registry plugins are installed from (ADR 0033); read where it is used, from the file as written. */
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
