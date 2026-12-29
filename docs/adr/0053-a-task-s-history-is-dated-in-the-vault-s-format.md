# A task's history is dated in the vault's format

ADR 0048 gave the vault a date format and kept the `history` of a task out of it: `YYYY-MM-DD <status>` was a format of Kasten's own, which the Tracking plugin parses. In a vault that writes `15-12-2026`, a note then holds two ways to write a day, in properties the user reads in Obsidian next to each other. A new entry now takes the vault's format, the one ADR 0048 finds: `15-12-2026 Done`. `historyEntry` (`src/authoring/task-history.ts`) writes it, for a status changed on the board, in the panel or by a plugin, and for the first one of a new task.

- **A history keeps `YYYY-MM-DD` when its last entry has it.** Kasten changes no entry already there, so one note would mix the two. Its owner converts it, or leaves it.
- **A format that writes a month in letters, or a space, leaves the history in `YYYY-MM-DD`.** An entry reads as a day, a space, then a status: `5 December 2026 Done` does not say where the day ends without knowing the language.
- **A plugin is told the format.** `listNotes` gives a `dateFormat`, the one the histories of its folder are dated in. It reads the entries in that format and in `YYYY-MM-DD`, tried first, which ADR 0048 makes safe: a format whose days could be taken for it is refused.

## Considered Options

- **`YYYY-MM-DD` for good, as ADR 0048 had it:** rejected. It is the only day a vault's owner cannot have written their way.
- **A setting of its own for the history:** rejected. Nobody wants two formats in one vault.
- **Rewriting the whole history at the next change of status:** rejected. A change of status only adds a line (ADR 0010), and an entry the user wrote by hand could be one Kasten misreads.
- **Letting a plugin guess the format from the entries:** rejected. `03-04-2026` alone does not tell the day from the month.
- **A new version of the plugins' API:** rejected. An answer with one more field breaks no plugin.

## Consequences

- **A plugin that reads `YYYY-MM-DD` alone no longer sees the new entries** of a vault with another format. Tracking reads both from 1.3.0, and has to be updated before Kasten, or before a history is converted.
- The format can change with the notes until the config names it (ADR 0048). A history written day first is then read month first, or not at all: a vault that converts its histories names its `dateFormat`.
- A caller that does not give the format to `updateTask` or `createTask` gets `YYYY-MM-DD`, as before.
