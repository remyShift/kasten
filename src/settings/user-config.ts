import { z } from 'zod';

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

const projectsSchema = z.object({
  /** Vault folder whose subfolders are projects; found by name (projects, projets) when not set. */
  folder: z.string().min(1).optional(),
  /** Columns of every project board, unless a project note names its own. */
  columns: z.array(z.string().min(1)).min(1).optional(),
  /** Vault path of the template every new task starts from, unless a project note names its own. */
  template: z.string().min(1).optional(),
  /** Names of the date properties that place a task on the timeline. */
  timeline: z.object({ start: z.string().min(1).default('start'), end: z.string().min(1).default('due') }).prefault({}),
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
