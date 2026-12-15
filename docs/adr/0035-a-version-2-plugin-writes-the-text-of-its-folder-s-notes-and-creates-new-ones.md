# A version 2 plugin writes the text of its folder's notes and creates new ones

API v1 lets a plugin change properties and nothing else (ADR 0031). That was enough to follow tasks, but not for a plugin whose content is the note's text: a weekly timetable kept as a markdown table, which Obsidian shows and edits on its own, has to create its note and rewrite its body. A new message makes a new `apiVersion`, so version 2 keeps every v1 request and adds four things. `readNote` also gives the `version` of the body, the sha-256 of its text (ADR 0015). `setBody` replaces the body only if it is still at that version, and answers with the new version, or with the body as it is now when it changed meanwhile: nothing is merged (ADR 0007). `createNote` takes a name and a text, and files a new note directly in the plugin's folder. `openWikilink` opens the note a link written in a note of the folder leads to: Kasten resolves it as Obsidian does and navigates, and the plugin hears whether a note opened, not where it is. The server holds each request to the folder the user set, and to the version the plugin's manifest speaks: a plugin on v1 is refused the v2 requests, and `init` gives each plugin its own version. Writes go through the single writer (ADR 0002): `setBody` through the same write as a task's panel, which keeps the properties byte for byte, and `createNote` through the one that never overwrites.

## Considered Options

- **Keeping the content in a list property, on v1:** rejected. It needs no new request, but Obsidian would show a list of strings where the user expects a table they can edit.
- **Adding the requests to v1:** rejected. A plugin already activated would gain the right to rewrite notes with the files it has, so without its user accepting anything. Moving to v2 changes its manifest, hence its hash, and it stops being served until the user accepts its new files (ADR 0031).
- **A request that edits a table, or a range of lines:** rejected. It puts one plugin's format in the API; the body with its version serves that plugin and the next one.
- **Sending the whole note, properties included:** rejected. A property changed on a board or in Obsidian would then conflict with a change of the text, and a plugin could change a `status` without its `history` entry (ADR 0010, 0012).
- **`createNote` taking a path:** rejected. A name cannot lead anywhere but the folder, and no plugin needs a subfolder yet.
- **Giving the plugin the path a link resolves to:** rejected. It would tell the plugin where notes outside its folder are.
- **A warning on the card of a v2 plugin, before it is activated:** shipped in 0.5.0, then removed by the owner. The page already says to activate only the plugins one trusts, the hint of a plugin's folder that the plugin reads and changes it, and every plugin of the registry is reviewed.

## Consequences

- The settings page does not tell a v2 plugin from a v1 one: a user who accepts the new files of a plugin that moved to v2 is told that its files changed, not that it may now rewrite and create notes.
- ADR 0031's consequence that a plugin writes nothing but property changes holds for v1 only. No version deletes or moves a note.
- A name is taken as it is or refused: one with a character Obsidian does not accept, a `/`, a leading dot or an `.md` at its end is not cleaned into another name the plugin would then look for in vain.
- The folder is created when the vault has none yet. One spelled with another case on disk, itself or a folder above it, is refused instead: the note would land where the plugin, which reads its folder as spelled (ADR 0031), never finds it.
- A note whose properties do not read is refused, as for a property change, and so is a text that would itself start with properties.
- The plugin edits whole bodies, so keeping the rest of a note as the user wrote it is the plugin's job; the version only guarantees it started from the text on disk.
- A Kasten from before this version does not list 2 among the versions it speaks: the registry shows such a plugin as needing a newer Kasten (ADR 0033). The registry's check script keeps its own list, so it accepts 2 before the first v2 entry.
