# A task is a note with a status property

The projects page shows each project as a board. A project is a subfolder of the projects folder (the folder the config names, else the shallowest folder called `projects` or `projets`, whatever its case); a task is any note inside a project with a `status` property, and its other frontmatter properties (priority, size, owner, dates...) are whatever the user puts there. A sub-task is a task whose `parent` property links to another task of the same project. The board's columns come from the project note (`<project>/<project>.md`, its `columns` list), else from the config, else from three defaults in the vault's language; a status no column names opens its own column, so no task is ever hidden. Obsidian reads the same notes: a Bases kanban view grouped by `status` shows the same board inside the vault, with no format of the app's own.

Changing a task goes through the single writer (ADR 0002) and rewrites only the lines of the properties that change, leaving the rest of the frontmatter and the body byte for byte as they were. The client sends, for every property it changes, the value it saw; the write is refused when one of them differs on disk, and the answer gives the properties as they are now. A new status is dated by a line added at the end of the task's `history` list (`2026-12-12 Done`, or in the vault's date format since ADR 0053), which is what a day-by-day view reads. Before writing, the rewritten note is read back: it must give exactly the properties it had plus the changes asked for, or nothing is written. A note whose frontmatter is not valid YAML is never changed.

## Considered Options

- **The Kanban community plugin's format (one board note per project, a card per list item):** rejected. A card is a line of text, so it has no properties of its own, no sub-tasks with properties and no dates for a timeline; the plugin is also unmaintained.
- **Tasks as checklist items inside a note (the Tasks plugin's syntax):** rejected for the same reasons, and moving a card would mean rewriting someone else's list.
- **A version check on the whole note, as for an edit (ADR 0007):** rejected for property changes. A board does not hold each note's content, and moving a card is a change to one property: checking only the properties it changes refuses a real conflict without refusing a move because the body was edited meanwhile.
- **Rewriting the whole frontmatter through a YAML library:** rejected. It reorders keys, requotes values and turns dates into timestamps, so Obsidian and git would see changes nobody made.

## Consequences

- The index keeps every note's properties, read with dates as Obsidian shows them, so other pages can use them too.
- A cache built by an older version has no properties column and is dropped at startup; the index is rebuilt anyway.
- A status changed in Obsidian (a drag in a Bases view, an edit) is not dated in `history`: a day-by-day view falls back on the note's modification time for it.
- A note of the projects folder that is not inside a project subfolder is not a task, and the project note itself never is.
- Properties are read with YAML 1.1's numbers and dates (ADR 0039): an unquoted `10:30` written by hand reads as a number and a timestamp with a zone is shown in UTC. Values the app writes are quoted so they read back as written.
- A link in a property (`parent: "[[Ship v1]]"`) is not counted as a **Link** or a **Backlink**, unlike in Obsidian.
