/**
 * A project as an Obsidian Bases file (ADR 0013): the same notes as the board, shown by Obsidian
 * as a kanban grouped by `status`, then as a table that lists every task whatever its status.
 */

export interface ObsidianViewInput {
  folder: string;
  /** The project note, left out of the view: it is never a task. */
  note: string | null;
  /** The board's columns, in order. */
  columns: string[];
  /** Locale of the vault, for the names of the views. */
  locale: string;
  /** Names of the date properties a task is placed by. */
  timeline: { start: string; end: string };
}

const VIEW_NAMES: Record<string, { board: string; table: string }> = {
  en: { board: 'Board', table: 'Tasks' },
  fr: { board: 'Tableau', table: 'Tâches' },
};

/** A YAML double-quoted string: JSON's escapes are all valid YAML ones. */
const quoted = (value: string) => JSON.stringify(value);
/** A Bases expression as a YAML single-quoted string, so its own double quotes stay as they are. */
const expression = (value: string) => `'${value.replace(/'/g, "''")}'`;

export function obsidianView({ folder, note, columns, locale, timeline }: ObsidianViewInput): string {
  const names = VIEW_NAMES[locale.toLowerCase().split(/[-_]/)[0]] ?? VIEW_NAMES.en;
  const filters = [
    `file.inFolder(${quoted(folder)})`,
    'file.ext == "md"',
    ...(note ? [`file.path != ${quoted(note)}`] : []),
    '!note.status.isEmpty()',
  ];
  const tableOrder = ['file.name', 'note.status', `note.${timeline.start}`, `note.${timeline.end}`, 'note.parent'];
  return [
    'filters:',
    '  and:',
    ...filters.map((filter) => `    - ${expression(filter)}`),
    'views:',
    '  - type: kanban',
    `    name: ${quoted(names.board)}`,
    '    groupBy:',
    '      property: note.status',
    '      direction: ASC',
    '    groupOrder:',
    ...columns.map((column) => `      - ${quoted(column)}`),
    '    order:',
    '      - file.name',
    '  - type: table',
    `    name: ${quoted(names.table)}`,
    '    order:',
    ...tableOrder.map((property) => `      - ${quoted(property)}`),
    '',
  ].join('\n');
}
