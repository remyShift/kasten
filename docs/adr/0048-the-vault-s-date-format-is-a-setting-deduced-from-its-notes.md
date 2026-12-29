# The vault's date format is a setting, deduced from its notes

The timeline read `YYYY-MM-DD` alone, and the task panel took no other text for a date. In a vault that writes `15-12-2026`, every task was listed as undated and the timeline stayed empty: a date format was hard-coded, against ADR 0003. The config now has a `dateFormat`, in Obsidian's tokens. Without it the format is deduced from the notes, and without a date in the notes it is Obsidian's templates format, else `YYYY-MM-DD`. A format that does not write one whole day and nothing more is refused.

`deduceDateFormat` (`src/vault-index/date-format.ts`) reads the text properties of the index each time the vault is read:

- **The format of Obsidian's templates wins as soon as a note holds a date written in it.** Otherwise the format most dates are written in wins.
- **A date that fits two orders does not choose between them.** `03-04-2026` counts for the order shown by the dates that fit only one, such as `15-12-2026`. When none does, Obsidian's format settles it, else the day comes first.

What reads and writes dates follows from it:

- **`YYYY-MM-DD` is always read**, whatever the format: Obsidian's own date property writes it.
- **A changed date keeps the format it had**, and a new one takes the vault's. A browser's date field takes and gives `YYYY-MM-DD`, so the panel converts on the way in and out. A date nobody changed is sent back as it was written.
- **The `history` of a task** stayed `YYYY-MM-DD <status>` (ADR 0010), a format of Kasten's own, which the Tracking plugin parses. Since ADR 0053 its new entries take the vault's format too.

The project pages get the format from their host (`dateNotation` in `ProjectsHost`, ADR 0041), with the vault's language for the names of months. The deduction needs only the index and the settings, so the Obsidian plugin can run it on its own.

**When the config gets it.** Choosing the vault in the first run's dialog is an explicit action that writes the config (ADR 0023), so the format found goes in with it. The notes are read only once the vault is named, so this is a second write in the same action, made only if the file has not changed since the first. An existing config is never completed by itself (ADR 0002, 0018): the settings page shows the format in force and writes it when the user saves one.

## Considered Options

- **The most frequent format, Obsidian's setting aside:** rejected. A program that fills notes can write more dates than the user does, in a format of its own, and the user's would be the one left unread.
- **Reading every known format at once, without a setting:** rejected. `03-04-2026` would have to be guessed for each date, and a new date would still need a format.
- **Reading the notes before writing the config, to write once:** rejected. The vault would be read twice, or the index started on a vault the config does not name yet, to save one small write.
- **Writing the default when no note holds a date:** rejected. It would freeze a guess: a new vault gets its first dates later, and the deduction then finds them.
- **Writing the format into an existing config at startup:** rejected. Nobody asked for that write.

## Consequences

- Until the config names it, the format can change with the notes. Saving it on the settings page fixes it.
- If the second write fails, or the file changed in between, the vault opens all the same and the deduced format is in force; the reason is logged.
- The deduction tells apart the orders of day, month and year with `-`, `/` or `.`, with or without leading zeros. Any other format, such as `D MMMM YYYY`, is found when Obsidian's templates use it, or typed by hand.
- A date with a time is placed on the timeline and stays text in the panel, as before.
- `{{date}}` in a template still follows Obsidian's Templates settings, as in Obsidian.
