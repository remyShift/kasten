/**
 * The values some config keys take, apart from the schema so client components can list them
 * without bundling it.
 */

/** The colours a project note may give a status (ADR 0020), each one a token of the design system. */
export const STATUS_COLORS = ['orange', 'blue', 'green', 'purple', 'grey', 'ochre', 'teal', 'red'] as const;

export const ARCHIVIST_MODES = ['search', 'local', 'claude'] as const;

/** How a new task picks its template (ADR 0022): the general one completed by its project's, or the general one alone. */
export const TEMPLATE_MODES = ['merged', 'single'] as const;

export type StatusColor = (typeof STATUS_COLORS)[number];
export type ArchivistMode = (typeof ARCHIVIST_MODES)[number];
export type TemplateMode = (typeof TEMPLATE_MODES)[number];
