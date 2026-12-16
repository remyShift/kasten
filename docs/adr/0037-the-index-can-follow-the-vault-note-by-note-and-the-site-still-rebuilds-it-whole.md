# The index can follow the vault note by note, and the site still rebuilds it whole

Any change in the vault rebuilds the whole index (ADR 0001), in the site's server, where nobody waits for it. An Obsidian plugin that reads the same index is planned, and a plugin runs on Obsidian's only thread: in a trial on 1,400 notes, each rebuild froze the interface for 135 to 205 ms. `applyNoteChanges` in `src/vault-index/graph-changes.ts` applies a list of changes (a note written, renamed or deleted) to an index already filled, in one transaction: an error undoes the whole list. What it must leave is defined by the rebuild, which stays the reference: the same notes, links, full text and search scores as `replaceGraph` on the same files, which its tests compare after every step of random series of changes.

A note written again replaces its own rows, and only its links are resolved. A path that appears, moves or goes can change what any link in the vault reaches, so every link is then resolved again and only those whose target changed are written. Automatic drawers depend on how many notes each folder holds, but only for their order, which gives their colour and is not in the index: the call works the list out again and returns it. Measured with Node outside Obsidian, on 1,400 generated notes holding 9,800 links: 89 ms for a full rebuild, 3 ms for a note modified, 7.5 ms for one created, renamed or deleted, 19 ms for 100 notes moved in one call.

## Considered Options

- **Rebuilding in a worker of the plugin:** rejected for now. The interface would not freeze, but every save would still cost a whole rebuild, for an index that is late by as much.
- **Moving the site to it too:** rejected for now. Nobody feels the rebuild there, and it corrects by itself an event the watcher missed.
- **Resolving only the links that could name the changed note:** rejected. Names, partial paths, relative paths and namesakes each need their own rule, every one of them a way to drift from a rebuild, to save a few milliseconds.
- **One call per change, without a list:** rejected. A renamed folder would resolve every link once per note it holds, and could stop halfway.

## Consequences

- A note's rows in `notes` and `notes_fts` share their rowid, since the full-text table cannot be searched by path without reading it whole. Whatever writes one table writes the other with the same rowid, and the index must not be vacuumed: `VACUUM` may renumber the rows of `notes`, which has no integer primary key.
- The index must have been filled by `replaceGraph` first. The caller leaves out the notes the settings exclude, and rebuilds when the settings change or when it may have missed a change.
- A new note goes after the others, where a rebuild follows the order the folders are listed in. Only results that tie can come out in another order.
- The time still grows with the vault, since paths are read and the resolver built at every call: at 10,000 notes, 20 ms for a note modified and 60 ms for one created, against 737 ms for a rebuild.
