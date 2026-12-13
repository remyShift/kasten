import { describe, expect, it } from 'vitest';
import { mergeTemplates } from './template-merge';

describe("merging the projects' template with a project's own", () => {
  it("adds the properties of the projects' template the project's lacks, empty ones too, after its own", () => {
    expect(mergeTemplates('---\nstart:\ndue:\ncreated: 2026-12-12\n---\n', '---\nstatus:\ncompany: Acme\n---\n')).toBe(
      '---\nstatus:\ncompany: Acme\nstart:\ndue:\ncreated: 2026-12-12\n---\n',
    );
  });

  it("keeps the project's value of a property both have, a name that differs only by case counting as one", () => {
    expect(
      mergeTemplates('---\npriority: low\nDue: 2026-12-31\n---\n', '---\npriority: high\ndue: 2027-01-15\n---\n'),
    ).toBe('---\npriority: high\ndue: 2027-01-15\n---\n');
  });

  it("fills an empty property of the project's template with the value of the projects' one", () => {
    expect(mergeTemplates('---\ncreated: 2026-12-12\n---\n', '---\ncreated:\nowner: me\n---\n')).toBe(
      '---\ncreated: 2026-12-12\nowner: me\n---\n',
    );
  });

  it("joins two lists, the projects' items first, each item once", () => {
    expect(mergeTemplates('---\ntags:\n  - task\n  - todo\n---\n', '---\ntags: [todo, job]\n---\n')).toBe(
      '---\ntags:\n  - task\n  - todo\n  - job\n---\n',
    );
  });

  it("copies a property of the projects' template as written there: a nested map, quotes and comments kept", () => {
    expect(
      mergeTemplates(
        '---\nmeta:\n  owner: me\n  team: web\ncreated: "12-12-2026" # when it was filed\n---\n',
        '---\nstatus:\n---\n',
      ),
    ).toBe('---\nstatus:\nmeta:\n  owner: me\n  team: web\ncreated: "12-12-2026" # when it was filed\n---\n');
  });

  it("fills an empty property of the project's template with the projects' lines, under the project's spelling", () => {
    expect(mergeTemplates('---\nCreated: "12-12-2026"\n---\n', '---\ncreated:\nowner: me\n---\n')).toBe(
      '---\ncreated: "12-12-2026"\nowner: me\n---\n',
    );
  });

  it("keeps the project's body when it has one, else takes the projects' body", () => {
    expect(mergeTemplates('---\na: 1\n---\n## Notes\n', '---\nb: 2\n---\n# Offer\n')).toBe(
      '---\nb: 2\na: 1\n---\n# Offer\n',
    );
    expect(mergeTemplates('---\na: 1\n---\n## Notes\n', '---\nb: 2\n---\n\n')).toBe('---\nb: 2\na: 1\n---\n## Notes\n');
  });

  it("gives a project's template without properties those of the projects' one", () => {
    expect(mergeTemplates('---\nstart:\n---\n', '# {{title}}\n')).toBe('---\nstart:\n---\n# {{title}}\n');
  });
});
