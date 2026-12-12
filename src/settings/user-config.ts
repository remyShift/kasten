import { z } from 'zod';
import { vaultSegments } from '@/shared/vault-path';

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

export const PINNED_VIEWS = ['arrivals', 'history', 'followUps'] as const;

/** The colours a pinned project may give a status, each one a token of the design system (ADR 0016). */
export const STATUS_COLORS = ['orange', 'blue', 'green', 'purple', 'grey', 'ochre', 'teal', 'red'] as const;

/** A project given a header tab of its own: any folder of the vault, read as a project (ADR 0012). */
const pinnedSchema = z
  .object({
    label: z.string().trim().min(1),
    /** A folder the index reads: not hidden, no `.` or `..` segment. */
    folder: z.string().refine((folder) => vaultSegments(folder.trim().replace(/^\/+|\/+$/g, '')) !== null, {
      message: 'folder names no folder the vault index reads (empty, hidden, or with a . or .. segment)',
    }),
    /** The view the tab opens on. */
    view: z.enum(PINNED_VIEWS).default('arrivals'),
    /** Days a task may stay in a status before it is due for a follow-up, by status. */
    followUp: z.record(z.string().trim().min(1), z.number().int().positive()).default({}),
    /** The colour of a status, by status; a status left out takes its position's colour. */
    colors: z.record(z.string().trim().min(1), z.enum(STATUS_COLORS)).default({}),
  })
  .refine((pinned) => pinned.view !== 'followUps' || Object.keys(pinned.followUp).length > 0, {
    message: 'view "followUps" needs followUp, the days before a follow-up for at least one status',
    path: ['followUp'],
  });

const projectsSchema = z.object({
  /** Vault folder whose subfolders are projects; found by name (projects, projets) when not set. */
  folder: z.string().min(1).optional(),
  /** Columns of every project board, unless a project note names its own. */
  columns: z.array(z.string().trim().min(1)).min(1).optional(),
  /** Vault path of the template every new task starts from, unless a project note names its own. */
  template: z.string().min(1).optional(),
  /** Names of the date properties that place a task on the timeline. */
  timeline: z.object({ start: z.string().min(1).default('start'), end: z.string().min(1).default('due') }).prefault({}),
  /**
   * Folder of each project new tasks are written into (ADR 0017), named in the vault's language
   * when not set; empty keeps them at the root of the project. Not hidden, no `.` or `..` segment.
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
  /** Projects shown as header tabs of their own; none unless configured. */
  pinned: z.array(pinnedSchema).default([]),
});

export const ARCHIVIST_MODES = ['search', 'local', 'claude'] as const;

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

export const userConfigSchema = z.object({
  vaultDir: z.string().min(1),
  owner: z.string().default(''),
  locale: z.string().default('en'),
  drawers: z.union([z.literal('auto'), z.array(drawerSchema)]).default('auto'),
  exclude: z.array(z.string()).default([]),
  daily: z.object({ folder: z.string().optional(), pathFormat: z.string().optional() }).default({}),
  captureFolder: z.string().optional(),
  /** Vault path of a template (Obsidian's syntax) that captures and accepted Drafts start from. */
  captureTemplate: z.string().optional(),
  shelves: z.array(shelfSchema).default([]),
  activity: z.enum(['auto', 'git', 'mtime']).default('auto'),
  semanticSearch: mcpSearchSchema.optional(),
  archivist: archivistSchema.optional(),
  // `prefault`: the default goes through the schema, so the timeline's own defaults fill in.
  projects: projectsSchema.prefault({}),
});

export type UserConfig = z.infer<typeof userConfigSchema>;
export type Shelf = z.infer<typeof shelfSchema>;
export type McpSearch = z.infer<typeof mcpSearchSchema>;
export type ArchivistMode = (typeof ARCHIVIST_MODES)[number];
export type ArchivistConfig = z.infer<typeof archivistSchema>;
export type PinnedView = (typeof PINNED_VIEWS)[number];
export type StatusColor = (typeof STATUS_COLORS)[number];
