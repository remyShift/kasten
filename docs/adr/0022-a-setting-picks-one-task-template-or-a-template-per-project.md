# A setting picks one task template for every task, or the general one completed by each project's

ADR 0014 starts a new task from its project's template completed by the one the config names, and the board offers to write a template for every project without one. A vault whose tasks all share one shape has no use for a template per project, and that offer reads as something missing on every board. `projects.templateMode` now picks: `merged`, the default and ADR 0014 as it was, or `single`, where every task starts from the general template alone and a template a project note links to is not used. The general template, ADR 0014's shared one, is the note `projects.template` names; when the config names none, it is the note at the root of the projects folder named after the task template in the vault's language (`Modèle de tâche` in a French vault, `Task template` otherwise), as the projects and tasks folders get their default names (ADR 0003, 0017). Obsidian has no setting for it, so the config comes first, then that default. The default note is used only once it exists; until then the board offers to write it, with the properties a project's template is written with. The mode is edited on `/settings` with the other keys (ADR 0018). The general template is no longer left out of the index: it is a note the user writes and keeps, and the projects page lists it among the notes at the root of the projects folder, marked as the general template.

## Considered Options

- **A mode per project, in its project note:** rejected. The choice is how the vault shapes its tasks; a project that wants no template of its own already just has none. The setting is for a vault that wants no project's template applied, and the offer to write one gone.
- **In `single` mode, the project's template replacing the general one:** rejected, for ADR 0014's reason: every project would have to repeat what all tasks share, the timeline's dates first.
- **A default note in Obsidian's templates folder:** rejected. That folder holds the templates of Obsidian's own plugin, offered on every new note, and many vaults have none; a vault with a board always has a projects folder, and the notes at its root are never tasks.
- **A fixed name of the app's looked for anywhere in the vault, or a root note marked by a property (`kasten: template`):** rejected. The first puts a name of the app's in every vault, the second a property of the app's in the user's notes. The default name is in the vault's language, is used only when the config names nothing, and its note is written only when the user asks for it.

## Consequences

- In `single` mode the board does not offer to write a project's template, and says so when a project note links to one that is not used.
- A vault whose language changes looks for the default general template under the other language's name.
- A `projects.template` sitting in a project folder with a status set now reads as a task of that project: a template leaves its status empty, as the ones the board writes do.
- The `shared template` of ADR 0014 is called the general template.
