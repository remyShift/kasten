# An edit is refused when the note changed since it was read

Obsidian, its sync or git can change a note while it is open in the app's editor. A note's **Version** is the sha-256 of its bytes as read; the editor gives it back on save, and the writer refuses to write when the content on disk no longer has that version, answering with what the disk holds now. A note deleted meanwhile is reported as such, never recreated. Nothing is merged: the user chooses to reload the disk content or to copy their own text and redo the change.

## Considered Options

- **Modification time as the version:** rejected. Sync tools and git restore times, and two writes in the same second share one, so a change could go unseen.
- **Automatic three-way merge:** rejected. A merge that looks right but is wrong silently damages a note, which is worse than asking the user; edits in the app are short, so redoing one is cheap.
- **Last write wins:** rejected by ADR 0002.

## Consequences

- The check and the rename are not one atomic step: a change landing between them can still be replaced. The writer checks again after writing the temporary file, right before the rename, so the window is a few milliseconds.
- The same content written by someone else is not a conflict, since only the content counts.
- Saves of one note run one at a time in the app, so two saves from the same **Version** (two tabs, a double ⌘S) never both pass: the second one conflicts.
- A note that is not valid UTF-8 is never opened for editing, since decoding and re-encoding it would change bytes nobody edited. A byte order mark and the note's line breaks are kept.
