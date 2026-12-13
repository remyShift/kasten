# A Dataview block is shown as a card, not run

A note can hold queries for Obsidian's Dataview plugin, fenced as ```` ```dataview ```` (its query language, DQL) or ```` ```dataviewjs ```` (JavaScript, a keyword the plugin lets a vault change). Obsidian runs them when the note opens and shows their result in place; Kasten used to show their source as a plain code block, which reads as a broken page. Kasten does not run them either: a block whose fence names one of these two languages is shown as a card that says Obsidian's Dataview plugin computes it, with the query folded under a `<details>` the reader can open, and a link that opens the note in Obsidian. The fence's language is the only thing looked at: `dataview` is fixed, and the JavaScript one is the plugin's `dataviewJsKeyword` setting (`.obsidian/plugins/dataview/data.json`), `dataviewjs` when the vault sets none (ADR 0003). In an archivist's answer, where the text is the model's and not a note, the card has no link; in a project's panel it has none either, as the panel's note is one click from its own page.

## Considered Options

- **Interpreting DQL over the SQLite index:** rejected. It means a parser, an expression language with functions and lambdas, implicit fields (`file.mtime`, `file.tasks`, inline fields) the index does not hold, and keeping up with the plugin's releases: a second Dataview to maintain for a few lists. `dataviewjs` could never be run at all, as it is arbitrary code.
- **Leaving the code block as it was:** rejected. The source of a query is not what the note's author wrote it for, and nothing tells the reader where its result is.
- **Hiding the block:** rejected. The reader would not know the note holds a list they are not seeing.

## Consequences

- `NoteBody` takes the card's strings from its caller, as it does the missing link's title (ADR 0008), the vault's DataviewJS keyword, and the link to open the note when there is one; only the note page passes the link.
- The keyword is read with the other Obsidian settings when the app starts or the settings are reloaded: a change made in the plugin shows after that, not at once.
- Inline Dataview (`= this.file.name`, inline queries in a paragraph) is still shown as the text it is.
