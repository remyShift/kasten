# A task is deleted the way Obsidian deletes a note

A task created from the board could only be removed in Obsidian. The task panel now deletes it, through the single writer and only after the user confirms. The note goes where Obsidian sends a deleted note, as its "Deleted files" setting says (`trashOption` in `.obsidian/app.json`, read when the task is deleted so a change made in Obsidian counts at once): the system trash (`system`, Obsidian's default, used when the setting is absent or unknown), the vault's `.trash` folder (`local`), or nowhere (`none`), in which case the confirmation says the deletion cannot be undone. Like an edit (ADR 0007), a deletion carries the **Version** of the note the panel read and is refused when the disk no longer holds it, so a note changed in Obsidian meanwhile is never thrown away unseen. It also carries the trash its confirmation named, and is refused when the setting now says otherwise: a deletion the user accepted as recoverable never removes a note for good. A task with sub-tasks is refused until they are deleted or given another parent: deleting it would leave notes whose `parent` points nowhere.

## Considered Options

- **Archiving instead (a status or an archive folder):** rejected by the owner. A finished task already has its column; what was missing is getting rid of a task created by mistake or abandoned.
- **Always the vault's `.trash` folder:** rejected. It ignores the user's setting and fills a folder Obsidian hides; the system trash is where a Mac user looks for a deleted file.
- **Deleting the sub-tasks with their parent, or clearing their `parent`:** rejected. Both change notes the user did not point at; refusing says why and leaves the choice to them.
- **Node's `fs` alone for the system trash:** not possible, Node has no trash API. The `trash` package does it on macOS, Windows and Linux; its prebuilt helpers ship in the package, which is why it is a server external package in `next.config.ts`.

## Consequences

- The writer now removes notes, and moves one into `.trash`, the only hidden folder it touches: ADR 0002's "never inside a hidden folder" and ADR 0017's "never moves or renames a note" keep holding for everything else. In `.trash` a note keeps its name; a name already taken there gets a number, so nothing in the trash is overwritten.
- The check and the removal are not one atomic step: as for an edit, a change landing between them is lost with the note, in a window of a few milliseconds. Deletions and saves of one note share its lock, so they never run at once in the app.
- Links to the deleted task stay in other notes and show as missing, as after a deletion in Obsidian.
- Only tasks are deleted from the site; the other notes of a project, and the project itself, are still deleted in Obsidian.
