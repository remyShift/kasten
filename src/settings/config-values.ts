/**
 * The values some config keys take, apart from the schema so client components can list them
 * without bundling it.
 */

export const STATUS_COLORS = ['orange', 'blue', 'green', 'purple', 'grey', 'ochre', 'teal', 'red'] as const;

export const ARCHIVIST_MODES = ['search', 'local', 'claude'] as const;

export const TEMPLATE_MODES = ['merged', 'single'] as const;

export type StatusColor = (typeof STATUS_COLORS)[number];
export type ArchivistMode = (typeof ARCHIVIST_MODES)[number];
export type TemplateMode = (typeof TEMPLATE_MODES)[number];
