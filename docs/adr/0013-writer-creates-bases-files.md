# The single writer also creates Obsidian Bases files

A project's board should show in Obsidian as well as on the site (ADR 0010), and Obsidian shows it through a Bases file: a `.base` file holding YAML that lists the project's notes in a kanban view grouped by `status`. The single writer (ADR 0002) only created notes, so it gains `createBase`, which creates a `.base` file on exactly the terms of a new note: inside the vault, outside hidden folders, written whole through a temporary file and a link, never over an existing file whatever its case. The app writes one Bases file per project, `<project>/<project>.base`, when the project is created from the site or when the user asks for it on the board of an existing project. It never changes or deletes one: once written, the file is Obsidian's.

## Considered Options

- **A generic `createFile` for any extension:** rejected. Each kind of file the app writes is a decision about what the app may touch in someone's vault; naming the extensions keeps that list short and reviewed.
- **Updating the Bases file when the project's columns change:** rejected. Obsidian rewrites the file itself (column order, widths, views the user adds), and editing YAML someone else maintains would mean merging it; the column order is set once, then managed in Obsidian.
- **Embedding the view in the project note (a `base` code block):** rejected. The project note holds the project's settings, which the app changes property by property; a code block in its body would be a second thing to keep in step, and a `.base` file opens as a view of its own.

## Consequences

- The kanban view lists the board's columns in `groupOrder`, so Obsidian shows them in the same order. Bases hides a group missing from `groupOrder`: a task whose status names no column shows in the table view of the same file, which lists every task, but not in the kanban view.
- Columns changed from the site after the file was written are not carried into it: reorder them in Obsidian, or delete the file and generate it again from the board.
- A `.base` file is not a note: the index does not read it, and the watcher's rebuild after it appears changes nothing.
