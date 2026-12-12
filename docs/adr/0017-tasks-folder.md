# A new task goes into its project's tasks folder

A task is a note (ADR 0010), and a project created from the board soon holds many of them, mixed in Obsidian with the notes that describe the project. A task created from the site is now written into a folder of its project kept for tasks, `<project>/<tasks folder>/`, as a Notion database keeps its pages apart from the page that holds it. Which folder is a vault matter (ADR 0003): the config's `projects.tasksFolder`, else `Tasks` or `Tâches` in the vault's language; an empty `tasksFolder` keeps new tasks at the root of the project, as before. The writer creates the folder with the first task. Reading does not change: a task is still any note of the project with a `status`, at any depth, so the tasks written at the root of a project before stay on its board, and a task moved by hand in Obsidian stays a task wherever it lands.

## Considered Options

- **Tasks as list items in a board note (the Kanban community plugin's format):** rejected again, for the reasons ADR 0010 gives: a card is a line of text, with no properties, no body, no history and no sub-tasks of its own, and the plugin is looking for maintainers. The clutter it would avoid is the part a folder fixes.
- **Reading tasks only from the tasks folder:** rejected. Tasks written at the root of a project, by the app before this or by hand, would leave the board, and a tool writing tasks elsewhere in the folder would have to learn the name.
- **Moving the existing tasks into the folder:** rejected. The single writer (ADR 0002) creates and changes notes, it never moves or renames one; moving is done in Obsidian, which also rewrites the links.
- **A tasks folder named per project, in the project note:** not now. One name for the vault covers the projects seen so far; a project-note property can come later, as `columns` and `template` did.

## Consequences

- A new task is refused when a note of the same name already sits anywhere in its project, not only in the tasks folder: two notes of one name in a project would make a wikilink to either ambiguous in Obsidian.
- The project's Obsidian view needs no change: Bases' `file.inFolder` includes subfolders, so the kanban and the table still list every task.
- The **Project notes** of the panel are the project's notes without a status, so a note without a status put in the tasks folder by hand shows among them.
