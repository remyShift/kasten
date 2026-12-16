import { describe, expect, it } from 'vitest';
import { readYaml } from '@/vault-index/yaml';
import { obsidianView } from './obsidian-view';

interface BasesFile {
  filters: { and: string[] };
  views: { type: string; name: string; order: string[]; groupOrder?: string[] }[];
}

/** The YAML of a Bases file as data, read with the same parser as note properties. */
const read = (yaml: string) => readYaml(yaml) as BasesFile;

const website = {
  folder: 'Projects/Website',
  note: 'Projects/Website/Website.md',
  columns: ['To do', 'In progress', 'Done'],
  locale: 'en',
  timeline: { start: 'start', end: 'due' },
};

describe('a project as an Obsidian Bases file', () => {
  it('lists the tasks of the project folder: notes with a status, the project note left out', () => {
    expect(read(obsidianView(website)).filters).toEqual({
      and: [
        'file.inFolder("Projects/Website")',
        'file.ext == "md"',
        'file.path != "Projects/Website/Website.md"',
        '!note.status.isEmpty()',
      ],
    });
  });

  it('shows them as a kanban grouped by status, in the order of the board columns, then as a table of every task', () => {
    expect(read(obsidianView(website)).views).toEqual([
      {
        type: 'kanban',
        name: 'Board',
        groupBy: { property: 'note.status', direction: 'ASC' },
        groupOrder: ['To do', 'In progress', 'Done'],
        order: ['file.name'],
      },
      { type: 'table', name: 'Tasks', order: ['file.name', 'note.status', 'note.start', 'note.due', 'note.parent'] },
    ]);
  });

  it('names the views in the language of the vault and uses the configured date properties', () => {
    const view = read(obsidianView({ ...website, locale: 'fr-FR', timeline: { start: 'début', end: 'échéance' } }));
    expect(view.views.map((viewOf) => viewOf.name)).toEqual(['Tableau', 'Tâches']);
    expect(view.views[1]?.order).toEqual(['file.name', 'note.status', 'note.début', 'note.échéance', 'note.parent']);
  });

  it('quotes folder and column names so any of them reads back as written', () => {
    const odd = {
      ...website,
      folder: 'Work/Bob\'s "site" #1',
      note: null,
      columns: ['À faire: vite', "l'an 2000", 'yes', '- dash'],
    };
    const view = read(obsidianView(odd));
    expect(view.filters.and).toEqual([
      `file.inFolder("Work/Bob's \\"site\\" #1")`,
      'file.ext == "md"',
      '!note.status.isEmpty()',
    ]);
    expect(view.views[0]?.groupOrder).toEqual(['À faire: vite', "l'an 2000", 'yes', '- dash']);
  });
});
