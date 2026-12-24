# The loan card stamps the notes created each month

The desk's loan card stamped each month with the vault's **Activity**: every note touched, counted once per day it was touched. A stamp of 118 then meant 118 note-days, a figure that read as notes and was not one. The card now stamps the **Creations** of each month: the notes that first appeared in it. With a git history (the `activity` setting, `auto` when the vault has a `.git`), a note's creation is the commit that adds it, read with a read-only `git log --diff-filter=A -M`: a note moved to another folder is seen as moved, whatever the vault's own git config says, and is not counted again. Without a usable history, it is the file's birth time, which the index now keeps beside its modification time; a file system that keeps none gives the modification time instead, and so does a birth time later than the modification time, as a copy that kept its dates (sync, `rsync -a`, an archive) gets on Linux. The registers' calendar keeps the **Activity**, where a day's work is what it shows.

## Considered Options

- **Keeping the Activity and rewording the caption:** rejected. The owner reads the card as "how much did I write this month", and note-days answer another question however they are labelled.
- **A creation date from a note's properties (`created`, `date`):** rejected. Which property, and in which format, varies from vault to vault, and many notes have none (ADR 0003). The history and the file system need no setting.
- **The first commit of the note's current path only (`--no-renames`):** rejected. Reorganising a drawer would count every moved note as new that month.
- **Counting only the notes the index still holds:** rejected. A note created then deleted was still written that month; and matching paths across moves would need `--follow`, one `git log` per note.

## Consequences

- A note deleted later still counts in the month it was created; a note moved and rewritten so much that git sees a new file counts again.
- The history is read once per commit for each count, kept apart: the desk and the registers ask for different ones from the same commit.
- Kasten's writer replaces a note by renaming a temporary file over it, which gives the note a new birth time; it then sets the old one back (APFS moves a birth time back to an earlier modification time), so a save from Kasten is not a creation. Linux cannot set a birth time, and an editor that saves the same way without restoring it makes a note new again in the fallback.
- An index built by an older version has no birth time: it is dropped and rebuilt at startup, as for any schema change.
- The Obsidian plugin starts no git unless its user names one: its loan card otherwise counts by birth time alone (ADR 0039, 0050).
