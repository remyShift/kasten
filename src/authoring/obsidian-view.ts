export interface ObsidianViewInput {
  folder: string;
  note: string | null;
  columns: string[];
  locale: string;
  timeline: { start: string; end: string };
}

const ENGLISH_VIEW_NAMES = { board: 'Board', table: 'Tasks' };
const VIEW_NAMES: Record<string, { board: string; table: string }> = {
  en: ENGLISH_VIEW_NAMES,
  fr: { board: 'Tableau', table: 'Tâches' },
};

/** A YAML double-quoted string: JSON's escapes are all valid YAML ones. */
const quoted = (value: string) => JSON.stringify(value);
const expression = (value: string) => `'${value.replace(/'/g, "''")}'`;

export function obsidianView({ folder, note, columns, locale, timeline }: ObsidianViewInput): string {
  const names = VIEW_NAMES[locale.toLowerCase().split(/[-_]/)[0] ?? ''] ?? ENGLISH_VIEW_NAMES;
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
