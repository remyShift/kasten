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
  /** Name of the MCP tool that takes `{ query, limit }` and returns matching passages. */
  tool: z.string().default('search_vault'),
});

export const userConfigSchema = z.object({
  vaultDir: z.string().min(1),
  owner: z.string().default(''),
  locale: z.string().default('en'),
  drawers: z.union([z.literal('auto'), z.array(drawerSchema)]).default('auto'),
  exclude: z.array(z.string()).default([]),
  daily: z.object({ folder: z.string().optional(), pathFormat: z.string().optional() }).default({}),
  captureFolder: z.string().optional(),
  shelves: z.array(shelfSchema).default([]),
  activity: z.enum(['auto', 'git', 'mtime']).default('auto'),
  semanticSearch: mcpSearchSchema.optional(),
});

export type UserConfig = z.infer<typeof userConfigSchema>;
export type Shelf = z.infer<typeof shelfSchema>;
export type McpSearch = z.infer<typeof mcpSearchSchema>;
