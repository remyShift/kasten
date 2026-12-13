# A checkbox is ticked from the note page, against the note's Version

A note's checkboxes (`- [ ]`, `- [x]`) showed as disabled boxes: ticking one meant opening the editor or Obsidian. On the note page they now tick as in Obsidian, each click one write through the single writer (ADR 0002). The page sends the **Version** it read the note at (ADR 0007), the line of the body the checkbox stands on, as the markdown parser counts lines, and the state the user wants. The server reads the note, refuses when its **Version** changed, finds the body's first line after the frontmatter, and refuses unless that line is a checkbox in the opposite state; it then rewrites the one character between the brackets (`x` to tick, a space to untick) and leaves every other byte as it was. The page shows the state asked for while the write runs, and the disk's state once it answers; a refusal or a failure puts the box back and says why, with a way to reload the note.

## Considered Options

- **The line and its expected text, without the Version:** rejected. A line added above shifts every checkbox below it, and two checkboxes with the same text (`- [ ] relire`) let a tick land on the wrong one without a word. With the Version, the page and the disk hold the same text, so the line number is exact.
- **The body's Version only, as the task panel does (ADR 0015):** rejected. The note page reads and edits the whole note against its Version; a second kind of check on the same page would let a tick pass where a save next to it is refused.
- **The n-th checkbox of the note rather than its line:** rejected. The server would have to parse the note with the same markdown parser and options as the page to count the same boxes; a line number needs only the frontmatter split the index already uses.
- **Saving several ticks at once, on leaving the page:** rejected by ADR 0002, which writes after each explicit action, and a tick is one.
- **Tickable checkboxes in the archivist's answers and in the task panel:** not done. An answer is not a note of the vault; the panel saves its body against the body's version (ADR 0015), and a tick there would turn its open edit into a conflict. Both keep read-only boxes.

## Consequences

- Any change to the note since the page was read, even far from the checkbox, refuses a tick: the user reloads, then ticks again. Ticks from the same page chain, each one sent with the Version the previous one returned, and run one at a time.
- Only what GFM reads as a checkbox (`[ ]`, `[x]`, `[X]` after a list marker, inside a quote or a callout too) is tickable. Obsidian's other statuses (`[/]`, `[-]`) show as text, as before.
- Lines are counted the way the markdown parser counts them (`\r\n`, `\r` or `\n` each end one), on the body as read from disk: turning wikilinks into links rewrites text inside a line, never a line break, and a test holds that.
