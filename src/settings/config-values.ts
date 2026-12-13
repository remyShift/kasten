/**
 * The values some config keys take, apart from the schema so client components can list them
 * without bundling it.
 */

export const PINNED_VIEWS = ['arrivals', 'history', 'followUps'] as const;

/** The colours a pinned project may give a status, each one a token of the design system (ADR 0016). */
export const STATUS_COLORS = ['orange', 'blue', 'green', 'purple', 'grey', 'ochre', 'teal', 'red'] as const;

export const ARCHIVIST_MODES = ['search', 'local', 'claude'] as const;

/** How a new task picks its template (ADR 0022): the general one completed by its project's, or the general one alone. */
export const TEMPLATE_MODES = ['merged', 'single'] as const;

export type PinnedView = (typeof PINNED_VIEWS)[number];
export type StatusColor = (typeof STATUS_COLORS)[number];
export type ArchivistMode = (typeof ARCHIVIST_MODES)[number];
export type TemplateMode = (typeof TEMPLATE_MODES)[number];
