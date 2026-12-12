# A new task starts from its project's template

Tasks of one project tend to share properties (a company and a link for job offers, a priority and dates for a website), so a task created from the board starts from a template, filled like any Obsidian template (`{{title}}`, `{{date}}`, `{{time}}`, with the formats of Obsidian's Templates settings). Which template is a vault matter, so it is found without any name in the code: the note the project note links to in a `template` property (a link or a vault path, the way Obsidian writes either), else the note `projects.template` names in the config, else none, and the task is then a bare note with its status. A link by name is looked for in Obsidian's templates folder, the projects folder, the project itself, then among the vault's notes. The board can write one for a project that has none: a short note with an empty `status`, a `created` date and the timeline's two date properties, put in Obsidian's templates folder when there is one (where Obsidian's own Templates plugin offers it too), else at the root of the projects folder, whose own notes are never tasks; the project note then links to it.

A new task is a note in its project's folder, named by its title as a capture is. The template is rendered, its `status` set to the column the task was created in (and its `parent` to the task it was created under), and that first status is dated in `history` like any later one. The note must read back with that status and that history entry, or nothing is written, so a template whose frontmatter is not valid YAML is refused rather than used.

## Considered Options

- **A template per board column, or per status:** rejected. One template per project covers the cases seen so far; a column only sets the status.
- **Templater's syntax:** rejected. It runs code; the core Templates plugin's variables are what the app already fills for captures.
- **A fixed template name looked for in every project folder (`_template.md`):** rejected. It would put a name of the app's in the user's vault and make that note a task-looking note of the project; a property says which note it is, whatever its name and place.

## Consequences

- The project note gets a frontmatter the first time a setting of the project is changed from the site; a project without a project note gets one then.
- A template linked by a project note is not left out of the index unless it sits in Obsidian's templates folder or is the config's `projects.template`: written at the root of the projects folder, it shows in the drawer like any note.
