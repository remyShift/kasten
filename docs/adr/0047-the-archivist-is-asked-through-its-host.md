# The archivist is asked through its host

The Obsidian plugin will have the archivist, which reads notes, starts programs and keeps a history: on the site, the server does all three, behind an API the plugin does not have. What the page needs now comes from an `ArchivistHost` (`src/features/archivist/archivist-host.ts`), given as a prop: how a link is drawn and where it leads, how the text of an answer is drawn, how a question is asked and a draft filed. `SiteArchivist` is the site's, over its routes and its API. The question card of the desk takes its form from its caller, as the desk does its links (ADR 0038).

`ask` gives the events of an answer one by one. The site reads them from its API; the plugin will run `src/archivist/ask.ts` itself, in the same process. That module and those it calls take from their caller what touches the disk: how to read a note, how to keep an answer, and the folder `claude` runs in. Two of them start a program, `claude-answerer.ts` and `semantic-search.ts`, and only once a question is asked.

Three rules of the interface:

- **The text of an answer belongs to the host.** A model wrote it, from notes that may hold anything: the site draws it with images from the vault alone, and a host must run nothing found in it.
- **A page that was left is told nothing.** An answer still being written goes on, and is kept in the history. The site used to put the archivist's address back on whichever page the user had gone to.
- **A refused draft is a word**, `exists`, `invalid-title` or `failed`, as for the projects (ADR 0041).

A program named by its path finds what is installed beside it: its folder comes first in its `PATH`. An app opened from the Dock has a short one, without Node, which `claude` and most search servers are scripts for.

## Considered Options

- **A context, as for the projects (ADR 0041):** rejected. The page is a few components deep, and each takes the few parts of the host it uses.
- **The site's `NoteBody` for the answers in the plugin too:** rejected. With its markdown packages it weighs 353 KB, more than half of what the plugin does.
- **`claude` run in the vault or in the user's folder:** rejected, as before: it would load the instructions it finds there. The caller names the folder, since the plugin writes no file.

## Consequences

- The texts of the archivist are among the shared ones (ADR 0008).
- `plugin-imports.test.ts` follows the imports of `Archivist`, `AskCard` and what answers a question, and names the modules that may start a program.
- The history stays the site's: the plugin will keep its own.
