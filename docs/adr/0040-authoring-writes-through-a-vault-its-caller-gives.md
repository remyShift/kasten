# Authoring writes through a vault its caller gives

The Obsidian plugin will show the projects and change them as the site does, by the same rules: templates, `history`, what a conflict is, what is read back before a write. Those rules live in `src/authoring/`, tied until now to the site's writer and so to the disk, while the plugin writes only through Obsidian's API. `properties.ts`, `projects.ts` and the reading of templates now take a `VaultAccess` (`src/authoring/vault-access.ts`) from their caller: read a note, change one, create a note or a Bases file, find a path whatever its case. The site gives `siteVault`, which goes through the single writer: ADR 0002 stands for the site as it was. The plugin will give its own, over `Vault.process` and `Vault.create`.

A note is changed by a synchronous function from its text to its new text, which is what `Vault.process` takes. The access itself is asynchronous, so the plugin can first save the note in the editors where it is open. What each side must do is written on the interface:

- **A change between the read and the write** is the access's to handle. `Vault.process` reads the file again under its own lock. The site compares the **Version** (ADR 0007) and starts again once, so the function may be called twice and only computes.
- **The byte order mark** stays out of the text given and on disk: a text that kept it would not be seen to start with a frontmatter, and would be given a second one. The site's writer already did this; `Vault.process` hands the mark over, so the plugin's access has to take it off and put it back.
- **A note that is not UTF-8** is refused with a `NoteEncodingError`. Obsidian decodes it without a word, leaving U+FFFD where the bytes made no sense: the plugin's access has to look for it.

## Considered Options

- **The plugin calling the site's writer:** rejected. It opens files under Obsidian's feet, which the plugin promises not to do (ADR 0039).
- **`readForEdit` and `updateNote` as the interface, with a version between the two:** rejected. The plugin would have to hash the text, and check by hand what `Vault.process` already holds under a lock.
- **Obsidian's `processFrontMatter` in the plugin:** rejected, for ADR 0010's reason. It writes the whole frontmatter again, where Kasten changes only the lines of the properties that change.
- **Handling the byte order mark in `setProperties`:** rejected. Every function that reads a note's text would need to know about it, instead of the two places that read the disk.
- **Passing the functions one by one:** rejected. Creating a project needs four of them, and they only make sense together: what one finds is what another must not write over.

## Consequences

- `plugin-imports.test.ts` follows the imports of `projects.ts`, `properties.ts` and `find-project.ts` and fails if they reach anything but dayjs, js-yaml, `node:path` and `node:sqlite`: no `fs`, no `child_process`, nor `trash`, which starts programs. `noteFileName` has its own module for that, and the errors an access throws sit next to the interface.
- The project an action names is found by `findProject` (`src/authoring/find-project.ts`), in the index its caller gives: the site's routes, the board and the plugin share it.
- The version of a body (ADR 0015) is in `body-version.ts`, the site's alone, since it needs `node:crypto`. `updateTask` takes a body with its check, made by `bodyChange` with the version its caller gives (ADR 0049).
- `updateTask` no longer gives a version back, nor does `PATCH /api/tasks`, where nothing read it.
- Dailies, checkboxes, note edits and deletions still call the writer directly: only the site does them this way. Captures did too, until ADR 0051.
- The plugin's access is tested in the plugin's repository. Nothing here can check that it keeps to the interface.
